import { describe, expect, test } from "vitest";
import type { Print } from "../lib/data";
import { createMockTradeClient } from "./mockClient";

const ADDR_A = "7xKpR4mN8vLqW2sJ9tY6cF3dB1hA5eU8nZ4pV9mQw";
const ADDR_B = "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM";

const SAMPLE_PRINT: Print = {
  data_day: "2026-11-30",
  index: {
    LAUNCH: 353987,
    APPS: 313508,
    DEX: 101997,
    CARDS: 94655,
    MINING: 39474,
    YIELD: 11668,
    MEV: 5407,
  },
  rows: 826,
  window_revenue: {},
  history: {
    "2026-11-29": { LAUNCH: 351000, APPS: 310200, DEX: 101000, CARDS: 93000, MINING: 40100, YIELD: 11500, MEV: 5300 },
    "2026-11-30": { LAUNCH: 353987, APPS: 313508, DEX: 101997, CARDS: 94655, MINING: 39474, YIELD: 11668, MEV: 5407 },
  },
};

describe("MockTradeClient implementing TradeClient contract", () => {
  test("exposes venue-agnostic MarketView without reserve fields and computes DepthSnapshot", () => {
    const client = createMockTradeClient(SAMPLE_PRINT);
    const apps = client.getMarket("APPS");

    expect("baseReserve" in apps).toBe(false);
    expect("quoteReserve" in apps).toBe(false);
    expect(apps.markPrice).toBeGreaterThan(0);
    expect(apps.dailyIndex).toBeCloseTo(31.3508, 4);

    const depth = client.getDepth("APPS");
    expect(depth.markPrice).toBeCloseTo(apps.markPrice!, 6);
    expect(depth.indexPrice).toBeCloseTo(apps.dailyIndex, 6);
    expect(depth.asks.length).toBe(6);
    expect(depth.bids.length).toBe(6);
    expect(depth.asks[depth.asks.length - 1].fillPrice).toBeGreaterThan(depth.markPrice!);
    expect(depth.bids[0].fillPrice).toBeLessThan(depth.markPrice!);

    const customDepth = client.getDepth("APPS", [0.5, 2]);
    expect(customDepth.asks.map(a => a.size)).toEqual([2, 0.5]);
    expect(customDepth.bids.map(b => b.size)).toEqual([0.5, 2]);
  });

  test("emits canonical ProgramErrorCode values on order and collateral rejections", async () => {
    const client = createMockTradeClient(SAMPLE_PRINT);
    client.setTrader(ADDR_A);

    // BelowMinLot
    const qLot = client.quoteOrder("APPS", {
      side: "long",
      size: 0.001,
      leverage: 2,
      maxSlippagePct: 2,
      reduceOnly: false,
    });
    expect(qLot.valid).toBe(false);
    expect(qLot.errorCode).toBe("BelowMinLot");

    // ReduceOnlyViolation
    const qRo = client.quoteOrder("APPS", {
      side: "long",
      size: 0.5,
      leverage: 2,
      maxSlippagePct: 2,
      reduceOnly: true,
    });
    expect(qRo.errorCode).toBe("ReduceOnlyViolation");

    // PriceBandExceeded
    const qBand = client.quoteOrder(
      "APPS",
      { side: "long", size: 12, leverage: 2, maxSlippagePct: 25, reduceOnly: false },
      { collateral: 1_000_000 }
    );
    expect(qBand.errorCode).toBe("PriceBandExceeded");

    // SlippageExceeded
    const qSlip = client.quoteOrder("APPS", {
      side: "long",
      size: 0.5,
      leverage: 2,
      maxSlippagePct: 0.01,
      reduceOnly: false,
    });
    expect(qSlip.errorCode).toBe("SlippageExceeded");

    // InsufficientCollateral
    const qCol = client.quoteOrder(
      "APPS",
      { side: "long", size: 1.0, leverage: 2, maxSlippagePct: 5, reduceOnly: false },
      { collateral: 100 }
    );
    expect(qCol.errorCode).toBe("InsufficientCollateral");

    // Collateral deposit / withdrawal codes
    expect((await client.depositCollateral("APPS", 0)).errorCode).toBe("InvalidAmount");
    expect((await client.depositCollateral("APPS", 999_999)).errorCode).toBe("InsufficientWalletBalance");
    expect((await client.withdrawCollateral("LAUNCH", 9_999)).errorCode).toBe("WithdrawalLimitExceeded");
  });

  test("executes orders and emits TradeFilled and CollateralChanged canonical events", async () => {
    const client = createMockTradeClient(SAMPLE_PRINT);
    let ticks = 0;
    const unsub = client.subscribe(() => { ticks += 1; });

    client.setTrader(ADDR_A);
    expect(client.getTrader().address).toBe(ADDR_A);

    const dep = await client.depositCollateral("LAUNCH", 2000, "12:00");
    expect(dep.ok).toBe(true);
    expect(client.getTraderAccount("LAUNCH").collateral).toBe(7000);
    expect(client.getTrader().usdcBalance).toBe(48000);

    const open = await client.placeOrder(
      "APPS",
      { side: "long", size: 0.5, leverage: 2, maxSlippagePct: 2, reduceOnly: false },
      "12:01"
    );
    expect(open.ok).toBe(true);
    expect(open.quote.pending).toBe(false);
    expect(open.quote.valid).toBe(true);
    expect(open.event?.kind).toBe("TradeFilled");
    expect(open.event?.action).toBe("Open");
    expect(client.getTraderAccount("APPS").position?.size).toBeCloseTo(0.5, 4);

    // PositionFlipRejected
    const flip = await client.placeOrder(
      "APPS",
      { side: "short", size: 0.75, leverage: 2, maxSlippagePct: 2, reduceOnly: false },
      "12:02"
    );
    expect(flip.ok).toBe(false);
    expect(flip.errorCode).toBe("PositionFlipRejected");
    expect(flip.quote.valid).toBe(false);
    expect(flip.quote.errorCode).toBe("PositionFlipRejected");
    expect(flip.event).toBeNull();

    // History captures canonical events
    const appsHist = client.getHistory("APPS");
    expect(appsHist.events[0]?.kind).toBe("TradeFilled");
    expect(client.getHistory("LAUNCH").events[0]?.kind).toBe("CollateralChanged");
    expect(ticks).toBeGreaterThanOrEqual(3);

    unsub();
  });

  test("supports optional getPoolCurve capability gating", () => {
    const withCurve = createMockTradeClient(SAMPLE_PRINT, { enablePoolCurve: true });
    expect(typeof withCurve.getPoolCurve).toBe("function");
    const curve = withCurve.getPoolCurve?.("APPS", 0.5);
    expect(curve?.buyPts.length).toBeGreaterThan(10);
    expect(curve?.sellPts.length).toBeGreaterThan(10);

    const genericVenue = createMockTradeClient(SAMPLE_PRINT, { enablePoolCurve: false });
    expect(genericVenue.getPoolCurve).toBeUndefined();
  });

  test("setTrader keeps state for the same address and starts fresh for another", async () => {
    const client = createMockTradeClient(SAMPLE_PRINT);
    expect(client.getTrader().address).toBeNull();
    expect(client.getStatus()).toEqual({ loading: false, stale: false, unreachable: false });
    const order = { side: "long" as const, size: 0.5, leverage: 2, maxSlippagePct: 2, reduceOnly: false };

    client.setTrader(ADDR_A);
    expect((await client.depositCollateral("LAUNCH", 2000)).ok).toBe(true);
    expect((await client.placeOrder("APPS", order, "12:00")).quote.valid).toBe(true);
    const pool = client.getMarket("APPS").markPrice;
    const tape = client.getHistory("APPS").recentTrades.length;

    // same address after a disconnect resumes its state
    client.setTrader(null);
    expect(client.getTrader().address).toBeNull();
    client.setTrader(ADDR_A);
    expect(client.getTraderAccount("APPS").position?.size).toBeCloseTo(0.5, 4);
    expect(client.getTrader().usdcBalance).toBe(48000);
    expect(client.getUserFills()).toHaveLength(1);

    // another address starts fresh; pool and tape are shared
    client.setTrader(ADDR_B);
    expect(client.getTrader()).toEqual({ address: ADDR_B, usdcBalance: 50000 });
    expect(client.getTraderAccount("APPS").position).toBeUndefined();
    expect(client.getTraderAccount("LAUNCH").collateral).toBe(5000);
    expect(client.getUserFills()).toHaveLength(0);
    expect(client.getMarket("APPS").markPrice).toBe(pool);
    expect(client.getHistory("APPS").recentTrades).toHaveLength(tape);

    // switching back does not restore the first trader
    client.setTrader(ADDR_A);
    expect(client.getTraderAccount("APPS").position).toBeUndefined();
    expect(client.getUserFills()).toHaveLength(0);
  });
});
