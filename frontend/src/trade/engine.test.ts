import { describe, expect, test } from "vitest";
import type { Print } from "../lib/data";
import { createInitialStore } from "./markets";
import {
  buildPoolLadder,
  depositCollateral,
  executeOrder,
  fundingRateOf,
  isBandViolation,
  liquidationIndex,
  poolPriceOf,
  quoteOrder,
  withdrawCollateral,
  withdrawableCollateral,
} from "./engine";
import type { MarketState, Position } from "./types";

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

describe("perp-market math engine", () => {
  test("withdrawal limit deducts unrealized loss and ignores unrealized profit (spec scenarios)", () => {
    const store = createInitialStore(SAMPLE_PRINT);
    const baseMarket = store.markets.APPS;
    const pos: Position = { market: "APPS", side: "long", size: 10, entryPrice: 1.85, openedAt: "12:00" };

    // Spec scenario 1: $12,000 collateral, 10-contract long @ 1.85 on 2x, index 1.80 -> max $2,250
    const lossMarket: MarketState = { ...baseMarket, dailyIndex: 1.80 };
    expect(withdrawableCollateral(lossMarket, pos, 12000)).toBeCloseTo(2250, 6);

    // Spec scenario 2: same trader, index 2.00 -> max $2,750 (profit not withdrawable)
    const profitMarket: MarketState = { ...baseMarket, dailyIndex: 2.00 };
    expect(withdrawableCollateral(profitMarket, pos, 12000)).toBeCloseTo(2750, 6);
  });

  test("price band rejects moving further out and allows returning toward daily index", () => {
    // Index 2.00, 10% band, current 2.15 -> buy to 2.25 rejected
    expect(isBandViolation(2.0, 2.15, 2.25, 0.10)).toBe(true);
    // Index 2.00, 10% band, current 2.30 -> sell to 2.25 allowed
    expect(isBandViolation(2.0, 2.30, 2.25, 0.10)).toBe(false);
  });

  test("funding rate is capped at ±2% of notional", () => {
    const store = createInitialStore(SAMPLE_PRINT);
    const m: MarketState = { ...store.markets.APPS, dailyIndex: 1.85, twapPoolPrice: 1.90 };
    // (1.90 - 1.85) / 1.85 = 2.70% -> capped at 2.00%
    expect(fundingRateOf(m)).toBeCloseTo(0.02, 6);
    const mEq: MarketState = { ...store.markets.APPS, dailyIndex: 1.85, twapPoolPrice: 1.85 };
    expect(fundingRateOf(mEq)).toBe(0);
  });

  test("order below minimum lot is rejected", () => {
    const store = createInitialStore(SAMPLE_PRINT);
    const q = quoteOrder(store.markets.APPS, undefined, 15000, {
      side: "long",
      size: 0.005,
      leverage: 2,
      maxSlippagePct: 2,
      reduceOnly: false,
    });
    expect(q.valid).toBe(false);
    expect(q.error).toContain("0.01");
  });

  test("opening, increasing, rejecting flip, and closing position updates pool and insurance fund", () => {
    let store = createInitialStore(SAMPLE_PRINT);
    const startPool = poolPriceOf(store.markets.APPS);
    const startFund = store.markets.APPS.insuranceFundUsd;

    // Open 0.50 long on APPS
    const openRes = executeOrder(
      store,
      "APPS",
      { side: "long", size: 0.5, leverage: 2, maxSlippagePct: 2, reduceOnly: false },
      "12:01"
    );
    expect(openRes.quote.valid).toBe(true);
    store = openRes.store;
    expect(poolPriceOf(store.markets.APPS)).toBeGreaterThan(startPool);
    expect(store.markets.APPS.insuranceFundUsd).toBeCloseTo(startFund + openRes.quote.fee, 4);
    expect(store.positions.APPS?.size).toBeCloseTo(0.5, 4);
    expect(store.markets.APPS.recentTrades[0]?.isUser).toBe(true);

    // Attempt to flip side (short 0.75 while holding 0.50 long) -> rejected
    const flipQuote = quoteOrder(store.markets.APPS, store.positions.APPS, store.collateral.APPS, {
      side: "short",
      size: 0.75,
      leverage: 2,
      maxSlippagePct: 2,
      reduceOnly: false,
    });
    expect(flipQuote.valid).toBe(false);
    expect(flipQuote.error).toContain("Close your existing position");

    // Close 0.50 long via short
    const closeRes = executeOrder(
      store,
      "APPS",
      { side: "short", size: 0.5, leverage: 2, maxSlippagePct: 2, reduceOnly: true },
      "12:05"
    );
    expect(closeRes.quote.valid).toBe(true);
    expect(closeRes.quote.action).toBe("Close");
    expect(closeRes.store.positions.APPS).toBeUndefined();
    expect(closeRes.store.userFills.length).toBe(2);
  });

  test("order pushing pool price outside ±10% price band is rejected", () => {
    let store = createInitialStore(SAMPLE_PRINT);
    // Give huge collateral so margin is not the limiting factor
    store = { ...store, collateral: { ...store.collateral, APPS: 1_000_000 } };
    const q = quoteOrder(store.markets.APPS, undefined, store.collateral.APPS, {
      side: "long",
      size: 12,
      leverage: 2,
      maxSlippagePct: 25,
      reduceOnly: false,
    });
    expect(q.valid).toBe(false);
    expect(q.error).toContain("±10%");
  });

  test("liquidation index matches 5% maintenance margin on daily index", () => {
    const store = createInitialStore(SAMPLE_PRINT);
    const pos: Position = { market: "APPS", side: "long", size: 1, entryPrice: 30, openedAt: "12:00" };
    // Collateral = 15,000 -> equity = 15000 + 1000*(I - 30) = 0.05*1000*I -> 950*I = 15000 -> I = 15.7895
    const liq = liquidationIndex(store.markets.APPS, pos, 15000);
    expect(liq).not.toBeNull();
    expect(liq!).toBeCloseTo(15000 / 950, 4);
  });

  test("isolated collateral deposit and withdraw keep markets separate", () => {
    const store = createInitialStore(SAMPLE_PRINT);
    const dep = depositCollateral(store, "LAUNCH", 2000);
    expect(dep.error).toBeNull();
    expect(dep.store.collateral.LAUNCH).toBe(7000);
    expect(dep.store.collateral.APPS).toBe(15000);
    expect(dep.store.walletUsdc).toBe(48000);

    const wBad = withdrawCollateral(dep.store, "LAUNCH", 9000);
    expect(wBad.error).not.toBeNull();

    const wOk = withdrawCollateral(dep.store, "LAUNCH", 1000);
    expect(wOk.error).toBeNull();
    expect(wOk.store.collateral.LAUNCH).toBe(6000);
    expect(wOk.store.walletUsdc).toBe(49000);
  });

  test("pool ladder generates ordered ask and bid tiers", () => {
    const store = createInitialStore(SAMPLE_PRINT);
    const { asks, bids } = buildPoolLadder(store.markets.APPS);
    expect(asks.length).toBe(6);
    expect(bids.length).toBe(6);
    const spot = poolPriceOf(store.markets.APPS);
    expect(asks[asks.length - 1].fillPrice).toBeGreaterThan(spot);
    expect(bids[0].fillPrice).toBeLessThan(spot);
  });
});
