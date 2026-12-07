import type { AreaData, BusinessDay, LineData, Time, WhitespaceData } from "lightweight-charts";
import type { Print } from "../lib/data";
import type { MarketView } from "./contract";
import { liquidationIndex, poolPriceOf } from "./engine";
import type { MarketState, Position, SectorId, Side, Timeframe, UserFill } from "./types";

type ChartMarket = MarketView | MarketState;

function markPriceOf(market: ChartMarket): number | null {
  return "markPrice" in market ? market.markPrice : poolPriceOf(market);
}

function markHistoryOf(market: ChartMarket): Map<string, number> {
  if ("markHistory" in market) {
    return new Map(market.markHistory.map(p => [p.day, p.mark]));
  }
  return new Map(market.poolHistory.map(p => [p.day, p.pool]));
}

export type PricePoint = {
  day: string;
  indexVal: number | null;
  poolVal: number | null;
};

export type PriceSeriesBundle = {
  days: string[];
  points: PricePoint[];
  byDay: Map<string, PricePoint>;
  indexData: (LineData<Time> | WhitespaceData<Time>)[];
  poolData: (AreaData<Time> | WhitespaceData<Time>)[];
  lastDay: string | null;
  hasIndexData: boolean;
};

export type ChartPriceLine = {
  id: string;
  price: number;
  title: string;
  kind: "band" | "entry-long" | "entry-short" | "liq";
};

export type ChartFillMarker = {
  id: string;
  time: Time;
  side: Side;
  text: string;
};

const TIMEFRAME_DAYS: Record<Timeframe, number | null> = {
  "14D": 14,
  "30D": 30,
  "90D": 90,
  "1Y": null,
};

/** Build strictly ascending series arrays for TradingView Lightweight Charts without fabricating gaps. */
export function buildPriceSeries(print: Print, market: ChartMarket): PriceSeriesBundle {
  const days = Object.keys(print.history).sort();
  const poolMap = markHistoryOf(market);
  const spotPool = markPriceOf(market);

  const points: PricePoint[] = [];
  const byDay = new Map<string, PricePoint>();
  const indexData: (LineData<Time> | WhitespaceData<Time>)[] = [];
  const poolData: (AreaData<Time> | WhitespaceData<Time>)[] = [];

  let hasIndexData = false;
  let seenPool = false;

  for (let idx = 0; idx < days.length; idx++) {
    const day = days[idx];
    const raw = print.history[day]?.[market.config.id];
    const indexVal = raw != null ? raw / 1e4 : null;
    const poolVal = idx === days.length - 1 ? spotPool : (poolMap.get(day) ?? null);

    const point: PricePoint = { day, indexVal, poolVal };
    points.push(point);
    byDay.set(day, point);

    const time = day as Time;
    if (indexVal != null) {
      hasIndexData = true;
      indexData.push({ time, value: indexVal });
    } else {
      indexData.push({ time });
    }

    if (poolVal != null) {
      seenPool = true;
      poolData.push({ time, value: poolVal });
    } else if (seenPool) {
      poolData.push({ time });
    }
  }

  return {
    days,
    points,
    byDay,
    indexData,
    poolData,
    lastDay: days.length > 0 ? days[days.length - 1] : null,
    hasIndexData,
  };
}

/** Compute logical bar indices with right breathing room for price-line labels and active-day markers. */
export function visibleLogicalRangeForTimeframe(
  totalPoints: number,
  tf: Timeframe,
  rightOffset = 6
): { from: number; to: number } | null {
  if (totalPoints < 2) return null;
  const count = TIMEFRAME_DAYS[tf];
  if (count == null || totalPoints <= count) {
    return { from: 0, to: totalPoints - 1 + rightOffset };
  }
  const from = Math.max(0, totalPoints - count);
  return { from, to: totalPoints - 1 + rightOffset };
}

/** Declarative horizontal reference lines: ±10% band plus open position Entry and Liquidation levels. */
export function buildChartPriceLines(
  market: ChartMarket,
  position: Position | undefined,
  collateral: number,
  explicitLiqIndex?: number | null
): ChartPriceLine[] {
  const lines: ChartPriceLine[] = [];
  const bandPct = Math.round(market.config.priceBand * 100);

  if (market.dailyIndex > 0) {
    lines.push(
      {
        id: "band-hi",
        price: market.dailyIndex * (1 + market.config.priceBand),
        title: `+${bandPct}% band`,
        kind: "band",
      },
      {
        id: "band-lo",
        price: market.dailyIndex * (1 - market.config.priceBand),
        title: `−${bandPct}% band`,
        kind: "band",
      }
    );
  }

  if (position && position.size > 0) {
    lines.push({
      id: "entry",
      price: position.entryPrice,
      title: `${position.side === "long" ? "Long" : "Short"} ${position.size.toFixed(2)}`,
      kind: position.side === "long" ? "entry-long" : "entry-short",
    });

    const liq = explicitLiqIndex !== undefined
      ? explicitLiqIndex
      : "markPrice" in market
        ? null
        : liquidationIndex(market, position, collateral);
    if (liq != null && Number.isFinite(liq)) {
      lines.push({
        id: "liq",
        price: liq,
        title: "Liq",
        kind: "liq",
      });
    }
  }

  return lines;
}

/** Build a single clean active-day marker representing user fills on the active market. */
export function buildFillMarkers(
  userFills: readonly UserFill[],
  marketId: SectorId,
  activeDay: string | null
): ChartFillMarker[] {
  if (!activeDay) return [];
  const matching = userFills.filter(f => f.market === marketId);
  if (matching.length === 0) return [];
  const latest = matching[0];
  const label = `${latest.side === "long" ? "Buy" : "Sell"} ${latest.size.toFixed(2)}`;
  return [
    {
      id: latest.id,
      time: activeDay as Time,
      side: latest.side,
      text: matching.length > 1 ? `${label} (${matching.length})` : label,
    },
  ];
}

/** Normalize a Lightweight Charts Time value (ISO string or BusinessDay) into YYYY-MM-DD. */
export function formatCrosshairDay(time: Time | undefined): string | null {
  if (time == null) return null;
  if (typeof time === "string") return time;
  if (typeof time === "object" && "year" in time && "month" in time && "day" in time) {
    const bd = time as BusinessDay;
    const mm = String(bd.month).padStart(2, "0");
    const dd = String(bd.day).padStart(2, "0");
    return `${bd.year}-${mm}-${dd}`;
  }
  return null;
}
