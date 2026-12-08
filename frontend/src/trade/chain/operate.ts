import { getBase58Decoder, getBase64Encoder, type Address, type Base58EncodedBytes, type KeyPairSigner, type Rpc, type SolanaRpcApi } from "@solana/kit";
import { MARKET_IDS } from "../../config";
import { MARKET_CONFIGS } from "../markets";
import { PERP_ERRORS } from "./errors";
import { call, hex, indexesOf, quoteInstruction, quoteOf, send, type IndexFile } from "./bootstrap";
import {
  fetchMaybeOracleConfig,
  findConfigPda as findOracleConfigPda,
  findPrintPda,
  getDailyPrintSize,
  getPublishPrintInstructionAsync,
  type OracleConfig,
} from "./generated/oraclePrint";
import {
  findMarketPda,
  getSettleFundingInstructionAsync,
  getSettleTraderInstructionAsync,
  getTraderAccountDecoder,
  PERP_MARKET_ERROR__FUNDING_ALREADY_SETTLED,
  PERP_MARKET_PROGRAM_ADDRESS,
  Side,
  TRADER_ACCOUNT_DISCRIMINATOR,
} from "./generated/perpMarket";
import { dayNumber, dayString, SECTOR_SLOTS } from "./snapshot";

// The operator's commands for each data day (spec: daily-operations): publish the print, then settle funding and
// restore the makers' quotes. Neither takes the admin key. Run through `operate.test.ts`.

type R = Rpc<SolanaRpcApi>;
type Send = typeof send;

/** What a command did: transactions sent, what it would send in a dry run, what needed nothing, what failed. */
export type Report = {
  sent: { what: string; signature: string }[];
  planned: string[];
  skipped: string[];
  failed: string[];
  print?: Address;
};

const report = (): Report => ({ sent: [], planned: [], skipped: [], failed: [] });

/** The oracle's daily move limit: `GUARD_MOVE_BPS` in onchain/programs/oracle-print/src/lib.rs. */
const GUARD_MOVE_BPS = 3_000n;
const BPS = 10_000n;
const FEE_LAMPORTS = 5_000n;

/** Guarded sectors that move more than the oracle allows, as "<sector> <previous> -> <new>"; the program's own inequality. */
export function guardBreaches(config: Pick<OracleConfig, "guardedMask" | "latestDay" | "latestIndexes">, indexes: number[]): string[] {
  if (config.latestDay === 0) return []; // the first print is exempt, as in the program
  return indexes.flatMap((value, i) => {
    if ((config.guardedMask & (1 << i)) === 0) return [];
    const previous = BigInt(config.latestIndexes[i] ?? 0);
    const next = BigInt(value);
    const diff = previous > next ? previous - next : next - previous;
    return diff * BPS > previous * GUARD_MOVE_BPS ? [`${SECTOR_SLOTS[i] ?? `slot ${i}`} ${previous} -> ${next}`] : [];
  });
}

/** Program error number of a failed send: from the preflight error, its logs or the confirmed status. */
export function programErrorCode(e: unknown): number | null {
  for (let x = e as { message?: string; context?: { code?: unknown; logs?: string[] }; cause?: unknown } | undefined; x; x = x.cause as typeof x) {
    if (typeof x.context?.code === "number" && /custom/i.test(x.message ?? "")) return x.context.code;
    const text = [x.message ?? String(x), ...(x.context?.logs ?? [])].join("\n");
    const m = /custom program error: (0x[0-9a-f]+)/i.exec(text) ?? /"Custom":(\d+)/.exec(text);
    if (m) return Number(m[1]);
  }
  return null;
}

/** A failure in one line: the program error's name when there is one. */
function message(e: unknown): string {
  const code = programErrorCode(e);
  const name = code === null ? undefined : PERP_ERRORS.get(code);
  return name ?? String((e as Error)?.message ?? e).split("\n")[0];
}

async function oracleConfig(rpc: R): Promise<OracleConfig | null> {
  const [address] = await findOracleConfigPda();
  const account = await call(() => fetchMaybeOracleConfig(rpc, address));
  return account.exists ? account.data : null;
}

/** Publishes the print of the index file's data day with the publisher key; refuses before sending what the oracle would. */
export async function publishPrint(rpc: R, publisher: KeyPairSigner, file: IndexFile, { dryRun = false } = {}): Promise<Report> {
  const out = report();
  const config = await oracleConfig(rpc);
  if (!config) return { ...out, failed: ["the oracle is not initialized on this cluster"] };
  const day = dayNumber(file.data_day);
  const [print] = await findPrintPda({ dataDay: day });
  if (day === config.latestDay) {
    const same = indexesOf(file).every((v, i) => v === config.latestIndexes[i]) && hex(file.root).join() === [...config.latestMerkleRoot].join();
    if (!same) return { ...out, failed: [`${file.data_day} is published with other values or another root than the index file`], print };
    return { ...out, skipped: [`${file.data_day} is already the latest print`], print };
  }
  if (day < config.latestDay) return { ...out, failed: [`${file.data_day} is earlier than the latest print, ${dayString(config.latestDay)}`] };
  if (publisher.address !== config.publisher) return { ...out, failed: [`the key ${publisher.address} is not the oracle's publisher ${config.publisher}`] };

  const indexes = indexesOf(file);
  const breaches = guardBreaches(config, indexes);
  if (breaches.length) return { ...out, failed: breaches.map(b => `daily move guard exceeded: ${b}`) };

  const rent = await call(() => rpc.getMinimumBalanceForRentExemption(BigInt(getDailyPrintSize())).send());
  const { value: balance } = await call(() => rpc.getBalance(publisher.address).send());
  const cost = rent + FEE_LAMPORTS;
  const funds = `publisher holds ${Number(balance) / 1e9} SOL, one print costs ${Number(cost) / 1e9} SOL`;
  if (balance < cost) return { ...out, failed: [funds] };

  const values = SECTOR_SLOTS.map((s, i) => `${s}=${indexes[i]}`).join(" ");
  const what = `publish_print ${file.data_day} ${values} root ${file.root} (${funds})`;
  if (dryRun) return { ...out, planned: [what], print };
  const ix = await getPublishPrintInstructionAsync({ authority: publisher, dataDay: day, indexes, merkleRoot: hex(file.root) });
  return { ...out, sent: [{ what, signature: await send(rpc, publisher, [ix]) }], print };
}

