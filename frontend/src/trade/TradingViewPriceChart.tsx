import {
  AreaSeries,
  ColorType,
  CrosshairMode,
  LineSeries,
  LineStyle,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
} from "lightweight-charts";
import { useEffect, useRef } from "react";
import {
  formatCrosshairDay,
  visibleLogicalRangeForTimeframe,
  type ChartFillMarker,
  type ChartPriceLine,
  type PriceSeriesBundle,
} from "./chartData";
import type { SectorId, Timeframe } from "./types";

const MOVES: Record<string, number> = {
  ArrowLeft: -1,
  ArrowRight: 1,
  PageUp: -14,
  PageDown: 14,
};

type Props = {
  marketId: SectorId;
  bundle: PriceSeriesBundle;
  tf: Timeframe;
  resetNonce: number;
  priceLines: readonly ChartPriceLine[];
  fillMarkers: readonly ChartFillMarker[];
  onHoverDay: (day: string | null) => void;
  /** Title of the price series: "Pool" in the simulation, "Mark" on-chain. Read once, when the chart is made. */
  markTitle?: string;
};

type ChartTokens = {
  ground: string;
  surface: string;
  surfaceAlt: string;
  ink: string;
  muted: string;
  rule: string;
  ruleStrong: string;
  accent: string;
  long: string;
  short: string;
  fail: string;
  mono: string;
};

