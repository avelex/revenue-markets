import {
  createSolanaRpcFromTransport,
  getBase64Decoder,
  getBase64Encoder,
  getCompiledTransactionMessageDecoder,
  getTransactionDecoder,
  none,
  type Address,
  type RpcTransport,
} from "@solana/kit";
import { AccountState, getTokenEncoder } from "@solana-program/token";
import { describe, expect, test } from "vitest";
import type { Print } from "../../lib/data";
import type { OrderRequest, TradeClient, TransactionSender } from "../contract";
import { createMockTradeClient } from "../mockClient";
import type { SectorId } from "../types";
import { ChainTradeClient } from "./client";
import { marketFixture, oracleFixture, traderFixture } from "./fixtures";
import { getOracleConfigEncoder } from "./generated/oraclePrint";
import {
  getDepthSnapshotEncoder,
  getMarketEncoder,
  getOrderQuoteEncoder,
  getTradeFilledEventEncoder,
  getTraderAccountEncoder,
  GET_DEPTH_DISCRIMINATOR,
  OrderSide,
  QUOTE_ORDER_DISCRIMINATOR,
  TradeAction,
  type OrderQuoteArgs,
} from "./generated/perpMarket";

const MARKET_IDS: Record<SectorId, number> = { LAUNCH: 0, APPS: 1, DEX: 2, CARDS: 4, MINING: 5, YIELD: 6, MEV: 10 };
const ORDER: SectorId[] = ["APPS", "LAUNCH", "DEX", "MINING", "CARDS", "YIELD", "MEV"]; // MARKET_CONFIGS order
const OWNER = "Vote111111111111111111111111111111111111111" as Address;
const MAKER = "Stake11111111111111111111111111111111111111" as Address;
const PAYER = "11111111111111111111111111111112" as Address;
const PRINT: Print = { data_day: "2026-11-30", index: {}, rows: 0, window_revenue: {}, history: {} };
const LONG: OrderRequest = { side: "long", size: 0.5, leverage: 2, maxSlippagePct: 2, reduceOnly: false };
const b64 = getBase64Decoder();
const sig = new Uint8Array(64).fill(7);

const validQuote: OrderQuoteArgs = {
  valid: true,
  errorCode: 0,
  action: TradeAction.Open,
  maker: MAKER,
  fillPrice: 317_000n,
  postMarkPrice: 316_500n,
  impactBps: 31,
  notional: 15_850_000_000n,
  fee: 15_850_000n,
  requiredMargin: 7_925_000_000n,
  realizedPnl: 0n,
  estLiqIndex: 0n,
  resultingSize: 500_000n,
  resultingEntry: 317_000n,
};

