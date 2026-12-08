import type { Print } from "../../lib/data";
import {
  initialMarginUnits,
  liquidationIndexUnits,
  unitsToPp,
  unitsToSize,
  unitsToUsdc,
  unrealizedPnlUnits,
  withdrawableUnits,
  type MarketView,
  type TraderAccountView,
} from "../contract";
import { MARKET_BY_ID } from "../markets";
import type { PoolTrade, Position, SectorId, Side as UiSide } from "../types";
import type { OracleConfig } from "./generated/oraclePrint";
import { Side, type Market, type TraderAccount } from "./generated/perpMarket";

// Pure mapping from decoded program accounts to the views of `contract.ts` (design decisions 3, 4, 5).

/** Sector order of `SECTORS` in `registry/check.py`: the slot of each sector in the daily index on-chain. */
export const SECTOR_SLOTS = [
  "LAUNCH", "APPS", "DEX", "PERPS", "CARDS", "MINING", "YIELD", "DEPIN", "PREDICT", "PRIVACY", "MEV",
] as const;

const DAY_SECS = 86_400;

/** On-chain data day: whole days since 1970-01-01 (UTC). */
export function dayNumber(day: string): number {
  return Date.parse(`${day}T00:00:00Z`) / 1000 / DAY_SECS;
}

export function dayString(day: number): string {
  return new Date(day * DAY_SECS * 1000).toISOString().slice(0, 10);
}

function sectorsOf(market: Market): number[] {
  return [...market.sectors.slice(0, market.sectorCount)];
}

/** Daily index of a market in 1e-4 pp: the sum of its sectors' latest indexes. */
export function indexUnits(oracle: OracleConfig, market: Market): bigint {
  return sectorsOf(market).reduce((acc, s) => acc + BigInt(oracle.latestIndexes[s] ?? 0), 0n);
}

/** The mark is live only while a two-sided quote of the latest data day backs it. */
export function markUnits(oracle: OracleConfig, market: Market): bigint | null {
  return market.markLive && market.lastFundingDay === oracle.latestDay ? market.markPrice : null;
}

/** Time-weighted mark since the latest daily index, accumulated up to `now` the way the program does. */
export function twapUnits(oracle: OracleConfig, market: Market, now: number): bigint | null {
  if (market.lastFundingDay !== oracle.latestDay) return null;
  const mark = markUnits(oracle, market);
  let cum = market.twapPriceCum;
  let time = market.twapTimeCum;
  const elapsed = BigInt(now) - market.lastMarkTs;
  if (mark !== null && elapsed > 0n) {
    cum += mark * elapsed;
    time += elapsed;
  }
  if (time > 0n) return cum / time;
  return mark;
}

/** Estimated funding of the coming settlement as a signed decimal, capped like the program caps it. */
export function fundingEstimate(oracle: OracleConfig, market: Market, now: number): number | null {
  const twap = twapUnits(oracle, market, now);
  const index = indexUnits(oracle, market);
  if (twap === null || index === 0n) return null;
  const cap = (index * BigInt(market.params.fundingCapBps)) / 10_000n;
  let perContract = (twap - index) / BigInt(market.params.fundingDivisor);
  if (perContract > cap) perContract = cap;
  if (perContract < -cap) perContract = -cap;
  return Number(perContract) / Number(index);
}

/** Index of the data day before the published file's day, when the file is for the on-chain day. */
function prevIndex(print: Print, market: Market, dataDay: string, current: number): number {
  if (print.data_day !== dataDay) return current;
  const days = Object.keys(print.history).sort();
  const prev = days.length >= 2 ? print.history[days[days.length - 2]] : undefined;
  if (!prev) return current;
  let sum = 0;
  for (const s of sectorsOf(market)) {
    const v = prev[SECTOR_SLOTS[s]];
    if (v == null) return current;
    sum += v;
  }
  return sum / 1e4;
}

export type SessionMarket = {
  markHistory: readonly { day: string; mark: number }[];
  recentTrades: readonly PoolTrade[];
};