// The chart takes rgba strings; the accent token is a #rrggbb hex.
const withAlpha = (hex: string, a: number) => {
  const n = parseInt(hex.replace("#", ""), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`;
};

function readTokens(): ChartTokens {
  if (typeof window === "undefined") {
    return {
      ground: "#111112",
      surface: "#18181a",
      surfaceAlt: "#212124",
      ink: "#f1f1ef",
      muted: "#adaeb3",
      rule: "#2a2a2e",
      ruleStrong: "#494950",
      accent: "#c9a45a",
      long: "#34d399",
      short: "#fb7185",
      fail: "#f87171",
      mono: '"Geist Mono", "SF Mono", ui-monospace, monospace',
    };
  }
  const s = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => s.getPropertyValue(name).trim() || fallback;
  return {
    ground: pick("--ground", "#111112"),
    surface: pick("--surface", "#18181a"),
    surfaceAlt: pick("--surface-alt", "#212124"),
    ink: pick("--ink", "#f1f1ef"),
    muted: pick("--muted", "#adaeb3"),
    rule: pick("--rule", "#2a2a2e"),
    ruleStrong: pick("--rule-strong", "#494950"),
    accent: pick("--accent", "#c9a45a"),
    long: pick("--long", "#34d399"),
    short: pick("--short", "#fb7185"),
    fail: pick("--fail", "#f87171"),
    mono: pick("--mono", '"Geist Mono", "SF Mono", ui-monospace, monospace'),
  };
}

export function TradingViewPriceChart({
  marketId,
  bundle,
  tf,
  resetNonce,
  priceLines,
  fillMarkers,
  onHoverDay,
  markTitle = "Pool",
}: Props) {
  const markTitleRef = useRef(markTitle);
  const hostRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const indexSeriesRef = useRef<ISeriesApi<"Line"> | null>(null);
  const poolSeriesRef = useRef<ISeriesApi<"Area"> | null>(null);
  const markersPluginRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const priceLineHandlesRef = useRef<IPriceLine[]>([]);
  const tokensRef = useRef<ChartTokens | null>(null);

  const onHoverDayRef = useRef(onHoverDay);
  onHoverDayRef.current = onHoverDay;

  const bundleRef = useRef(bundle);
  bundleRef.current = bundle;

  const prevMarketRef = useRef<SectorId | null>(null);
  const prevPoolCountRef = useRef<number>(0);
  const kbIdxRef = useRef<number | null>(null);

  // Mount / unmount the Lightweight Charts canvas once per component lifecycle.
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const tokens = readTokens();
    tokensRef.current = tokens;

    const chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: tokens.ground },
        textColor: tokens.muted,
        fontFamily: tokens.mono,
        fontSize: 11,
        attributionLogo: true,
      },
      grid: {
        vertLines: { color: "rgba(42, 42, 46, 0.55)" },
        horzLines: { color: "rgba(42, 42, 46, 0.7)" },
      },
      rightPriceScale: {
        borderColor: tokens.rule,
        scaleMargins: { top: 0.14, bottom: 0.12 },
      },
      timeScale: {
        borderColor: tokens.rule,
        rightOffset: 10,
        fixLeftEdge: true,
        timeVisible: false,
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: "rgba(241, 241, 239, 0.35)",
          width: 1,
          style: LineStyle.Solid,
          labelBackgroundColor: tokens.surfaceAlt,
        },
        horzLine: {
          color: "rgba(241, 241, 239, 0.25)",
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: tokens.surfaceAlt,
        },
      },
      localization: {
        priceFormatter: (price: number) => `${price.toFixed(2)} pp`,
      },
      handleScroll: {
        mouseWheel: true,
        pressedMouseMove: true,
        horzTouchDrag: true,
        vertTouchDrag: false,
      },
      handleScale: {
        axisPressedMouseMove: true,
        mouseWheel: true,
        pinch: true,
      },
    });

    const indexSeries = chart.addSeries(LineSeries, {
      color: "rgba(241, 241, 239, 0.82)",
      lineWidth: 2,
      priceLineVisible: false,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 4,
      crosshairMarkerBorderColor: tokens.surface,
      crosshairMarkerBackgroundColor: tokens.ink,
      title: "Index",
    });

    const poolSeries = chart.addSeries(AreaSeries, {
      lineColor: tokens.accent,
      topColor: withAlpha(tokens.accent, 0.2),
      bottomColor: withAlpha(tokens.accent, 0),
      lineWidth: 2,
      priceLineVisible: true,
      priceLineColor: tokens.accent,
      priceLineStyle: LineStyle.Dotted,
      lastValueVisible: true,
      crosshairMarkerVisible: true,
      crosshairMarkerRadius: 5,
      crosshairMarkerBorderColor: tokens.surface,
      crosshairMarkerBackgroundColor: tokens.accent,
      title: markTitleRef.current,
    });

    const markersPlugin = createSeriesMarkers(poolSeries, []);

    chart.subscribeCrosshairMove(param => {
      if (!param.time || !param.point || param.point.x < 0 || param.point.y < 0) {
        if (kbIdxRef.current === null) {
          onHoverDayRef.current(null);
        }
        return;
      }
      const day = formatCrosshairDay(param.time);
      onHoverDayRef.current(day);
    });

    chartRef.current = chart;
    indexSeriesRef.current = indexSeries;
    poolSeriesRef.current = poolSeries;
    markersPluginRef.current = markersPlugin;
    prevMarketRef.current = null;
    prevPoolCountRef.current = 0;

    return () => {
      priceLineHandlesRef.current = [];
      markersPluginRef.current = null;
      indexSeriesRef.current = null;
      poolSeriesRef.current = null;
      chartRef.current = null;
      prevMarketRef.current = null;
      prevPoolCountRef.current = 0;
      kbIdxRef.current = null;
      chart.remove();
    };
  }, []);

  // Sync series data; preserve user pan/zoom when only the live spot pool updates on the same market.
  useEffect(() => {
    const indexSeries = indexSeriesRef.current;
    const poolSeries = poolSeriesRef.current;
    if (!indexSeries || !poolSeries) return;

    const marketChanged = prevMarketRef.current !== marketId;
    const poolCountChanged = prevPoolCountRef.current !== bundle.poolData.length;

    if (marketChanged || poolCountChanged) {
      indexSeries.setData(bundle.indexData);
      poolSeries.setData(bundle.poolData);
      prevMarketRef.current = marketId;
      prevPoolCountRef.current = bundle.poolData.length;
      kbIdxRef.current = null;
      onHoverDayRef.current(null);
    } else if (bundle.poolData.length > 0) {
      const latest = bundle.poolData[bundle.poolData.length - 1];
      poolSeries.update(latest);
    }
  }, [marketId, bundle]);

  // Apply timeframe visible-range preset on market switch, timeframe change, or explicit Reset.
  const dayCount = bundle.days.length;
  const lastDay = bundle.lastDay;
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || dayCount === 0) return;

    chart.priceScale("right").applyOptions({ autoScale: true });
    const rightPad = tf === "14D" ? 3 : tf === "30D" ? 5 : tf === "90D" ? 12 : 18;
    const range = visibleLogicalRangeForTimeframe(dayCount, tf, rightPad);
    try {
      if (range) {
        chart.timeScale().setVisibleLogicalRange(range);
      } else {
        chart.timeScale().fitContent();
      }
    } catch {
      chart.timeScale().fitContent();
    }
  }, [marketId, tf, resetNonce, dayCount, lastDay]);

  // Sync horizontal reference lines (±10% band, Entry, Liquidation).
  useEffect(() => {
    const indexSeries = indexSeriesRef.current;
    const tokens = tokensRef.current;
    if (!indexSeries || !tokens) return;

    for (const handle of priceLineHandlesRef.current) {
      indexSeries.removePriceLine(handle);
    }
    priceLineHandlesRef.current = [];

    for (const line of priceLines) {
      const style =
        line.kind === "band"
          ? { color: tokens.ruleStrong, lineWidth: 1 as const, lineStyle: LineStyle.Dashed }
          : line.kind === "entry-long"
            ? { color: tokens.long, lineWidth: 2 as const, lineStyle: LineStyle.Solid }
            : line.kind === "entry-short"
              ? { color: tokens.short, lineWidth: 2 as const, lineStyle: LineStyle.Solid }
              : { color: tokens.fail, lineWidth: 1 as const, lineStyle: LineStyle.Dotted };

      const handle = indexSeries.createPriceLine({
        price: line.price,
        color: style.color,
        lineWidth: style.lineWidth,
        lineStyle: style.lineStyle,
        axisLabelVisible: true,
        title: line.title,
      });
      priceLineHandlesRef.current.push(handle);
    }
  }, [priceLines]);

  // Sync user fill markers on the virtual pool series.
  useEffect(() => {
    const plugin = markersPluginRef.current;
    const tokens = tokensRef.current;
    if (!plugin || !tokens) return;

    const markers: SeriesMarker<Time>[] = fillMarkers.map(m => ({
      id: m.id,
      time: m.time,
      position: m.side === "long" ? "belowBar" : "aboveBar",
      shape: m.side === "long" ? "arrowUp" : "arrowDown",
      color: m.side === "long" ? tokens.long : tokens.short,
      text: m.text,
    }));
    plugin.setMarkers(markers);
  }, [fillMarkers]);

  const clearKeyboardCrosshair = () => {
    kbIdxRef.current = null;
    chartRef.current?.clearCrosshairPosition();
    onHoverDay(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const points = bundleRef.current.points;
    if (points.length === 0) return;

    if (e.key === "Escape") {
      e.preventDefault();
      clearKeyboardCrosshair();
      return;
    }

    let nextIdx: number | null = null;
    if (e.key === "Home") {
      nextIdx = 0;
    } else if (e.key === "End") {
      nextIdx = points.length - 1;
    } else {
      const delta = MOVES[e.key];
      if (!delta) return;
      const base = kbIdxRef.current ?? points.length - 1;
      nextIdx = Math.max(0, Math.min(points.length - 1, base + delta));
    }

    e.preventDefault();
    kbIdxRef.current = nextIdx;
    const pt = points[nextIdx];
    onHoverDay(pt.day);

    const chart = chartRef.current;
    const poolSeries = poolSeriesRef.current;
    const indexSeries = indexSeriesRef.current;
    if (!chart || !poolSeries || !indexSeries) return;

    if (pt.poolVal != null) {
      chart.setCrosshairPosition(pt.poolVal, pt.day as Time, poolSeries);
    } else if (pt.indexVal != null) {
      chart.setCrosshairPosition(pt.indexVal, pt.day as Time, indexSeries);
    }
  };

  return (
    <div
      ref={hostRef}
      className="tr-tv-host"
      role="img"
      tabIndex={0}
      aria-label={`${marketId} interactive price chart showing daily index and virtual pool price over ${bundle.days.length} days. Scroll or drag to pan and zoom, or use left and right arrow keys to inspect days.`}
      onPointerMove={() => {
        kbIdxRef.current = null;
      }}
      onKeyDown={handleKeyDown}
      onBlur={clearKeyboardCrosshair}
    />
  );
}
