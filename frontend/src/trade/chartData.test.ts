import { describe, expect, test } from "vitest";
import type { Print } from "../lib/data";
import { createInitialStore } from "./markets";
import { createMockTradeClient } from "./mockClient";
import {
  buildChartPriceLines,
  buildFillMarkers,
  buildPriceSeries,
  formatCrosshairDay,
  visibleLogicalRangeForTimeframe,
} from "./chartData";
import { visibleChartTabs } from "./TradeChart";
import type { Position, UserFill } from "./types";

function makePrint(days: string[], missingDay?: string): Print {
  const history: Print["history"] = {};
  days.forEach((day, i) => {
    history[day] = {
      APPS: day === missingDay ? null : 300000 + i * 1000,
      LAUNCH: 350000,
      DEX: 100000,
      CARDS: 90000,
      MINING: 40000,
      YIELD: 12000,
      MEV: 5000,
    };
  });
  const last = days[days.length - 1];
  return {
    data_day: last,
    index: {
      APPS: history[last].APPS ?? 310000,
      LAUNCH: 350000,
      DEX: 100000,
      CARDS: 90000,
      MINING: 40000,
      YIELD: 12000,
      MEV: 5000,
    },
    rows: 826,
    window_revenue: {},
    history,
  };
}

describe("TradingView chart data helpers", () => {
  test("buildPriceSeries sorts days, preserves gaps as whitespace, and uses live spot pool on latest day", () => {
    const unsorted = ["2026-11-30", "2026-11-28", "2026-11-29"];
    const print = makePrint(unsorted, "2026-11-29");
    const store = createInitialStore(print);
    // Simulate a moved virtual pool price
    const movedMarket = {
      ...store.markets.APPS,
      quoteReserve: store.markets.APPS.baseReserve * 32.5,
    };

    const bundle = buildPriceSeries(print, movedMarket);

    expect(bundle.days).toEqual(["2026-11-28", "2026-11-29", "2026-11-30"]);
    expect(bundle.hasIndexData).toBe(true);
    expect(bundle.lastDay).toBe("2026-11-30");

    // Middle day has null index -> WhitespaceData (no value property)
    expect("value" in bundle.indexData[0]).toBe(true);
    expect("value" in bundle.indexData[1]).toBe(false);
    expect("value" in bundle.indexData[2]).toBe(true);

    // Latest pool point reflects live spot pool
    const lastPool = bundle.poolData[bundle.poolData.length - 1];
    expect("value" in lastPool && lastPool.value).toBeCloseTo(32.5, 6);
    expect(bundle.byDay.get("2026-11-30")?.poolVal).toBeCloseTo(32.5, 6);
  });

  test("visibleLogicalRangeForTimeframe slices presets with right breathing room and clamps short series", () => {
    expect(visibleLogicalRangeForTimeframe(120, "14D", 4)).toEqual({ from: 106, to: 123 });
    expect(visibleLogicalRangeForTimeframe(120, "90D", 6)).toEqual({ from: 30, to: 125 });
    expect(visibleLogicalRangeForTimeframe(120, "1Y", 8)).toEqual({ from: 0, to: 127 });
    expect(visibleLogicalRangeForTimeframe(10, "90D", 6)).toEqual({ from: 0, to: 15 });
    expect(visibleLogicalRangeForTimeframe(1, "14D")).toBeNull();
    expect(visibleLogicalRangeForTimeframe(0, "90D")).toBeNull();
  });

  test("buildChartPriceLines emits ±10% band and adds Entry + Liq only when a position is open", () => {
    const print = makePrint(["2026-11-29", "2026-11-30"]);
    const store = createInitialStore(print);
    const market = store.markets.APPS;

    const flatLines = buildChartPriceLines(market, undefined, 15000);
    expect(flatLines.map(l => l.id)).toEqual(["band-hi", "band-lo"]);
    expect(flatLines[0].price).toBeCloseTo(market.dailyIndex * 1.1, 6);
    expect(flatLines[1].price).toBeCloseTo(market.dailyIndex * 0.9, 6);

    const pos: Position = {
      market: "APPS",
      side: "long",
      size: 0.5,
      entryPrice: 31.2,
      openedAt: "14:00",
    };
    const posLines = buildChartPriceLines(market, pos, 10000);
    expect(posLines.map(l => l.id)).toEqual(["band-hi", "band-lo", "entry", "liq"]);
    expect(posLines[2]).toMatchObject({ kind: "entry-long", title: "Long 0.50", price: 31.2 });
    expect(posLines[3].kind).toBe("liq");
    expect(posLines[3].price).toBeLessThan(31.2);
  });

  test("buildFillMarkers filters by active market and summarizes multiple active-day fills", () => {
    const fills: UserFill[] = [
      { id: "f2", time: "14:10", market: "APPS", side: "short", action: "Reduce", size: 0.25, price: 31.5, notional: 7875, fee: 7.875, realizedPnl: 12 },
      { id: "f1", time: "14:00", market: "APPS", side: "long", action: "Open", size: 0.5, price: 31.2, notional: 15600, fee: 15.6, realizedPnl: null },
      { id: "f0", time: "13:50", market: "LAUNCH", side: "long", action: "Open", size: 1.0, price: 35.0, notional: 35000, fee: 35, realizedPnl: null },
    ];

    expect(buildFillMarkers(fills, "APPS", "2026-11-30")).toEqual([
      { id: "f2", time: "2026-11-30", side: "short", text: "Sell 0.25 (2)" },
    ]);
    expect(buildFillMarkers(fills, "LAUNCH", "2026-11-30")).toEqual([
      { id: "f0", time: "2026-11-30", side: "long", text: "Buy 1.00" },
    ]);
    expect(buildFillMarkers(fills, "DEX", "2026-11-30")).toEqual([]);
    expect(buildFillMarkers(fills, "APPS", null)).toEqual([]);
  });

  test("formatCrosshairDay normalizes ISO strings and BusinessDay objects", () => {
    expect(formatCrosshairDay("2026-11-30")).toBe("2026-11-30");
    expect(formatCrosshairDay({ year: 2026, month: 3, day: 5 })).toBe("2026-03-05");
    expect(formatCrosshairDay(undefined)).toBeNull();
  });

  test("buildPriceSeries and buildChartPriceLines work with venue-agnostic MarketView", () => {
    const print = makePrint(["2026-11-29", "2026-11-30"]);
    const client = createMockTradeClient(print);
    const market = client.getMarket("APPS");
    const bundle = buildPriceSeries(print, market);

    expect(bundle.hasIndexData).toBe(true);
    expect(bundle.byDay.get("2026-11-30")?.poolVal).toBeCloseTo(market.markPrice!, 6);

    const pos: Position = { market: "APPS", side: "long", size: 0.5, entryPrice: 31.0, openedAt: "12:00" };
    const lines = buildChartPriceLines(market, pos, 10000, 11.5);
    expect(lines.map(l => l.id)).toEqual(["band-hi", "band-lo", "entry", "liq"]);
    expect(lines[3].price).toBe(11.5);
  });

  test("visibleChartTabs gates Pool Curve on optional venue capability", () => {
    expect(visibleChartTabs(true).map(t => t.id)).toEqual(["price", "curve", "funding"]);
    expect(visibleChartTabs(false).map(t => t.id)).toEqual(["price", "funding"]);
  });
});
