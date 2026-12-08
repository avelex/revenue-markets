/// <reference types="node" />
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { createKeyPairSignerFromBytes, createSolanaRpc, generateKeyPairSigner, type Address } from "@solana/kit";
import { fetchMint, findAssociatedTokenPda, getMintToInstruction, TOKEN_PROGRAM_ADDRESS } from "@solana-program/token";
import { describe, expect, test } from "vitest";
import { MARKET_IDS } from "../../config";
import type { Print } from "../../lib/data";
import type { OrderRequest } from "../contract";
import { MARKET_CONFIGS } from "../markets";
import { airdrop, bootstrap, handMintToFaucet, hex, keypairBytes, keypairSender, RESERVE_USDC, send, type IndexFile } from "./bootstrap";
import { ChainTradeClient } from "./client";
import { fetchDailyPrint, fetchOracleConfig, findConfigPda as findOracleConfigPda } from "./generated/oraclePrint";
import { fetchMarket, fetchTraderAccount, findMarketPda, findTraderPda, findVaultPda, getDepositCollateralInstructionAsync } from "./generated/perpMarket";
import { findAuthorityPda as findFaucetAuthorityPda, getClaimInstructionAsync } from "./generated/testFaucet";
import { keep, publishPrint } from "./operate";
import { dayNumber, markUnits } from "./snapshot";

// The first executed test of the programs: bootstrap a local validator, then drive the on-chain client
// with a keypair signer through the faucet claim, deposit, quote, open, reduce, close and withdraw. Then a long is held across a second
// daily index: the operator's commands publish it, settle funding and restore the makers' quotes (spec: daily-operations).
// Run with `anchor localnet` up:  REM_LOCALNET=1 pnpm --dir frontend exec vitest run src/trade/chain/localnet.test.ts

const RPC = process.env.REM_RPC ?? "http://127.0.0.1:8899";
const DAY = "2026-11-30";
const DEPLOYER = process.env.REM_DEPLOYER ?? `${homedir()}/.config/solana/id.json`;
const file = new URL(`../../../../data/${DAY}/index.json`, import.meta.url);

async function answered(client: ChainTradeClient, params: OrderRequest) {
  for (let i = 0; i < 200; i++) {
    const q = client.quoteOrder("APPS", params);
    if (!q.pending) return q;
    await new Promise(r => setTimeout(r, 25));
  }
  throw new Error("no quote answer");
}

