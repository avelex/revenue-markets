import {
  appendTransactionMessageInstructions,
  createTransactionMessage,
  getAddressEncoder,
  getBase64EncodedWireTransaction,
  getProgramDerivedAddress,
  getSignatureFromTransaction,
  getTransactionDecoder,
  lamports,
  pipe,
  setTransactionMessageFeePayerSigner,
  setTransactionMessageLifetimeUsingBlockhash,
  signBytes,
  signTransactionMessageWithSigners,
  type Address,
  type Instruction,
  type KeyPairSigner,
  type Rpc,
  type SolanaRpcApi,
} from "@solana/kit";
import { getCreateAccountInstruction, getTransferSolInstruction } from "@solana-program/system";
import {
  AuthorityType,
  fetchMint,
  findAssociatedTokenPda,
  getCreateAssociatedTokenIdempotentInstructionAsync,
  getInitializeMint2Instruction,
  getMintToInstruction,
  getSetAuthorityInstruction,
  getTransferInstruction,
  TOKEN_PROGRAM_ADDRESS,
} from "@solana-program/token";
import { MARKET_IDS } from "../../config";
import type { TransactionSender } from "../contract";
import { MARKET_CONFIGS } from "../markets";
import type { MarketConfig, SectorId } from "../types";
import {
  findConfigPda as findOracleConfigPda,
  findPrintPda,
  getInitOracleInstructionAsync,
  getPublishPrintInstructionAsync,
  getSetGuardedInstructionAsync,
  ORACLE_PRINT_PROGRAM_ADDRESS,
} from "./generated/oraclePrint";
import {
  findConfigPda as findProtocolConfigPda,
  findMarketPda,
  findTraderPda,
  findVaultPda,
  getCreateMarketInstructionAsync,
  getDepositCollateralInstructionAsync,
  getInitProtocolInstructionAsync,
  getPostQuoteInstructionAsync,
  PERP_MARKET_PROGRAM_ADDRESS,
} from "./generated/perpMarket";
import { dayNumber, SECTOR_SLOTS } from "./snapshot";
import { findAuthorityPda as findFaucetAuthorityPda } from "./generated/testFaucet";

// Brings a cluster to a tradable state (design decision 9): test USDC and its faucet, oracle, one daily index,
// protocol, seven markets and two makers with two-sided quotes. Used by the local-validator test
// and, once, by the devnet seed. Not part of the page.

export type IndexFile = { data_day: string; index: Record<string, number>; root: string };
type R = Rpc<SolanaRpcApi>;

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Retries a request the endpoint refused for its rate limit (HTTP 429), with backoff. Public devnet does. */
export async function call<T>(request: () => Promise<T>): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await request();
    } catch (e) {
      if (attempt >= 8 || !/429/.test(String((e as Error)?.message ?? e))) throw e;
      await sleep(Math.min(16_000, 1000 * 2 ** attempt));
    }
  }
}

/** Whether an account exists: makes each bootstrap step skip what a previous, interrupted run did. */
export async function exists(rpc: R, address: Address): Promise<boolean> {
  const { value } = await call(() => rpc.getAccountInfo(address, { encoding: "base64", dataSlice: { offset: 0, length: 0 } }).send());
  return value !== null;
}

async function confirm(rpc: R, signature: string) {
  for (let i = 0; i < 120; i++) {
    const { value } = await call(() => rpc.getSignatureStatuses([signature as never]).send());
    const s = value[0];
    if (s?.err) throw new Error(`transaction ${signature} failed: ${JSON.stringify(s.err, (_, v) => (typeof v === "bigint" ? Number(v) : v))}`);
    if (s?.confirmationStatus === "confirmed" || s?.confirmationStatus === "finalized") return;
    await sleep(500);
  }
  throw new Error(`transaction ${signature} not confirmed`);
}

