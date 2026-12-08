import type { Address } from "@solana/kit";
import type { OracleConfig } from "./generated/oraclePrint";
import { Side, type Market, type TraderAccount } from "./generated/perpMarket";

// Decoded accounts for unit tests. Indexes follow data/2026-11-30/index.json in sector slot order.

export const DAY_2026_11_30 = 20_787;
export const INDEXES = [353987, 313508, 101997, 55694, 94655, 39474, 11668, 12977, 6062, 4571, 5407];
const ZERO = "11111111111111111111111111111111" as Address;

export function oracleFixture(over: Partial<OracleConfig> = {}): OracleConfig {
  return {
    discriminator: new Uint8Array(8),
    admin: ZERO,
    publisher: ZERO,
    guardedMask: 0b10001110111,
    latestDay: DAY_2026_11_30,
    latestPublishedAt: 1_000_000n,
    latestIndexes: [...INDEXES, ...new Array(32 - INDEXES.length).fill(0)],
    latestMerkleRoot: new Uint8Array(32),
    bump: 255,
    ...over,
  };
}

export function marketFixture(sectors: number[], over: Partial<Market> = {}): Market {
  return {
    discriminator: new Uint8Array(8),
    marketId: sectors[0],
    sectorCount: sectors.length,
    sectors: Uint8Array.from([...sectors, ...new Array(8 - sectors.length).fill(0)]),
    params: {
      maxLeverage: 2,
      maintMarginBps: 500,
      oiCapUsdc: 500_000_000_000n,
      priceBandBps: 1000,
      takerFeeBps: 10,
      fundingCapBps: 200,
      fundingDivisor: 1,
      minQuoteSize: 10_000n,
      maxPrintAgeSecs: 30n * 86_400n,
    },
    paused: false,
    closeOnly: false,
    openInterest: 2_000_000n,
    usdcVault: ZERO,
    insuranceBalance: 1_500_000_000n,
    deficit: 0n,
    pnlPool: 0n,
    venueState: ZERO,
    markPrice: 316_000n,
    markLive: true,
    twapPriceCum: 0n,
    twapTimeCum: 0n,
    lastMarkTs: 1_000_000n,
    lastFundingDay: DAY_2026_11_30,
    cumFunding: 0n,
    bump: 255,
    reserved: new Array(7).fill(0n),
    ...over,
  };
}

export function traderFixture(over: Partial<TraderAccount> = {}): TraderAccount {
  return {
    discriminator: new Uint8Array(8),
    owner: ZERO,
    market: ZERO,
    collateralUsdc: 2_000_000_000n,
    pendingUsdc: 0n,
    side: Side.Flat,
    size: 0n,
    entryPrice: 0n,
    lastCumFunding: 0n,
    openedAt: 0n,
    bump: 255,
    reserved: new Array(7).fill(0n),
    ...over,
  };
}