describe.skipIf(!process.env.REM_LOCALNET)("local validator scenario", () => {
  test("deposit, quote, open, reduce, close, withdraw, second print, funding", { timeout: 300_000 }, async () => {
    const rpc = createSolanaRpc(RPC);
    const index = JSON.parse(readFileSync(file, "utf8")) as IndexFile & Print;
    // The admin is the upgrade authority `anchor localnet` gives the programs: the provider wallet.
    const admin = await createKeyPairSignerFromBytes(keypairBytes(readFileSync(DEPLOYER, "utf8")));
    const [publisher, mint, makerA, makerB, trader] = await Promise.all(Array.from({ length: 5 }, () => generateKeyPairSigner()));
    for (const k of [admin, publisher, makerA, makerB, trader]) await airdrop(rpc, k.address, 100);
    await bootstrap(rpc, { admin, publisher, mint, makers: [makerA, makerB] }, index);

    // ---- test USDC: the reserve is the whole supply, and only the faucet can mint more (spec: test-faucet) ----
    const ata = async (owner: Address) => (await findAssociatedTokenPda({ mint: mint.address, owner, tokenProgram: TOKEN_PROGRAM_ADDRESS }))[0];
    const mintState = async () => (await fetchMint(rpc, mint.address)).data;
    const reserve = BigInt(RESERVE_USDC) * 1_000_000n;
    expect((await mintState()).mintAuthority).toEqual({ __option: "Some", value: (await findFaucetAuthorityPda())[0] });
    expect((await mintState()).supply).toBe(reserve);
    await handMintToFaucet(rpc, admin, mint.address); // a second run of the step
    expect((await mintState()).supply).toBe(reserve);
    await expect(
      send(rpc, admin, [getMintToInstruction({ mint: mint.address, token: await ata(admin.address), mintAuthority: admin, amount: 1n })])
    ).rejects.toThrow();

    const client = new ChainTradeClient({
      rpc,
      print: index,
      marketIds: MARKET_IDS,
      usdcMint: mint.address,
      viewPayer: admin.address as Address,
      pollMs: 200,
    });
    client.setTrader(trader.address, keypairSender(rpc, trader));
    await client.refresh();
    expect(client.getStatus()).toEqual({ loading: false, stale: false, unreachable: false });

    // first claim: the token account is created and holds the cap; at the cap the program refuses
    expect(client.getTrader().usdcBalance).toBe(0);
    expect(await client.claimTestUsdc()).toMatchObject({ ok: true });
    expect(client.getTrader().usdcBalance).toBe(10_000);
    expect(await client.claimTestUsdc()).toMatchObject({ ok: false, errorCode: "AlreadyFunded" });
    // a claim reaches only the signer's own token account
    await send(rpc, makerA, [await getClaimInstructionAsync({ owner: makerA, mint: mint.address })]);
    await expect(
      send(rpc, trader, [await getClaimInstructionAsync({ owner: trader, mint: mint.address, ownerToken: await ata(makerA.address) })])
    ).rejects.toThrow();
    expect((await mintState()).supply).toBe(reserve + 20_000_000_000n);
    const apps = client.getMarket("APPS");
    expect(apps.dailyIndex).toBeCloseTo(31.3508, 4);
    // mid of the tight quote: the index
    expect(apps.markPrice).toBeCloseTo(31.3508, 3);
    expect(client.getDepth("APPS").asks.length).toBeGreaterThan(0);
    expect(client.getTrader().usdcBalance).toBe(10_000);

    // deposit
    const dep = await client.depositCollateral("APPS", 2000, "12:00");
    expect(dep).toMatchObject({ ok: true });
    expect(client.getTraderAccount("APPS").collateral).toBe(2000);
    expect(client.getTrader().usdcBalance).toBe(8000);
    expect(client.getTraderAccount("LAUNCH").collateral).toBe(0);
    // a claim after a deposit tops the wallet up again
    expect(await client.claimTestUsdc()).toMatchObject({ ok: true });
    expect(client.getTrader().usdcBalance).toBe(10_000);

    // quote
    const open: OrderRequest = { side: "long", size: 0.1, leverage: 2, maxSlippagePct: 2, reduceOnly: false };
    const q = await answered(client, open);
    expect(q).toMatchObject({ valid: true, action: "Open" });
    expect(q.fillPrice).toBeCloseTo(31.3508 * 1.005, 3);

    // open
    const opened = await client.placeOrder("APPS", open, "12:01");
    expect(opened).toMatchObject({ ok: true });
    expect(opened.event).toMatchObject({ action: "Open", size: 0.1 });
    expect(client.getTraderAccount("APPS").position).toMatchObject({ side: "long", size: 0.1 });
    expect(client.getTraderAccount("APPS").collateral).toBeCloseTo(2000 - opened.event!.fee, 6);

    // reduce
    const reduce: OrderRequest = { side: "short", size: 0.04, leverage: 2, maxSlippagePct: 5, reduceOnly: true };
    const reduced = await client.placeOrder("APPS", reduce, "12:02");
    expect(reduced).toMatchObject({ ok: true });
    expect(reduced.event?.action).toBe("Reduce");
    expect(client.getTraderAccount("APPS").position?.size).toBeCloseTo(0.06, 6);

    // close
    const closed = await client.placeOrder("APPS", { ...reduce, size: 0.06 }, "12:03");
    expect(closed).toMatchObject({ ok: true });
    expect(closed.event?.action).toBe("Close");
    expect(client.getTraderAccount("APPS").position).toBeUndefined();
    expect(client.getUserFills()).toHaveLength(3);

    // withdraw everything
    const all = client.getTraderAccount("APPS").withdrawable;
    expect(all).toBeGreaterThan(1900);
    const out = await client.withdrawCollateral("APPS", all, "12:04");
    expect(out).toMatchObject({ ok: true });
    expect(client.getTraderAccount("APPS").collateral).toBe(0);
    expect(client.getTrader().usdcBalance).toBeCloseTo(10_000 + all, 6);

    // ---- a second daily index, a long held across it ----
    const [appsMarket] = await findMarketPda({ marketId: MARKET_IDS.APPS });
    // a trader's balance: collateral plus the gain the settlement pool has not paid yet
    const collateral = async (owner: Address) => {
      const t = (await fetchTraderAccount(rpc, (await findTraderPda({ market: appsMarket, owner }))[0])).data;
      return t.collateralUsdc + t.pendingUsdc;
    };
    const oracle = async () => (await fetchOracleConfig(rpc, (await findOracleConfigPda())[0])).data;
    expect(await client.depositCollateral("APPS", 2000, "12:05")).toMatchObject({ ok: true });
    expect(await client.placeOrder("APPS", open, "12:06")).toMatchObject({ ok: true });
    const traderBefore = await collateral(trader.address);
    const makersBefore = (await collateral(makerA.address)) + (await collateral(makerB.address));

    const next = (moves: Record<string, number>): IndexFile => ({
      data_day: "2026-12-01",
      root: "ab".repeat(32),
      index: Object.fromEntries(Object.entries(index.index).map(([s, v]) => [s, v + (moves[s] ?? 0)])),
    });
    const second = next({ LAUNCH: -10_000, APPS: 10_000 }); // APPS +3.2%: inside the guard, above the funding cap

    // guard refusal: APPS +40%
    const refused = await publishPrint(rpc, publisher, next({ LAUNCH: -125_403, APPS: 125_403 }));
    expect(refused.sent).toEqual([]);
    expect(refused.failed.join("\n")).toContain("APPS 313508 -> 438911");
    expect((await oracle()).latestDay).toBe(dayNumber(DAY));

    // dry run
    const dry = await publishPrint(rpc, publisher, second, { dryRun: true });
    expect(dry).toMatchObject({ sent: [], failed: [] });
    expect(dry.planned[0]).toMatch(/^publish_print 2026-12-01 .*APPS=323508 .*root abab/);
    expect((await oracle()).latestDay).toBe(dayNumber(DAY));

    // publication, then a repeated one
    const published = await publishPrint(rpc, publisher, second);
    expect(published.failed).toEqual([]);
    expect(published.sent).toHaveLength(1);
    const latest = await oracle();
    expect(latest.latestDay).toBe(dayNumber("2026-12-01"));
    expect(latest.latestIndexes.slice(0, 2)).toEqual([index.index.LAUNCH - 10_000, 323_508]);
    expect([...(await fetchDailyPrint(rpc, published.print!)).data.merkleRoot]).toEqual([...hex(second.root)]);
    expect(await publishPrint(rpc, publisher, second)).toMatchObject({ sent: [], failed: [], skipped: [expect.any(String)] });

    // the print ended every quote: no live mark until the keeper runs
    expect(markUnits(latest, (await fetchMarket(rpc, appsMarket)).data)).toBeNull();

    // keeper: settlement and quotes in every market, then a repeated run
    const kept = await keep(rpc, [makerA, makerB]);
    expect(kept.failed).toEqual([]);
    expect(kept.sent).toHaveLength(MARKET_CONFIGS.length * 3 + 1); // and one settle_trader transaction: only APPS has positions, the trader and the tight maker
    expect(kept.sent.map(s => s.what)).toContain("settle_trader APPS 2 accounts");
    for (const cfg of MARKET_CONFIGS) {
      const m = (await fetchMarket(rpc, (await findMarketPda({ marketId: MARKET_IDS[cfg.id] }))[0])).data;
      expect(m.lastFundingDay).toBe(latest.latestDay);
      expect(markUnits(latest, m)).not.toBeNull();
    }
    const again = await keep(rpc, [makerA, makerB]);
    expect(again.failed).toEqual([]);
    expect(again.skipped).toHaveLength(MARKET_CONFIGS.length);

    // funding: the average mark was the old index, below the new one, so the short makers pay the long the 2% cap
    const ownerToken = await ata(trader.address);
    const [vault] = await findVaultPda({ market: appsMarket });
    await send(rpc, trader, [await getDepositCollateralInstructionAsync({ owner: trader, market: appsMarket, vault, ownerToken, amount: 1_000_000n })]);
    const received = (await collateral(trader.address)) - traderBefore - 1_000_000n;
    const paid = makersBefore - (await collateral(makerA.address)) - (await collateral(makerB.address));
    expect(received).toBe(paid);
    expect(Number(received) / 1e6).toBeCloseTo((0.1 * 323_508 * 0.02) / 10, 4);
  });
});