/** A devnet stand-in: answers the five RPC methods the client uses from mutable state. */
function fakeChain() {
  const state = {
    down: false,
    marketsMissing: false,
    quote: validQuote,
    status: { err: null as unknown, confirmationStatus: "confirmed" as string | null },
    calls: [] as string[],
    lamports: 1_000_000_000,
  };
  const account = (bytes: Uint8Array | null) =>
    bytes && { data: [b64.decode(bytes), "base64"], executable: false, lamports: 1, owner: PAYER, rentEpoch: 0, space: bytes.length };
  const handle = (method: string, params: unknown[]): unknown => {
    switch (method) {
      case "getMultipleAccounts": {
        const keys = params[0] as string[];
        const oracle = getOracleConfigEncoder().encode(oracleFixture());
        const markets = ORDER.map(id =>
          state.marketsMissing ? null : getMarketEncoder().encode(marketFixture([MARKET_IDS[id]]))
        );
        const rest = keys.slice(8).map((_, i) =>
          i < 7
            ? i === 0 ? getTraderAccountEncoder().encode(traderFixture()) : null
            : getTokenEncoder().encode({
              mint: PAYER, owner: OWNER, amount: 5_000_000_000n, delegate: none(), state: AccountState.Initialized,
              isNative: none(), delegatedAmount: 0n, closeAuthority: none(),
            })
        );
        return { context: { slot: 1 }, value: [oracle, ...markets, ...rest].map(b => account(b as Uint8Array | null)) };
      }
      case "simulateTransaction": {
        const tx = getTransactionDecoder().decode(getBase64Encoder().encode(params[0] as string));
        const message = getCompiledTransactionMessageDecoder().decode(tx.messageBytes);
        const data = ("instructions" in message ? message.instructions : [])[0].data!;
        const is = (d: ArrayLike<number>) => Array.from(d).every((b, i) => data[i] === b);
        const ret = is(QUOTE_ORDER_DISCRIMINATOR)
          ? getOrderQuoteEncoder().encode(state.quote)
          : is(GET_DEPTH_DISCRIMINATOR)
            ? getDepthSnapshotEncoder().encode({
              markPrice: 316_000n,
              indexPrice: 313_508n,
              asks: [0.25, 0.5].map(s => ({ size: BigInt(s * 1e6), fillPrice: 317_000n, postPrice: 316_500n, notional: 1n, impactBps: 31, outsideBand: false })),
              bids: [{ size: 250_000n, fillPrice: 315_000n, postPrice: 315_500n, notional: 1n, impactBps: -31, outsideBand: false }],
            })
            : null;
        return { context: { slot: 1 }, value: { err: null, logs: [], accounts: null, unitsConsumed: 1, returnData: ret && { programId: PAYER, data: [b64.decode(ret), "base64"] } } };
      }
      case "getBalance":
        return { context: { slot: 1 }, value: state.lamports };
      case "getLatestBlockhash":
        return { context: { slot: 1 }, value: { blockhash: "11111111111111111111111111111111", lastValidBlockHeight: 10 } };
      case "getSignatureStatuses":
        return { context: { slot: 1 }, value: [state.status.confirmationStatus || state.status.err ? { slot: 1, confirmations: null, ...state.status } : null] };
      case "getTransaction": {
        const ev = getTradeFilledEventEncoder().encode({
          marketId: 1, trader: OWNER, side: OrderSide.Buy, action: TradeAction.Open, size: 500_000n, fillPrice: 317_000n,
          postMarkPrice: 316_500n, notional: 15_850_000_000n, fee: 15_850_000n, realizedPnl: 0n, ts: 1n,
        });
        return { slot: 1, meta: { err: null, logMessages: ["Program log: Instruction: PlaceOrder", `Program data: ${b64.decode(ev)}`] } };
      }
    }
    throw new Error(`unexpected ${method}`);
  };
  const transport: RpcTransport = (async ({ payload }: { payload: { id: string; method: string; params: unknown[] } }) => {
    state.calls.push(payload.method);
    if (state.down) throw new Error("fetch failed");
    return { jsonrpc: "2.0", id: payload.id, result: handle(payload.method, payload.params) };
  }) as RpcTransport;
  const client = new ChainTradeClient({
    rpc: createSolanaRpcFromTransport(transport),
    print: PRINT,
    marketIds: MARKET_IDS,
    usdcMint: PAYER,
    viewPayer: PAYER,
    quoteDelayMs: 0,
    pollMs: 0,
    confirmTimeoutMs: 30,
  });
  return { client, state };
}

/** Asks until the program's answer is in the cache. */
async function answered(client: ChainTradeClient, id: SectorId, params: OrderRequest) {
  for (let i = 0; i < 100; i++) {
    const q = client.quoteOrder(id, params);
    if (!q.pending) return q;
    await new Promise(r => setTimeout(r, 2));
  }
  throw new Error("no answer");
}

async function connected(signer: TransactionSender = async () => sig) {
  const chain = fakeChain();
  chain.client.setTrader(OWNER, signer);
  await chain.client.refresh();
  return chain;
}