/** Signs with every signer the instructions name, sends, waits for confirmation. */
export async function send(rpc: R, payer: KeyPairSigner, ixs: Instruction[]): Promise<string> {
  const { value: lifetime } = await call(() => rpc.getLatestBlockhash().send());
  const message = pipe(
    createTransactionMessage({ version: 0 }),
    m => setTransactionMessageFeePayerSigner(payer, m),
    m => setTransactionMessageLifetimeUsingBlockhash(lifetime, m),
    m => appendTransactionMessageInstructions(ixs, m)
  );
  const tx = await signTransactionMessageWithSigners(message);
  const signature = getSignatureFromTransaction(tx);
  // Sending the same signed transaction again is safe: it has one signature and lands at most once.
  await call(() => rpc.sendTransaction(getBase64EncodedWireTransaction(tx), { encoding: "base64", preflightCommitment: "confirmed" }).send());
  await confirm(rpc, signature);
  return signature;
}

/** The `TransactionSender` a wallet would be, backed by a local keypair. */
export function keypairSender(rpc: R, signer: KeyPairSigner): TransactionSender {
  return async wire => {
    const tx = getTransactionDecoder().decode(wire);
    const signature = await signBytes(signer.keyPair.privateKey, tx.messageBytes as unknown as Uint8Array);
    const signed = { ...tx, signatures: { ...tx.signatures, [signer.address]: signature } };
    const base64 = getBase64EncodedWireTransaction(signed as never);
    // No preflight: a transaction the program refuses lands and fails, and the client reads the error from its status,
    // as it does after a wallet that sends without simulating.
    await rpc.sendTransaction(base64, { encoding: "base64", skipPreflight: true }).send();
    return new Uint8Array(signature);
  };
}

export async function airdrop(rpc: R, to: Address, sol: number) {
  const signature = await rpc.requestAirdrop(to, lamports(BigInt(sol * 1e9))).send();
  await confirm(rpc, signature);
}

export async function transferSol(rpc: R, from: KeyPairSigner, to: Address, sol: number) {
  await send(rpc, from, [getTransferSolInstruction({ source: from, destination: to, amount: BigInt(Math.round(sol * 1e9)) })]);
}

export async function createUsdcMint(rpc: R, admin: KeyPairSigner, mint: KeyPairSigner) {
  if (await exists(rpc, mint.address)) return;
  const rent = await call(() => rpc.getMinimumBalanceForRentExemption(82n).send());
  await send(rpc, admin, [
    getCreateAccountInstruction({ payer: admin, newAccount: mint, lamports: rent, space: 82, programAddress: TOKEN_PROGRAM_ADDRESS }),
    getInitializeMint2Instruction({ mint: mint.address, decimals: 6, mintAuthority: admin.address }),
  ]);
}

/** Whole dollars the admin keeps for makers and insurance funds once nobody can mint by hand. */
export const RESERVE_USDC = 100_000_000;

/**
 * Mints the reserve to the admin and hands the mint authority to `test-faucet`, in one transaction:
 * there is no way back, so the handover never happens without the reserve. Skipped once the faucet holds the mint.
 */
export async function handMintToFaucet(rpc: R, admin: KeyPairSigner, mint: Address) {
  const [faucet] = await findFaucetAuthorityPda();
  const { mintAuthority } = (await call(() => fetchMint(rpc, mint))).data;
  const authority = mintAuthority.__option === "Some" ? mintAuthority.value : null;
  if (authority === faucet) return;
  if (authority !== admin.address) throw new Error(`mint ${mint}: authority is ${authority}, neither the admin nor test-faucet`);
  const [token] = await findAssociatedTokenPda({ mint, owner: admin.address, tokenProgram: TOKEN_PROGRAM_ADDRESS });
  await send(rpc, admin, [
    await getCreateAssociatedTokenIdempotentInstructionAsync({ payer: admin, owner: admin.address, mint }),
    getMintToInstruction({ mint, token, mintAuthority: admin, amount: BigInt(RESERVE_USDC) * 1_000_000n }),
    getSetAuthorityInstruction({ owned: mint, owner: admin, authorityType: AuthorityType.MintTokens, newAuthority: faucet }),
  ]);
}

