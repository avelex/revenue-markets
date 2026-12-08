import { describe, expect, test } from "vitest";
import type { Print } from "../../lib/data";
import {
  liquidationIndexUnits,
  unitsToPp,
  unitsToUsdc,
  unrealizedPnlUnits,
  withdrawableUnits,
} from "../contract";
import { DAY_2026_11_30, marketFixture, oracleFixture, traderFixture } from "./fixtures";
import { Side } from "./generated/perpMarket";
import { dayNumber, dayString, toMarketView, toTraderAccountView, toTraderSnapshot } from "./snapshot";

const PRINT: Print = {
  data_day: "2026-11-30",
  index: { APPS: 313508 },
  rows: 0,
  window_revenue: {},
  history: {
    "2026-11-29": { APPS: 310200, DEX: 101000 },
    "2026-11-30": { APPS: 313508, DEX: 101997 },
  },
};
const NOW = 1_000_100;

describe("snapshot mapping", () => {
  test("data day is days since 1970-01-01", () => {
    expect(dayNumber("2026-11-30")).toBe(DAY_2026_11_30);
    expect(dayString(DAY_2026_11_30)).toBe("2026-11-30");
  });

  test("market with a live mark", () => {
    const m = toMarketView("APPS", oracleFixture(), marketFixture([1]), PRINT, NOW);
    expect(m.dailyIndex).toBeCloseTo(31.3508, 6);
    expect(m.prevDailyIndex).toBeCloseTo(31.02, 6);
    expect(m.dataDay).toBe("2026-11-30");
    expect(m.markPrice).toBeCloseTo(31.6, 6);
    expect(m.twapMarkPrice).toBeCloseTo(31.6, 6);
    // (31.60 - 31.3508) / 31.3508, under the 2% cap
    expect(m.fundingRate).toBeCloseTo((316_000 - 313_508) / 313_508, 4);
    expect(m.longOiContracts).toBe(2);
    expect(m.openInterestUsd.totalUsd).toBeCloseTo(2 * 1000 * 31.3508, 2);
    expect(m.insuranceFundUsd).toBe(1500);
    expect(m.config.maxLeverage).toBe(2);
    expect(m.config.takerFeeRate).toBe(0.001);
    expect(m.config.oiCapUsd).toBe(500_000);
    expect(m.fundingHistory).toEqual([]);
  });

  test("market without a mark price reports it as absent, not zero", () => {
    const m = toMarketView("APPS", oracleFixture(), marketFixture([1], { markLive: false }), PRINT, NOW);
    expect(m.markPrice).toBeNull();
    expect(m.twapMarkPrice).toBeNull();
    expect(m.fundingRate).toBeNull();
    // a mark left over from an older data day is not live either
    const old = toMarketView("APPS", oracleFixture(), marketFixture([1], { lastFundingDay: DAY_2026_11_30 - 1 }), PRINT, NOW);
    expect(old.markPrice).toBeNull();
  });

  test("time-weighted mark accumulates to now", () => {
    const m = marketFixture([1], { twapPriceCum: 310_000n * 100n, twapTimeCum: 100n, lastMarkTs: 1_000_000n });
    // 100 s at 31.00 then 100 s at 31.60
    expect(toMarketView("APPS", oracleFixture(), m, PRINT, NOW).twapMarkPrice).toBeCloseTo(31.3, 6);
  });

  test("composite sector list sums its sectors", () => {
    const m = toMarketView("APPS", oracleFixture(), marketFixture([1, 2]), PRINT, NOW);
    expect(m.dailyIndex).toBeCloseTo(31.3508 + 10.1997, 6);
    expect(m.prevDailyIndex).toBeCloseTo(31.02 + 10.1, 6);
  });

  test("previous index falls back to the current one when the file is for another day", () => {
    const m = toMarketView("APPS", oracleFixture({ latestDay: DAY_2026_11_30 + 1 }), marketFixture([1]), PRINT, NOW);
    expect(m.prevDailyIndex).toBe(m.dailyIndex);
  });

  test("trader with no account", () => {
    const acc = toTraderAccountView("APPS", oracleFixture(), marketFixture([1]), undefined);
    expect(acc).toMatchObject({ collateral: 0, position: undefined, equity: 0, withdrawable: 0, liquidationIndex: null });
    expect(toTraderSnapshot(null, 5_000_000n)).toEqual({ address: null, usdcBalance: 0 });
    expect(toTraderSnapshot("abc", 5_000_000n)).toEqual({ address: "abc", usdcBalance: 5 });
  });

  test("the balance is collateral plus the pending balance; only collateral is withdrawable", () => {
    const flat = traderFixture({ collateralUsdc: 976_980_000n, pendingUsdc: 20_000_000n });
    expect(toTraderAccountView("APPS", oracleFixture(), marketFixture([1]), flat)).toMatchObject({ collateral: 996.98, equity: 996.98, withdrawable: 976.98 });
    // a long 0.5 from 31.50 pp with the index at 31.3508 pp is $74.60 down: the pending $20 offsets the loss first
    const long = traderFixture({ collateralUsdc: 8_000_000_000n, pendingUsdc: 20_000_000n, side: Side.Long, size: 500_000n, entryPrice: 315_000n });
    const acc = toTraderAccountView("APPS", oracleFixture(), marketFixture([1]), long);
    expect(acc.collateral).toBe(8020);
    expect(acc.equity).toBeCloseTo(8020 - 74.6, 6);
    expect(acc.withdrawable).toBeCloseTo(8000 + (20 - 74.6) - 7875, 6);
  });

  test.each([
    ["long", Side.Long],
    ["short", Side.Short],
  ] as const)("%s position against the reference math", (side, chainSide) => {
    const trader = traderFixture({ side: chainSide, size: 500_000n, entryPrice: 315_000n, openedAt: 1_000_000n });
    const acc = toTraderAccountView("APPS", oracleFixture(), marketFixture([1]), trader);
    const index = 313_508n;
    expect(acc.position).toMatchObject({ side, size: 0.5, entryPrice: 31.5 });
    expect(acc.collateral).toBe(2000);
    expect(acc.unrealizedPnlIndex).toBe(unitsToUsdc(unrealizedPnlUnits(500_000n, 315_000n, index, side)));
    expect(acc.equity).toBeCloseTo(2000 + acc.unrealizedPnlIndex, 6);
    expect(acc.initialMargin).toBeCloseTo((0.5 * 1000 * 31.5) / 2, 6);
    expect(acc.withdrawable).toBe(unitsToUsdc(withdrawableUnits(2_000_000_000n, 500_000n, 315_000n, index, side, 2)));
    expect(acc.liquidationIndex).toBe(unitsToPp(liquidationIndexUnits(2_000_000_000n, 500_000n, 315_000n, side, 500n)!));
    expect(Math.sign(acc.unrealizedPnlIndex)).toBe(side === "long" ? -1 : 1);
  });
});