/** How many `settle_trader` instructions go into one transaction. */
const SETTLE_BATCH = 6;

/**
 * Trader accounts of a market that a settlement changes: those with a position or a pending balance, the largest
 * unrealized loss at `index` first, so the settlement pool is filled before the gains are paid from it.
 */
export async function tradersToSettle(rpc: R, market: Address, index: bigint): Promise<Address[]> {
  const base58 = getBase58Decoder();
  const accounts = await call(() =>
    rpc
      .getProgramAccounts(PERP_MARKET_PROGRAM_ADDRESS, {
        encoding: "base64",
        filters: [
          { memcmp: { offset: 0n, bytes: base58.decode(TRADER_ACCOUNT_DISCRIMINATOR) as Base58EncodedBytes, encoding: "base58" } },
          { memcmp: { offset: 40n, bytes: market as string as Base58EncodedBytes, encoding: "base58" } }, // after the discriminator and the owner
        ],
      })
      .send()
  );
  const decoder = getTraderAccountDecoder();
  return accounts
    .map(a => ({ address: a.pubkey, t: decoder.decode(getBase64Encoder().encode(a.account.data[0])) }))
    .filter(({ t }) => t.size > 0n || t.pendingUsdc > 0n)
    .map(({ address, t }) => ({ address, pnl: t.side === Side.Flat ? 0n : t.size * (t.side === Side.Long ? index - t.entryPrice : t.entryPrice - index) }))
    .sort((a, b) => (a.pnl < b.pnl ? -1 : a.pnl > b.pnl ? 1 : 0))
    .map(a => a.address);
}

/**
 * Settles funding in every market, settles the trader accounts so that a gain does not wait for a solvent loser,
 * then posts both makers' quotes around the index of the latest print.
 * A failure is recorded and the run goes on with the next transaction. `sender` and `traders` are replaceable for tests.
 */
export async function keep(
  rpc: R,
  makers: readonly KeyPairSigner[],
  { dryRun = false, sender = send as Send, traders = tradersToSettle } = {}
): Promise<Report> {
  const out = report();
  const config = await oracleConfig(rpc);
  if (!config) return { ...out, failed: ["the oracle is not initialized on this cluster"] };
  const file: IndexFile = {
    data_day: dayString(config.latestDay),
    index: Object.fromEntries(SECTOR_SLOTS.map((s, i) => [s, config.latestIndexes[i]])),
    root: "",
  };
  for (const cfg of MARKET_CONFIGS) {
    const [market] = await findMarketPda({ marketId: MARKET_IDS[cfg.id] });
    const settle = `settle_funding ${cfg.id} ${file.data_day}`;
    if (dryRun) out.planned.push(settle);
    else {
      try {
        out.sent.push({ what: settle, signature: await sender(rpc, makers[0], [await getSettleFundingInstructionAsync({ market })]) });
      } catch (e) {
        if (programErrorCode(e) === PERP_MARKET_ERROR__FUNDING_ALREADY_SETTLED) out.skipped.push(`${settle}: already settled`);
        else out.failed.push(`${settle}: ${message(e)}`);
      }
    }
    try {
      const accounts = await traders(rpc, market, BigInt(file.index[cfg.id] ?? 0));
      for (let at = 0; at < accounts.length; at += SETTLE_BATCH) {
        const batch = accounts.slice(at, at + SETTLE_BATCH);
        const what = `settle_trader ${cfg.id} ${batch.length} account${batch.length === 1 ? "" : "s"}`;
        if (dryRun) out.planned.push(what);
        else {
          try {
            const ixs = await Promise.all(batch.map(trader => getSettleTraderInstructionAsync({ market, trader })));
            out.sent.push({ what, signature: await sender(rpc, makers[0], ixs) });
          } catch (e) {
            out.failed.push(`${what}: ${message(e)}`);
          }
        }
      }
    } catch (e) {
      out.failed.push(`settle_trader ${cfg.id}: ${message(e)}`);
    }
    for (const [i, maker] of makers.entries()) {
      const q = quoteOf(file, cfg, i);
      const what = `post_quote ${cfg.id} maker ${"AB"[i] ?? i} bid ${q.bidPrice} ask ${q.askPrice} size ${Number(q.bidSize) / 1e6}`;
      if (dryRun) {
        out.planned.push(what);
        continue;
      }
      try {
        out.sent.push({ what, signature: await sender(rpc, maker, [await quoteInstruction(maker, i, file, cfg)]) });
      } catch (e) {
        out.failed.push(`${what}: ${message(e)}`);
      }
    }
  }
  return out;
}