/** Transfers test USDC (whole dollars) from the admin's reserve to the owner's associated token account, creating it if needed. */
export async function fundUsdc(rpc: R, admin: KeyPairSigner, mint: Address, owner: Address, usdc: number) {
  const [source] = await findAssociatedTokenPda({ mint, owner: admin.address, tokenProgram: TOKEN_PROGRAM_ADDRESS });
  const [destination] = await findAssociatedTokenPda({ mint, owner, tokenProgram: TOKEN_PROGRAM_ADDRESS });
  await send(rpc, admin, [
    await getCreateAssociatedTokenIdempotentInstructionAsync({ payer: admin, owner, mint }),
    getTransferInstruction({ source, destination, authority: admin, amount: BigInt(usdc) * 1_000_000n }),
  ]);
}

export function indexesOf(file: IndexFile): number[] {
  const slots = SECTOR_SLOTS.map(s => file.index[s] ?? 0);
  return [...slots, ...new Array(32 - slots.length).fill(0)];
}

export const hex = (s: string) => Uint8Array.from(s.match(/../g)!.map(b => parseInt(b, 16)));

/** Index of a market in 1e-4 pp from the index file: its sector's value. */
function indexOf(file: IndexFile, id: SectorId): bigint {
  return BigInt(file.index[id] ?? 0);
}

/** Whole dollars a maker deposits in a market to back a quote of `size` contracts: twice the initial margin. */
function backing(size: number, ask: bigint, maxLeverage: number): number {
  // 1 contract at 1e-4 pp `ask` is ask / 10 dollars of notional
  return Math.ceil((size * Number(ask)) / 10 / maxLeverage) * 2 + 1000;
}

/** Two-sided quote of maker `i` around a market's daily index: maker 0 tight and small, maker 1 wide and large. */
export function quoteOf(file: IndexFile, cfg: MarketConfig, i: number) {
  const index = indexOf(file, cfg.id);
  const spreadBps = BigInt(50 * (i + 1)); // 0.5%, 1.0%
  const steps = cfg.ladderSteps;
  const size = BigInt(Math.round((i === 0 ? steps[Math.floor(steps.length / 2)] : steps[steps.length - 1]) * 1e6));
  return {
    bidPrice: (index * (10_000n - spreadBps)) / 10_000n,
    bidSize: size,
    askPrice: (index * (10_000n + spreadBps)) / 10_000n,
    askSize: size,
  };
}

/** The `post_quote` instruction of maker `i` in one market. */
export async function quoteInstruction(maker: KeyPairSigner, i: number, file: IndexFile, cfg: MarketConfig) {
  const [market] = await findMarketPda({ marketId: MARKET_IDS[cfg.id] });
  return getPostQuoteInstructionAsync({ owner: maker, market, ...quoteOf(file, cfg, i) });
}

/** One two-sided quote per maker and market around the daily index: tight and small, wide and large. */
export async function postQuotes(rpc: R, makers: readonly KeyPairSigner[], file: IndexFile) {
  for (const cfg of MARKET_CONFIGS) {
    for (const [i, maker] of makers.entries()) await send(rpc, maker, [await quoteInstruction(maker, i, file, cfg)]);
  }
}

/** The program data account of an upgradeable program: it names the upgrade authority both initializations require. */
async function programDataOf(program: Address): Promise<Address> {
  const loader = "BPFLoaderUpgradeab1e11111111111111111111111" as Address;
  return (await getProgramDerivedAddress({ programAddress: loader, seeds: [getAddressEncoder().encode(program)] }))[0];
}

export type BootstrapKeys = {
  admin: KeyPairSigner;
  publisher: KeyPairSigner;
  mint: KeyPairSigner;
  makers: readonly KeyPairSigner[];
};

/**
 * Runs every setup step on a fresh cluster. Makers and publisher must hold SOL; the admin pays the rest and
 * must be the upgrade authority of `oracle-print` and `perp-market`, which only that key can initialize.
 * `maxPrintAgeSecs` is 30 days so that one seeded daily index keeps the markets tradable (decision 10).
 */
