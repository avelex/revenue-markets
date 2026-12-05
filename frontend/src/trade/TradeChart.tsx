import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useWidth } from "../components/LineChart";
import type { Print } from "../lib/data";
import { shortDate } from "../lib/format";
import { poolPriceOf, simulateSwap } from "./engine";
import type { ChartTab, MarketState, OrderQuote, Side, Timeframe } from "./types";

const TIMEFRAMES: readonly Timeframe[] = ["14D", "30D", "90D", "1Y"];
const TABS: readonly { id: ChartTab; label: string }[] = [
  { id: "price", label: "Price" },
  { id: "curve", label: "Pool Curve" },
  { id: "funding", label: "Funding" },
];
const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: -14, PageDown: 14 };

type Props = {
  print: Print;
  market: MarketState;
  previewSide: Side;
  previewSize: number;
  previewQuote: OrderQuote | null;
};

function makePath(points: { x: number; y: number | null }[]) {
  let d = "";
  let pen = false;
  for (const pt of points) {
    if (pt.y != null) {
      d += `${pen ? "L" : "M"}${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`;
      pen = true;
    } else {
      pen = false;
    }
  }
  return d;
}

function niceTicks(lo: number, hi: number, count = 5) {
  const span = hi - lo || 1;
  const raw = span / count;
  const pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map(m => m * pow).find(s => s >= raw) ?? raw;
  const start = Math.floor(lo / step) * step;
  const end = Math.ceil(hi / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= end + step / 1e6; v += step) ticks.push(Number(v.toFixed(6)));
  return { lo: start, hi: end, step, ticks };
}