describe("on-chain client reads", () => {
  test("first load failure is unreachable", async () => {
    const { client, state } = fakeChain();
    expect(client.getStatus()).toEqual({ loading: true, stale: false, unreachable: false });
    state.down = true;
    await client.refresh();
    expect(client.getStatus()).toEqual({ loading: false, stale: false, unreachable: true });
    expect(() => client.getMarkets()).toThrow();
  });

  test("missing market accounts count as unreachable", async () => {
    const { client, state } = fakeChain();
    state.marketsMissing = true;
    await client.refresh();
    expect(client.getStatus().unreachable).toBe(true);
  });

  test("one refresh is two requests; markets, trader and depth come from it", async () => {
    const { client, state } = await connected();
    expect(state.calls).toEqual(["getMultipleAccounts", "simulateTransaction"]);
    expect(client.getStatus()).toEqual({ loading: false, stale: false, unreachable: false });
    const apps = client.getMarket("APPS");
    expect(apps.markPrice).toBeCloseTo(31.6, 6);
    expect(apps.dailyIndex).toBeCloseTo(31.3508, 6);
    expect(client.getTrader()).toEqual({ address: OWNER, usdcBalance: 5000 });
    expect(client.getTraderAccount("APPS").collateral).toBe(2000);
    expect(client.getTraderAccount("LAUNCH").collateral).toBe(0);
    const depth = client.getDepth("APPS");
    expect(depth.asks.map(a => a.size)).toEqual([0.5, 0.25]);
    expect(depth.bids.map(b => b.fillPrice)).toEqual([31.5]);
    expect(depth.asks[0].impactPct).toBeCloseTo(0.31, 6);
  });

  test("a trader set while the first load is in flight is loaded by that refresh", async () => {
    const { client, state } = fakeChain();
    const first = client.refresh();
    client.setTrader(OWNER, async () => sig);
    await first;
    expect(client.getTrader()).toEqual({ address: OWNER, usdcBalance: 5000 });
    expect(state.calls.filter(c => c === "getMultipleAccounts")).toHaveLength(2);
  });

  test("a trader set from a change notification of a load is loaded right after it", async () => {
    const { client } = fakeChain();
    const off = client.subscribe(() => {
      if (!client.getTrader().address) client.setTrader(OWNER, async () => sig);
    });
    await client.refresh();
    await new Promise(r => setTimeout(r, 20));
    off();
    expect(client.getTrader()).toEqual({ address: OWNER, usdcBalance: 5000 });
  });

  test("a later refresh failure keeps the last snapshot and marks it stale", async () => {
    const { client, state } = await connected();
    state.down = true;
    await client.refresh();
    expect(client.getStatus()).toEqual({ loading: false, stale: true, unreachable: false });
    expect(client.getMarket("APPS").markPrice).toBeCloseTo(31.6, 6);
    state.down = false;
    await client.refresh();
    expect(client.getStatus().stale).toBe(false);
  });

  test("a quote is pending, then answered; a cache hit does not bump the version", async () => {
    const { client } = await connected();
    const pending = client.quoteOrder("APPS", LONG);
    expect(pending).toMatchObject({ pending: true, valid: false });
    const v0 = client.getVersion();
    const q = await answered(client, "APPS", LONG);
    expect(client.getVersion()).toBe(v0 + 1);
    const v = client.getVersion();
    expect(q).toMatchObject({ pending: false, valid: true, action: "Open", fillPrice: 31.7, fee: 15.85, requiredMargin: 7925 });
    expect(q.limitPrice).toBeCloseTo(31.6 * 1.02, 4);
    expect(client.quoteOrder("APPS", LONG)).toBe(q);
    expect(client.getVersion()).toBe(v);
  });

  test("a refresh clears the quote cache", async () => {
    const { client } = await connected();
    await answered(client, "APPS", LONG);
    await client.refresh();
    expect(client.quoteOrder("APPS", LONG).pending).toBe(true);
  });

  test("an error number is decoded to its name; an unknown one is a generic failure", async () => {
    const { client, state } = await connected();
    state.quote = { ...validQuote, valid: false, errorCode: 6006 };
    expect(await answered(client, "APPS", LONG)).toMatchObject({ valid: false, errorCode: "OiCapExceeded" });

    state.quote = { ...validQuote, valid: false, errorCode: 65_535 };
    const other = { ...LONG, size: 0.6 };
    const q = await answered(client, "APPS", other);
    expect(q.valid).toBe(false);
    expect(q.errorCode).toBeNull();
    expect(q.error).toBeTruthy();
  });
});