export async function bootstrap(rpc: R, keys: BootstrapKeys, file: IndexFile, maxPrintAgeSecs = 30n * 86_400n) {
  const { admin, publisher, mint, makers } = keys;
  // Every step skips what exists, so a run cut off by the endpoint can be started again.
  await createUsdcMint(rpc, admin, mint);
  await handMintToFaucet(rpc, admin, mint.address);

  if (!(await exists(rpc, (await findOracleConfigPda())[0]))) {
    await send(rpc, admin, [await getInitOracleInstructionAsync({ admin, publisher: publisher.address, programData: await programDataOf(ORACLE_PRINT_PROGRAM_ADDRESS) })]);
  }
  const slots = MARKET_CONFIGS.map(c => MARKET_IDS[c.id]);
  await send(rpc, admin, await Promise.all(slots.map(sectorIdx => getSetGuardedInstructionAsync({ admin, sectorIdx, guarded: true }))));
  const dataDay = dayNumber(file.data_day);
  if (!(await exists(rpc, (await findPrintPda({ dataDay }))[0]))) {
    await send(rpc, publisher, [
      await getPublishPrintInstructionAsync({ authority: publisher, dataDay, indexes: indexesOf(file), merkleRoot: hex(file.root) }),
    ]);
  }

  if (!(await exists(rpc, (await findProtocolConfigPda())[0]))) {
    await send(rpc, admin, [await getInitProtocolInstructionAsync({ admin, usdcMint: mint.address, programData: await programDataOf(PERP_MARKET_PROGRAM_ADDRESS) })]);
  }
  for (const cfg of MARKET_CONFIGS) {
    const [market] = await findMarketPda({ marketId: MARKET_IDS[cfg.id] });
    if (await exists(rpc, market)) continue;
    await send(rpc, admin, [
      await getCreateMarketInstructionAsync({
        admin,
        usdcMint: mint.address,
        marketId: MARKET_IDS[cfg.id],
        sectors: Uint8Array.from([MARKET_IDS[cfg.id]]),
        params: {
          maxLeverage: cfg.maxLeverage,
          maintMarginBps: Math.round(cfg.maintMarginRatio * 10_000),
          oiCapUsdc: BigInt(cfg.oiCapUsd) * 1_000_000n,
          priceBandBps: Math.round(cfg.priceBand * 10_000),
          takerFeeBps: Math.round(cfg.takerFeeRate * 10_000),
          fundingCapBps: Math.round(cfg.fundingCap * 10_000),
          fundingDivisor: 1,
          minQuoteSize: 10_000n,
          maxPrintAgeSecs,
        },
      }),
    ]);
  }

  // Makers: per market, test USDC from the reserve then collateral, skipped where the maker already has an account; then quotes.
  for (const maker of makers) {
    const [ownerToken] = await findAssociatedTokenPda({ mint: mint.address, owner: maker.address, tokenProgram: TOKEN_PROGRAM_ADDRESS });
    for (const cfg of MARKET_CONFIGS) {
      const [market] = await findMarketPda({ marketId: MARKET_IDS[cfg.id] });
      if (await exists(rpc, (await findTraderPda({ market, owner: maker.address }))[0])) continue;
      const ask = (indexOf(file, cfg.id) * 10_100n) / 10_000n;
      const need = backing(cfg.ladderSteps[cfg.ladderSteps.length - 1], ask, cfg.maxLeverage);
      await fundUsdc(rpc, admin, mint.address, maker.address, need);
      const [vault] = await findVaultPda({ market });
      await send(rpc, maker, [
        await getDepositCollateralInstructionAsync({ owner: maker, market, vault, ownerToken, amount: BigInt(need) * 1_000_000n }),
      ]);
    }
  }
  await postQuotes(rpc, makers, file);
}

/** A 64-byte keypair file as `solana-keygen` writes it. */
export function keypairBytes(json: string): Uint8Array {
  return Uint8Array.from(JSON.parse(json) as number[]);
}