export function TradeChart({ print, market, previewSide, previewSize, previewQuote }: Props) {
  const [tab, setTab] = useState<ChartTab>("price");
  const [tf, setTf] = useState<Timeframe>("90D");
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [hoverFund, setHoverFund] = useState<number | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const W = useWidth(boxRef);
  // The panel's height comes from the row it sits in (CSS `contain: size`); draw the chart at that height.
  const [boxH, setBoxH] = useState(0);
  useLayoutEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const watch = new ResizeObserver(([e]) => setBoxH(Math.floor(e.contentRect.height)));
    watch.observe(box);
    return () => watch.disconnect();
  }, []);

  const allDays = useMemo(() => Object.keys(print.history).sort(), [print.history]);
  const poolMap = useMemo(() => new Map(market.poolHistory.map(p => [p.day, p.pool])), [market.poolHistory]);
  const spotPool = poolPriceOf(market);

  const sliceDays = useMemo(() => {
    const count = tf === "14D" ? 14 : tf === "30D" ? 30 : tf === "90D" ? 90 : allDays.length;
    return allDays.slice(-count);
  }, [allDays, tf]);

  const series = useMemo(() => {
    return sliceDays.map((day, idx) => {
      const raw = print.history[day]?.[market.config.id];
      const indexVal = raw != null ? raw / 1e4 : null;
      const poolVal = idx === sliceDays.length - 1 ? spotPool : (poolMap.get(day) ?? null);
      return { day, indexVal, poolVal };
    });
  }, [sliceDays, print.history, market.config.id, poolMap, spotPool]);

  const H = Math.max(200, boxH);
  const bandHi = market.dailyIndex * (1 + market.config.priceBand);
  const bandLo = market.dailyIndex * (1 - market.config.priceBand);

  const onTabKey = (e: React.KeyboardEvent, idx: number) => {
    let next = idx;
    if (e.key === "ArrowRight") next = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;
    e.preventDefault();
    setTab(TABS[next].id);
    const el = (e.currentTarget.parentElement?.children[next] as HTMLElement | undefined);
    el?.focus();
  };

  // Price chart geometry
  const priceGeo = useMemo(() => {
    if (!W || !series.length) return null;
    const L = 16, R = 64, T = 20, B = 28;
    const vals: number[] = [bandLo, bandHi];
    for (const s of series) {
      if (s.indexVal != null) vals.push(s.indexVal);
      if (s.poolVal != null) vals.push(s.poolVal);
    }
    const minV = Math.min(...vals);
    const maxV = Math.max(...vals);
    const pad = (maxV - minV) * 0.08 || 0.2;
    const { lo, hi, ticks } = niceTicks(Math.max(0, minV - pad), maxV + pad, 5);
    const x = (i: number) => L + (i * (W - L - R)) / Math.max(1, series.length - 1);
    const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
    const labelCount = Math.max(3, Math.min(7, Math.floor((W - L - R) / 86)));
    const xTicks: number[] = [];
    for (let k = 0; k < labelCount; k++) {
      xTicks.push(Math.round((k * (series.length - 1)) / Math.max(1, labelCount - 1)));
    }
    return { L, R, T, B, lo, hi, ticks, x, y, xTicks: Array.from(new Set(xTicks)) };
  }, [W, H, series, bandLo, bandHi]);

  // Pool curve geometry
  const curveGeo = useMemo(() => {
    if (!W) return null;
    const L = 16, R = 64, T = 24, B = 32;
    const maxStep = market.config.ladderSteps[market.config.ladderSteps.length - 1] * 1.35;
    const maxQ = Math.max(maxStep, previewSize > 0 ? previewSize * 1.15 : 0);
    const samples = 60;
    const buyPts: { q: number; p: number }[] = [];
    const sellPts: { q: number; p: number }[] = [];
    for (let i = 0; i <= samples; i++) {
      const q = (i / samples) * maxQ;
      if (q === 0) {
        buyPts.push({ q: 0, p: spotPool });
        sellPts.push({ q: 0, p: spotPool });
        continue;
      }
      const b = simulateSwap(market.baseReserve, market.quoteReserve, "long", q);
      if (b) buyPts.push({ q, p: b.postPrice });
      const s = simulateSwap(market.baseReserve, market.quoteReserve, "short", q);
      if (s) sellPts.push({ q: -q, p: s.postPrice });
    }
    const allP = [bandLo, bandHi, market.dailyIndex, spotPool, ...buyPts.map(d => d.p), ...sellPts.map(d => d.p)];
    const minP = Math.min(...allP);
    const maxP = Math.max(...allP);
    const pad = (maxP - minP) * 0.1 || 0.2;
    const { lo, hi, ticks } = niceTicks(Math.max(0, minP - pad), maxP + pad, 5);
    const x = (q: number) => L + ((q + maxQ) / (2 * maxQ || 1)) * (W - L - R);
    const y = (p: number) => T + (H - T - B) * (1 - (p - lo) / (hi - lo || 1));
    return { L, R, T, B, lo, hi, ticks, maxQ, x, y, buyPts, sellPts };
  }, [W, H, market, spotPool, bandLo, bandHi, previewSize]);

  // Funding bar chart geometry
  const fundGeo = useMemo(() => {
    if (!W || !market.fundingHistory.length) return null;
    const L = 16, R = 64, T = 20, B = 28;
    const cap = market.config.fundingCap;
    const maxAbs = Math.max(cap, ...market.fundingHistory.map(f => Math.abs(f.rate))) * 1.15;
    const lo = -maxAbs;
    const hi = maxAbs;
    const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
    const slotW = (W - L - R) / market.fundingHistory.length;
    const barW = Math.max(6, Math.min(28, slotW * 0.62));
    const x = (i: number) => L + i * slotW + slotW / 2;
    return { L, R, T, B, lo, hi, y, x, barW, slotW, cap };
  }, [W, H, market.fundingHistory, market.config.fundingCap]);

  const activePoint = series[hoverIdx ?? series.length - 1];
  const activeFundPoint = market.fundingHistory[hoverFund ?? market.fundingHistory.length - 1];

  const onPricePointer = (clientX: number, rect: DOMRect) => {
    if (!priceGeo) return;
    const frac = (clientX - rect.left - priceGeo.L) / Math.max(1, W - priceGeo.L - priceGeo.R);
    const i = Math.round(frac * (series.length - 1));
    setHoverIdx(Math.max(0, Math.min(series.length - 1, i)));
  };

  return (
    <section className="tr-panel tr-chart-panel" aria-label="Market chart">
      <div className="tr-panel-bar">
        <div className="tr-tabs" role="tablist" aria-label="Chart views">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tr-chart-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`tr-chart-panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              className={`tr-tab${tab === t.id ? " active" : ""}`}
              onClick={() => setTab(t.id)}
              onKeyDown={e => onTabKey(e, i)}
            >
              {t.label}
            </button>
          ))}
        </div>

        {tab === "price" && (
          <div className="tr-tf-group" role="group" aria-label="Chart timeframe">
            {TIMEFRAMES.map(item => (
              <button
                key={item}
                type="button"
                className={`tr-tf-btn mono${tf === item ? " active" : ""}`}
                aria-pressed={tf === item}
                onClick={() => { setTf(item); setHoverIdx(null); }}
              >
                {item}
              </button>
            ))}
          </div>
        )}

        {tab === "curve" && (
          <span className="tr-chart-meta mono muted">
            {`Constant-product virtual pool · ±10% band (${bandLo.toFixed(2)}–${bandHi.toFixed(2)} pp)`}
          </span>
        )}

        {tab === "funding" && (
          <span className="tr-chart-meta mono muted">
            Daily settlement · capped at ±2.00%
          </span>
        )}
      </div>

      {/* Readout strip */}
      <div className="tr-chart-readout mono" role="status" aria-live="polite">
        {tab === "price" && activePoint && (
          <>
            <span className="tr-ro-item">
              <span className="muted">{activePoint.day}</span>
            </span>
            <span className="tr-ro-item">
              <span className="tr-swatch tr-swatch-index" aria-hidden="true" />
              <span className="muted">Daily index</span>
              <strong>{activePoint.indexVal != null ? `${activePoint.indexVal.toFixed(2)} pp` : "No value"}</strong>
            </span>
            <span className="tr-ro-item">
              <span className="tr-swatch tr-swatch-pool" aria-hidden="true" />
              <span className="muted">Pool</span>
              <strong className="tr-accent-text">{activePoint.poolVal != null ? `${activePoint.poolVal.toFixed(2)} pp` : "—"}</strong>
            </span>
            {activePoint.indexVal != null && activePoint.poolVal != null && (
              <span className={`tr-ro-item ${activePoint.poolVal >= activePoint.indexVal ? "is-long" : "is-short"}`}>
                {`Basis ${activePoint.poolVal >= activePoint.indexVal ? "+" : "−"}${Math.abs(activePoint.poolVal - activePoint.indexVal).toFixed(2)} pp`}
              </span>
            )}
          </>
        )}

        {tab === "curve" && (
          <>
            <span className="tr-ro-item">
              <span className="muted">Spot pool</span>
              <strong className="tr-accent-text">{`${spotPool.toFixed(2)} pp`}</strong>
            </span>
            <span className="tr-ro-item">
              <span className="muted">Daily index</span>
              <strong>{`${market.dailyIndex.toFixed(2)} pp`}</strong>
            </span>
            {previewQuote && previewSize > 0 ? (
              <span className={`tr-ro-item ${previewQuote.valid ? (previewSide === "long" ? "is-long" : "is-short") : "fail"}`}>
                {`Order ${previewSide === "long" ? "Long" : "Short"} ${previewSize.toFixed(2)} → Post ${previewQuote.postPoolPrice.toFixed(2)} pp`}
              </span>
            ) : (
              <span className="tr-ro-item muted">Enter a size in the order ticket to preview pool impact</span>
            )}
          </>
        )}

        {tab === "funding" && activeFundPoint && (
          <>
            <span className="tr-ro-item muted">{activeFundPoint.day}</span>
            <span className="tr-ro-item">
              <span className="muted">Rate</span>
              <strong className={activeFundPoint.rate >= 0 ? "is-long" : "is-short"}>
                {`${activeFundPoint.rate >= 0 ? "+" : "−"}${Math.abs(activeFundPoint.rate * 100).toFixed(2)}%`}
              </strong>
            </span>
            <span className="tr-ro-item muted">
              {activeFundPoint.rate >= 0 ? "Longs pay shorts" : "Shorts pay longs"}
            </span>
            <span className="tr-ro-item muted">
              {`TWAP ${activeFundPoint.twapPool.toFixed(2)} vs Index ${activeFundPoint.dailyIndex.toFixed(2)} pp`}
            </span>
          </>
        )}
      </div>

      <div
        className="tr-chart-canvas plot"
        ref={boxRef}
        role="tabpanel"
        id={`tr-chart-panel-${tab}`}
        aria-labelledby={`tr-chart-tab-${tab}`}
      >
        {tab === "price" && !priceGeo && W > 0 && (
          <div className="tr-empty">
            <p>No daily index history is available for this market.</p>
          </div>
        )}

        {tab === "price" && priceGeo && (
          <svg
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            tabIndex={0}
            aria-label={`${market.config.id} daily index and virtual pool price over ${sliceDays.length} days. Use left and right arrow keys to inspect days.`}
            onPointerMove={e => onPricePointer(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerDown={e => onPricePointer(e.clientX, e.currentTarget.getBoundingClientRect())}
            onPointerLeave={() => setHoverIdx(null)}
            onBlur={() => setHoverIdx(null)}
            onKeyDown={e => {
              const delta = MOVES[e.key];
              if (!delta) return;
              e.preventDefault();
              const base = hoverIdx ?? series.length - 1;
              setHoverIdx(Math.max(0, Math.min(series.length - 1, base + delta)));
            }}
          >
            {/* ±10% Price Band around current daily index */}
            <rect
              x={priceGeo.L}
              y={priceGeo.y(bandHi)}
              width={Math.max(0, W - priceGeo.L - priceGeo.R)}
              height={Math.max(0, priceGeo.y(bandLo) - priceGeo.y(bandHi))}
              fill="var(--accent)"
              fillOpacity={0.04}
            />
            <line
              x1={priceGeo.L}
              x2={W - priceGeo.R}
              y1={priceGeo.y(bandHi)}
              y2={priceGeo.y(bandHi)}
              stroke="var(--rule-strong)"
              strokeDasharray="3 4"
            />
            <line
              x1={priceGeo.L}
              x2={W - priceGeo.R}
              y1={priceGeo.y(bandLo)}
              y2={priceGeo.y(bandLo)}
              stroke="var(--rule-strong)"
              strokeDasharray="3 4"
            />

            {/* Y grid & right-side ticks */}
            {priceGeo.ticks.map(v => (
              <g key={v}>
                <line x1={priceGeo.L} x2={W - priceGeo.R} y1={priceGeo.y(v)} y2={priceGeo.y(v)} stroke="var(--rule)" />
                <text x={W - priceGeo.R + 8} y={priceGeo.y(v) + 4} textAnchor="start">
                  {v.toFixed(v < 2 ? 2 : 1)}
                </text>
              </g>
            ))}

            {/* X axis labels */}
            {priceGeo.xTicks.map((i, k) => (
              <text
                key={i}
                x={priceGeo.x(i)}
                y={H - 8}
                textAnchor={k === 0 ? "start" : k === priceGeo.xTicks.length - 1 ? "end" : "middle"}
              >
                {shortDate(series[i].day)}
              </text>
            ))}

            {/* Daily index series */}
            <path
              d={makePath(series.map((s, i) => ({ x: priceGeo.x(i), y: s.indexVal != null ? priceGeo.y(s.indexVal) : null })))}
              fill="none"
              stroke="var(--ink)"
              strokeOpacity={0.78}
              strokeWidth={1.75}
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* Pool price series */}
            <path
              d={makePath(series.map((s, i) => ({ x: priceGeo.x(i), y: s.poolVal != null ? priceGeo.y(s.poolVal) : null })))}
              fill="none"
              stroke="var(--accent)"
              strokeWidth={2.4}
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* Current pool price horizontal guide & tag */}
            <line
              x1={priceGeo.L}
              x2={W - priceGeo.R}
              y1={priceGeo.y(spotPool)}
              y2={priceGeo.y(spotPool)}
              stroke="var(--accent)"
              strokeOpacity={0.45}
              strokeDasharray="2 3"
            />
            <rect x={W - priceGeo.R + 2} y={priceGeo.y(spotPool) - 10} width={58} height={20} rx={2} fill="var(--accent)" />
            <text x={W - priceGeo.R + 31} y={priceGeo.y(spotPool) + 4} textAnchor="middle" style={{ fill: "var(--accent-ink)", fontWeight: 600 }}>
              {spotPool.toFixed(2)}
            </text>

            {/* Crosshair when inspecting */}
            {hoverIdx !== null && activePoint && (
              <g>
                <line
                  x1={priceGeo.x(hoverIdx)}
                  x2={priceGeo.x(hoverIdx)}
                  y1={priceGeo.T}
                  y2={H - priceGeo.B}
                  stroke="var(--ink)"
                  strokeOpacity={0.45}
                />
                {activePoint.indexVal != null && (
                  <circle cx={priceGeo.x(hoverIdx)} cy={priceGeo.y(activePoint.indexVal)} r={4} fill="var(--ink)" stroke="var(--surface)" strokeWidth={1.5} />
                )}
                {activePoint.poolVal != null && (
                  <circle cx={priceGeo.x(hoverIdx)} cy={priceGeo.y(activePoint.poolVal)} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />
                )}
              </g>
            )}
          </svg>
        )}

        {tab === "curve" && curveGeo && (
          <svg
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            aria-label={`${market.config.id} constant-product virtual pool curve around spot price ${spotPool.toFixed(2)} pp with ±10% price band`}
          >
            {/* Safe ±10% band zone */}
            <rect
              x={curveGeo.L}
              y={curveGeo.y(bandHi)}
              width={Math.max(0, W - curveGeo.L - curveGeo.R)}
              height={Math.max(0, curveGeo.y(bandLo) - curveGeo.y(bandHi))}
              fill="var(--accent)"
              fillOpacity={0.05}
            />
            {curveGeo.ticks.map(v => (
              <g key={v}>
                <line x1={curveGeo.L} x2={W - curveGeo.R} y1={curveGeo.y(v)} y2={curveGeo.y(v)} stroke="var(--rule)" />
                <text x={W - curveGeo.R + 8} y={curveGeo.y(v) + 4} textAnchor="start">
                  {v.toFixed(v < 2 ? 2 : 1)}
                </text>
              </g>
            ))}

            {/* Band limits and daily index reference */}
            <line x1={curveGeo.L} x2={W - curveGeo.R} y1={curveGeo.y(bandHi)} y2={curveGeo.y(bandHi)} stroke="var(--rule-strong)" strokeDasharray="3 4" />
            <text x={curveGeo.L + 6} y={curveGeo.y(bandHi) - 5} textAnchor="start">+10% band</text>
            <line x1={curveGeo.L} x2={W - curveGeo.R} y1={curveGeo.y(bandLo)} y2={curveGeo.y(bandLo)} stroke="var(--rule-strong)" strokeDasharray="3 4" />
            <text x={W - curveGeo.R - 6} y={curveGeo.y(bandLo) + 14} textAnchor="end">−10% band</text>
            <line x1={curveGeo.L} x2={W - curveGeo.R} y1={curveGeo.y(market.dailyIndex)} y2={curveGeo.y(market.dailyIndex)} stroke="var(--ink)" strokeOpacity={0.55} strokeDasharray="4 4" />

            {/* Zero-size vertical center line */}
            <line x1={curveGeo.x(0)} x2={curveGeo.x(0)} y1={curveGeo.T} y2={H - curveGeo.B} stroke="var(--rule-strong)" />

            {/* Sell curve (left) */}
            <path
              d={makePath(curveGeo.sellPts.map(pt => ({ x: curveGeo.x(pt.q), y: curveGeo.y(pt.p) })))}
              fill="none"
              stroke="var(--short)"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />
            {/* Buy curve (right) */}
            <path
              d={makePath(curveGeo.buyPts.map(pt => ({ x: curveGeo.x(pt.q), y: curveGeo.y(pt.p) })))}
              fill="none"
              stroke="var(--long)"
              strokeWidth={2.4}
              strokeLinejoin="round"
            />

            {/* Current spot point */}
            <circle cx={curveGeo.x(0)} cy={curveGeo.y(spotPool)} r={5} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} />

            {/* Active preview point */}
            {previewQuote && previewSize > 0 && (
              <g>
                {(() => {
                  const signedQ = previewSide === "long" ? previewSize : -previewSize;
                  const px = curveGeo.x(Math.max(-curveGeo.maxQ, Math.min(curveGeo.maxQ, signedQ)));
                  const py = curveGeo.y(Math.max(curveGeo.lo, Math.min(curveGeo.hi, previewQuote.postPoolPrice)));
                  return (
                    <>
                      <line x1={px} x2={px} y1={curveGeo.T} y2={H - curveGeo.B} stroke="var(--ink)" strokeOpacity={0.4} strokeDasharray="2 3" />
                      <circle cx={px} cy={py} r={5.5} fill={previewQuote.valid ? (previewSide === "long" ? "var(--long)" : "var(--short)") : "var(--fail)"} stroke="var(--ground)" strokeWidth={2} />
                    </>
                  );
                })()}
              </g>
            )}

            {/* X labels */}
            <text x={curveGeo.L + 4} y={H - 8} textAnchor="start">{`Sell ${curveGeo.maxQ.toFixed(1)}`}</text>
            <text x={curveGeo.x(0)} y={H - 8} textAnchor="middle">Spot (0)</text>
            <text x={W - curveGeo.R - 4} y={H - 8} textAnchor="end">{`Buy ${curveGeo.maxQ.toFixed(1)}`}</text>
          </svg>
        )}

        {tab === "funding" && !fundGeo && W > 0 && (
          <div className="tr-empty">
            <p>No daily funding settlements are published for this market yet.</p>
          </div>
        )}

        {tab === "funding" && fundGeo && (
          <svg
            width={W}
            height={H}
            viewBox={`0 0 ${W} ${H}`}
            role="img"
            tabIndex={0}
            aria-label={`${market.config.id} daily funding rates over the last ${market.fundingHistory.length} daily indexes. Use arrow keys to inspect days.`}
            onPointerLeave={() => setHoverFund(null)}
            onBlur={() => setHoverFund(null)}
            onKeyDown={e => {
              const delta = e.key === "ArrowLeft" ? -1 : e.key === "ArrowRight" ? 1 : 0;
              if (!delta) return;
              e.preventDefault();
              const base = hoverFund ?? market.fundingHistory.length - 1;
              setHoverFund(Math.max(0, Math.min(market.fundingHistory.length - 1, base + delta)));
            }}
          >
            {[-fundGeo.cap, 0, fundGeo.cap].map(v => (
              <g key={v}>
                <line
                  x1={fundGeo.L}
                  x2={W - fundGeo.R}
                  y1={fundGeo.y(v)}
                  y2={fundGeo.y(v)}
                  stroke={v === 0 ? "var(--rule-strong)" : "var(--rule)"}
                  strokeDasharray={v === 0 ? undefined : "3 4"}
                />
                <text x={W - fundGeo.R + 8} y={fundGeo.y(v) + 4} textAnchor="start">
                  {`${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v * 100).toFixed(1)}%`}
                </text>
              </g>
            ))}

            {market.fundingHistory.map((pt, i) => {
              const cx = fundGeo.x(i);
              const y0 = fundGeo.y(0);
              const yv = fundGeo.y(pt.rate);
              const top = Math.min(y0, yv);
              const barH = Math.max(2, Math.abs(yv - y0));
              const active = hoverFund === i;
              return (
                <g
                  key={pt.day}
                  onPointerEnter={() => setHoverFund(i)}
                  onPointerDown={() => setHoverFund(i)}
                  style={{ cursor: "pointer" }}
                >
                  <rect
                    x={cx - fundGeo.slotW / 2}
                    y={fundGeo.T}
                    width={fundGeo.slotW}
                    height={H - fundGeo.T - fundGeo.B}
                    fill="transparent"
                  />
                  <rect
                    x={cx - fundGeo.barW / 2}
                    y={top}
                    width={fundGeo.barW}
                    height={barH}
                    rx={1}
                    fill={pt.rate >= 0 ? "var(--long)" : "var(--short)"}
                    fillOpacity={active ? 1 : 0.78}
                  />
                  {(i === 0 || i === market.fundingHistory.length - 1 || i % Math.max(1, Math.ceil(market.fundingHistory.length / 5)) === 0) && (
                    <text
                      x={cx}
                      y={H - 8}
                      textAnchor={i === 0 ? "start" : i === market.fundingHistory.length - 1 ? "end" : "middle"}
                    >
                      {shortDate(pt.day)}
                    </text>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </section>
  );
}