describe("on-chain client writes", () => {
  test("success: fresh quote, signer, confirmation, fill from the event", async () => {
    let signed = 0;
    const { client, state } = await connected(async () => (signed++, sig));
    state.calls.length = 0;
    const res = await client.placeOrder("APPS", LONG, "12:00");
    expect(signed).toBe(1);
    expect(res.ok).toBe(true);
    expect(res.signature).toMatch(/^[1-9A-HJ-NP-Za-km-z]{80,90}$/);
    expect(res.event).toMatchObject({ kind: "TradeFilled", side: "long", action: "Open", size: 0.5, fillPrice: 31.7, fee: 15.85 });
    expect(client.getUserFills()[0]).toMatchObject({ market: "APPS", size: 0.5, price: 31.7, time: "12:00" });
    expect(client.getHistory("APPS").recentTrades[0]).toMatchObject({ isUser: true, price: 31.7 });
    expect(state.calls).toEqual([
      "simulateTransaction", "getLatestBlockhash", "getSignatureStatuses", "getTransaction",
      "getMultipleAccounts", "simulateTransaction",
    ]);
  });

  test("a wallet refusal changes nothing", async () => {
    const { client, state } = await connected(async () => {
      throw new Error("User rejected the request.");
    });
    state.calls.length = 0;
    const res = await client.placeOrder("APPS", LONG, "12:00");
    expect(res).toMatchObject({ ok: false, errorCode: "WalletRejected", event: null });
    expect(client.getUserFills()).toHaveLength(0);
    expect(state.calls).not.toContain("getSignatureStatuses");
  });

  test("a program error from the confirmed status is shown by name", async () => {
    const { client, state } = await connected();
    state.status = { err: { InstructionError: [0, { Custom: 6004 }] }, confirmationStatus: null };
    const res = await client.placeOrder("APPS", LONG, "12:00");
    expect(res).toMatchObject({ ok: false, errorCode: "SlippageExceeded", event: null });
    expect(res.error).toContain("2.0% max slippage");
    expect(res.signature).toBeTruthy();
  });

  test("no confirmation in time: the outcome is unknown and the signature is kept", async () => {
    const { client, state } = await connected();
    state.status = { err: null, confirmationStatus: null };
    const res = await client.placeOrder("APPS", LONG, "12:00");
    expect(res).toMatchObject({ ok: false, errorCode: "OutcomeUnknown" });
    expect(res.signature).toBeTruthy();
  });

  test("a second call while one is in flight sends nothing", async () => {
    let release!: () => void;
    let signed = 0;
    const { client } = await connected(() => {
      signed++;
      return new Promise<Uint8Array>(r => (release = () => r(sig)));
    });
    const first = client.placeOrder("APPS", LONG, "12:00");
    const second = await client.depositCollateral("APPS", 100);
    expect(second).toMatchObject({ ok: false, errorCode: null });
    await new Promise(r => setTimeout(r, 10));
    release();
    expect((await first).ok).toBe(true);
    expect(signed).toBe(1);
  });

  test("a deposit is limited to the wallet balance", async () => {
    const { client } = await connected();
    expect(await client.depositCollateral("APPS", 0)).toMatchObject({ errorCode: "InvalidAmount" });
    expect(await client.depositCollateral("APPS", 6000)).toMatchObject({ errorCode: "InsufficientWalletBalance" });
  });

  test("a claim is one faucet transaction, and its error number is read from the faucet's table", async () => {
    let signed = 0;
    const { client, state } = await connected(async () => (signed++, sig));
    state.calls.length = 0;
    expect(await client.claimTestUsdc()).toMatchObject({ ok: true, errorCode: null });
    expect(signed).toBe(1);
    expect(state.calls.slice(0, 2)).toEqual(["getBalance", "getLatestBlockhash"]);
    // 6000 is SectorNotGuarded in perp-market and AlreadyFunded in test-faucet
    state.status = { err: { InstructionError: [0, { Custom: 6000 }] }, confirmationStatus: "confirmed" };
    expect(await client.claimTestUsdc()).toMatchObject({ ok: false, errorCode: "AlreadyFunded" });
  });

  test("a second claim while the first is pending sends nothing", async () => {
    let release!: () => void;
    let signed = 0;
    const { client } = await connected(() => (signed++, new Promise<Uint8Array>(r => (release = () => r(sig)))));
    const first = client.claimTestUsdc();
    expect(await client.claimTestUsdc()).toMatchObject({ ok: false, errorCode: null });
    await new Promise(r => setTimeout(r, 10));
    release();
    expect((await first).ok).toBe(true);
    expect(signed).toBe(1);
  });

  test("a wallet without SOL is told so before the wallet is asked", async () => {
    let signed = 0;
    const { client, state } = await connected(async () => (signed++, sig));
    state.lamports = 4_000;
    state.calls.length = 0;
    expect(await client.claimTestUsdc()).toMatchObject({ ok: false, errorCode: "InsufficientSol" });
    expect(signed).toBe(0);
    expect(state.calls).toEqual(["getBalance"]);
  });

  test("the simulation offers no claim", () => {
    expect((createMockTradeClient(PRINT) as TradeClient).claimTestUsdc).toBeUndefined();
  });

  test("without a signer the client serves reads and sends nothing", async () => {
    const { client, state } = fakeChain();
    await client.refresh();
    expect(client.getTrader().address).toBeNull();
    state.calls.length = 0;
    expect((await client.placeOrder("APPS", LONG, "12:00")).ok).toBe(false);
    expect(state.calls).toEqual([]);
  });
});
