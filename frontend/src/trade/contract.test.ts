import { describe, expect, test } from "vitest";
import {
  ALL_PROGRAM_ERROR_CODES,
  BPS_SCALE,
  MIN_LOT_UNITS,
  PRICE_SCALE,
  SECTOR_SUM_UNITS,
  SIZE_SCALE,
  USDC_SCALE,
  fundingRateBps,
  initialMarginUnits,
  liquidationIndexUnits,
  notionalUnits,
  ppToUnits,
  sizeToUnits,
  unitsToPp,
  unitsToSize,
  unitsToUsdc,
  unrealizedPnlUnits,
  usdcToUnits,
  withdrawableUnits,
} from "./contract";

describe("program-interface fixed-point contract", () => {
  test("scale constants and round-trip conversions match design.md", () => {
    expect(PRICE_SCALE).toBe(10_000n);
    expect(SIZE_SCALE).toBe(1_000_000n);
    expect(USDC_SCALE).toBe(1_000_000n);
    expect(BPS_SCALE).toBe(10_000n);
    expect(MIN_LOT_UNITS).toBe(10_000n);
    expect(SECTOR_SUM_UNITS).toBe(1_000_000n);

    expect(ppToUnits(31.3508)).toBe(313_508n);
    expect(unitsToPp(313_508n)).toBe(31.3508);

    expect(sizeToUnits(0.01)).toBe(10_000n);
    expect(unitsToSize(10_000n)).toBe(0.01);

    expect(usdcToUnits(18_500)).toBe(18_500_000_000n);
    expect(unitsToUsdc(18_500_000_000n)).toBe(18_500);
  });

  test("notional vector: 10 contracts at 1.85 pp equals $18,500.000000 exactly", () => {
    const size = sizeToUnits(10); // 10_000_000n
    const price = ppToUnits(1.85); // 18_500n
    const notional = notionalUnits(size, price);

    expect(notional).toBe(18_500_000_000n);
    expect(unitsToUsdc(notional)).toBe(18_500);
    expect(initialMarginUnits(size, price, 2)).toBe(9_250_000_000n);
    expect(initialMarginUnits(size, price, 1)).toBe(18_500_000_000n);
  });

  test("withdrawable collateral vectors match perp-market spec scenarios", () => {
    const col = usdcToUnits(12_000);
    const size = sizeToUnits(10);
    const entry = ppToUnits(1.85);

    // Unrealized loss: index 1.80 -> uPnL = -$500, init margin = $9,250 -> max withdraw $2,250
    expect(withdrawableUnits(col, size, entry, ppToUnits(1.80), "long", 2)).toBe(usdcToUnits(2_250));

    // Unrealized profit: index 2.00 -> profit excluded, init margin = $9,250 -> max withdraw $2,750
    expect(withdrawableUnits(col, size, entry, ppToUnits(2.00), "long", 2)).toBe(usdcToUnits(2_750));

    // Flat position -> full collateral withdrawable
    expect(withdrawableUnits(col, 0n, 0n, ppToUnits(2.00), "long", 2)).toBe(col);
  });

  test("realized / unrealized PnL vector: 10-contract long 1.85 -> 2.50 equals +$6,500", () => {
    const pnlLong = unrealizedPnlUnits(sizeToUnits(10), ppToUnits(1.85), ppToUnits(2.50), "long");
    expect(pnlLong).toBe(usdcToUnits(6_500));

    const pnlShort = unrealizedPnlUnits(sizeToUnits(10), ppToUnits(1.85), ppToUnits(2.50), "short");
    expect(pnlShort).toBe(-usdcToUnits(6_500));
  });

  test("funding rate vector clamps at ±200 bps (±2%)", () => {
    // TWAP 1.90 vs Index 1.85 -> +270 bps raw -> clamped to +200 bps
    expect(fundingRateBps(ppToUnits(1.90), ppToUnits(1.85), 200n)).toBe(200n);
    // TWAP 1.75 vs Index 1.85 -> -540 bps raw -> clamped to -200 bps
    expect(fundingRateBps(ppToUnits(1.75), ppToUnits(1.85), 200n)).toBe(-200n);
    // TWAP == Index -> 0 bps
    expect(fundingRateBps(ppToUnits(1.85), ppToUnits(1.85), 200n)).toBe(0n);
    // Small positive spread: TWAP 1.86 vs Index 1.85 -> floor(100 * 10000 / 18500) = 54 bps
    expect(fundingRateBps(ppToUnits(1.86), ppToUnits(1.85), 200n)).toBe(54n);
  });

  test("liquidation index vector matches 5% MMR on daily index", () => {
    // 1-contract long @ 30.00 pp with $15,000 collateral and 500 bps MMR:
    // I = (30 - 15) / 0.95 = 15.78947... -> 157_894 (15.7894 pp)
    const longLiq = liquidationIndexUnits(usdcToUnits(15_000), sizeToUnits(1), ppToUnits(30), "long", 500n);
    expect(longLiq).toBe(157_894n);

    // Fully collateralized 1x long with extra margin (collateral > entry notional) -> null
    expect(liquidationIndexUnits(usdcToUnits(35_000), sizeToUnits(1), ppToUnits(30), "long", 500n)).toBeNull();

    // 1-contract short @ 30.00 pp with $15,000 collateral and 500 bps MMR:
    // I = (30 + 15) / 1.05 = 42.85714... -> 428_571 (42.8571 pp)
    const shortLiq = liquidationIndexUnits(usdcToUnits(15_000), sizeToUnits(1), ppToUnits(30), "short", 500n);
    expect(shortLiq).toBe(428_571n);
  });

  test("exports complete canonical error code catalog", () => {
    expect(ALL_PROGRAM_ERROR_CODES.length).toBe(35);
    expect(new Set(ALL_PROGRAM_ERROR_CODES).size).toBe(35);
  });
});