export function toMarketView(
  id: SectorId,
  oracle: OracleConfig,
  market: Market,
  print: Print,
  now: number,
  session: SessionMarket = { markHistory: [], recentTrades: [] }
): MarketView {
  const p = market.params;
  const ui = MARKET_BY_ID[id];
  const index = indexUnits(oracle, market);
  const dailyIndex = unitsToPp(index);
  const dataDay = dayString(oracle.latestDay);
  const mark = markUnits(oracle, market);
  const twap = twapUnits(oracle, market, now);
  const oiContracts = unitsToSize(market.openInterest);
  const oiUsd = unitsToUsdc((market.openInterest * index) / 10n);
  return {
    config: {
      id,
      name: ui.name,
      description: ui.description,
      maxLeverage: p.maxLeverage === 1 ? 1 : 2,
      maintMarginRatio: p.maintMarginBps / 10_000,
      takerFeeRate: p.takerFeeBps / 10_000,
      priceBand: p.priceBandBps / 10_000,
      fundingCap: p.fundingCapBps / 10_000,
      oiCapUsd: unitsToUsdc(p.oiCapUsdc),
      ladderSteps: ui.ladderSteps,
    },
    dailyIndex,
    prevDailyIndex: prevIndex(print, market, dataDay, dailyIndex),
    dataDay,
    markPrice: mark === null ? null : unitsToPp(mark),
    twapMarkPrice: twap === null ? null : unitsToPp(twap),
    fundingRate: fundingEstimate(oracle, market, now),
    // The program keeps one open interest figure: every long has a short on the other side.
    longOiContracts: oiContracts,
    shortOiContracts: oiContracts,
    openInterestUsd: { longUsd: oiUsd, shortUsd: oiUsd, totalUsd: oiUsd },
    insuranceFundUsd: unitsToUsdc(market.insuranceBalance),
    paused: market.paused,
    closeOnly: market.closeOnly,
    markHistory: session.markHistory,
    fundingHistory: [],
    recentTrades: session.recentTrades,
  };
}

function uiSide(side: Side): UiSide | null {
  return side === Side.Long ? "long" : side === Side.Short ? "short" : null;
}

export function toTraderAccountView(
  id: SectorId,
  oracle: OracleConfig,
  market: Market,
  trader: TraderAccount | undefined
): TraderAccountView {
  // The balance a trader sees is collateral plus the pending balance: a gain the settlement pool has not paid yet
  // counts toward equity and cannot be withdrawn (spec: program-interface).
  const collateralUnits = trader?.collateralUsdc ?? 0n;
  const pendingUnits = trader?.pendingUsdc ?? 0n;
  const worthUnits = collateralUnits + pendingUnits;
  const side = trader ? uiSide(trader.side) : null;
  const sizeUnits = trader?.size ?? 0n;
  if (!trader || side === null || sizeUnits === 0n) {
    const collateral = unitsToUsdc(worthUnits);
    return {
      market: id,
      collateral,
      position: undefined,
      unrealizedPnlIndex: 0,
      equity: collateral,
      initialMargin: 0,
      withdrawable: unitsToUsdc(collateralUnits),
      liquidationIndex: null,
    };
  }
  const index = indexUnits(oracle, market);
  const entry = trader.entryPrice;
  const lev = market.params.maxLeverage;
  const upnl = unrealizedPnlUnits(sizeUnits, entry, index, side);
  const liq = liquidationIndexUnits(worthUnits, sizeUnits, entry, side, BigInt(market.params.maintMarginBps));
  const position: Position = {
    market: id,
    side,
    size: unitsToSize(sizeUnits),
    entryPrice: unitsToPp(entry),
    openedAt: new Date(Number(trader.openedAt) * 1000).toISOString().slice(11, 16),
  };
  return {
    market: id,
    collateral: unitsToUsdc(worthUnits),
    position,
    unrealizedPnlIndex: unitsToUsdc(upnl),
    equity: unitsToUsdc(worthUnits + upnl),
    initialMargin: unitsToUsdc(initialMarginUnits(sizeUnits, entry, lev)),
    withdrawable: unitsToUsdc(withdrawableUnits(collateralUnits, sizeUnits, entry, index, side, lev, pendingUnits)),
    liquidationIndex: liq === null ? null : unitsToPp(liq),
  };
}

export function toTraderSnapshot(address: string | null, usdcUnits: bigint | null) {
  return { address, usdcBalance: address && usdcUnits !== null ? unitsToUsdc(usdcUnits) : 0 };
}
