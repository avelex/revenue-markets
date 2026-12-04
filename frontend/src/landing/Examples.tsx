import { Fragment, useMemo, useRef, useState, type ReactNode } from "react";
import { Fail } from "../components/Fail";
import { dayAt, LineChart, lineChart, useWidth, type Chart, type Series } from "../components/LineChart";
import { SectorIcon } from "../components/SectorIcon";
import type { Examples as ExamplesData, Loaded } from "../lib/data";
import { compact, pct, shortDate, size, usd } from "../lib/format";

type Peak = { i: number; day: string; value: number };

const ends = (series: Record<string, number>) => { const days = Object.keys(series).sort(); return [series[days[0]], series[days.at(-1)!]]; };
const daysOf = (ex: { from: string; to: string; revenue: Record<string, Record<string, number>> }) =>
  Object.keys(Object.values(ex.revenue)[0]).sort().filter(d => d >= ex.from && d <= ex.to);
const peakOf = (days: string[], vals: (number | null)[]): Peak | null => {
  let idx = -1, best = -Infinity;
  vals.forEach((v, i) => { if (v != null && v > best) { best = v; idx = i; } });
  return idx >= 0 ? { i: idx, day: days[idx], value: best } : null;
};
const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: -14, PageDown: 14 };

function PeakAnnotation({ c, peak, text, color }: { c: Chart; peak: Peak | null; text: string; color: string }) {
  if (!peak) return null;
  const px = c.x(peak.i), py = c.y(peak.value);
  const alignRight = px > c.W * 0.62;
  return (
    <>
      <line x1={px} x2={px} y1={py} y2={c.H - c.B} stroke={color} strokeDasharray="2 3" strokeOpacity={0.45} />
      <circle cx={px} cy={py} r={4} fill={color} stroke="var(--surface)" strokeWidth={1.5} />
      <text x={px + (alignRight ? -8 : 8)} y={Math.max(c.T + 10, py - 10)} textAnchor={alignRight ? "end" : "start"}
        className="strong" fill={color} stroke="var(--surface)" strokeWidth={4} paintOrder="stroke">{text}</text>
    </>
  );
}

type Stacked = { c: Chart; series: Series[]; title: ReactNode; annotation: ReactNode };

/** Charts stacked over the same days; one crosshair moves across all of them. */
function SyncedCharts({ days, charts, readout }: { days: string[]; charts: Stacked[]; readout: (i: number) => string }) {
  const last = days.length - 1;
  const [hover, setHover] = useState<number | null>(null);
  const at = hover ?? last;
  const show = (i: number) => setHover(Math.max(0, Math.min(last, i)));
  const rest = () => setHover(null);
  return (
    <>
      <p className="case-readout" role="status">{readout(at)}</p>
      {charts.map(({ c, series, title, annotation }, k) => (
        <Fragment key={k}>
          {title}
          <LineChart chart={c} tabIndex={0}
            onPointerMove={e => show(dayAt(c, last, e))} onPointerDown={e => show(dayAt(c, last, e))}
            onPointerLeave={rest} onBlur={rest}
            onKeyDown={e => { const move = MOVES[e.key]; if (move) { e.preventDefault(); show(at + move); } }}>
            {annotation}
            <line x1={hover === null ? undefined : c.x(at)} x2={hover === null ? undefined : c.x(at)} y1={c.T} y2={c.H - c.B}
              stroke="var(--ink)" strokeOpacity={0.45} visibility={hover === null ? "hidden" : "visible"} />
            {series.map((s, j) => {
              const v = s.values[at];
              return <circle key={j} r={4} cx={hover === null || v == null ? undefined : c.x(at)} cy={hover === null || v == null ? undefined : c.y(v)}
                fill={s.color} stroke="var(--surface)" strokeWidth={2} visibility={hover === null || v == null ? "hidden" : "visible"} />;
            })}
          </LineChart>
        </Fragment>
      ))}
    </>
  );
}

function LaunchCharts({ launch, W }: { launch: ExamplesData["launch"]; W: number }) {
  const charts = useMemo(() => {
    const days = daysOf(launch), at = (s: Record<string, number>) => days.map(d => s[d] ?? null);
    const [r0, r1] = ends(launch.revenue.LAUNCH), [s0, s1] = ends(launch.price.SOL);
    const launchVals = at(launch.revenue.LAUNCH);
    const solRaw = at(launch.price.SOL), btcRaw = at(launch.price.BTC);
    const rebased = (arr: (number | null)[]) => arr.map(v => (v == null ? null : 100 * v / arr[0]!));
    const btcReb = rebased(btcRaw), solReb = rebased(solRaw);
    const launchPeak = peakOf(days, launchVals), solPeak = peakOf(days, solRaw);

    const compactH = innerWidth <= 768;
    const h1 = compactH ? 116 : 195, h2 = compactH ? 108 : 165;
    const c1Series: Series[] = [{ values: launchVals, color: "var(--accent)", width: 2.4 }];
    const c1 = lineChart({ W, H: h1, days, tick: compact, series: c1Series, label: `LAUNCH revenue from ${compact(r0)} to ${compact(r1)}` });
    const c2Series: Series[] = [
      { values: btcReb, color: "var(--muted)", width: 1.5, dash: "4 3" },
      { values: solReb, color: "var(--ink)", width: 2.2 },
    ];
    const c2 = lineChart({ W, H: h2, days, zero: false, series: c2Series, label: `BTC and SOL rebased to 100. SOL ${pct(s0, s1)}` });
    return {
      days,
      readout: (i: number) => {
        const lv = launchVals[i], sv = solRaw[i], bv = btcRaw[i];
        return `${days[i]}: LAUNCH ${lv == null ? "--" : compact(lv)}, SOL ${sv == null ? "--" : usd(sv)}, BTC ${bv == null ? "--" : compact(bv)}`;
      },
      charts: [
        { c: c1, series: c1Series, title: <h4><SectorIcon sector="LAUNCH" />LAUNCH 14-day revenue, USD</h4>,
          annotation: <PeakAnnotation c={c1} peak={launchPeak} text={`Peak ${compact(launchPeak!.value)} (${shortDate(launchPeak!.day)})`} color="var(--accent)" /> },
        { c: c2, series: c2Series,
          title: <h4><span className="swatch" style={{ color: "var(--muted)" }}>BTC (dashed)</span> and <span className="swatch" style={{ color: "var(--ink)" }}>SOL</span>{`, rebased to 100 on ${days[0]}`}</h4>,
          annotation: <PeakAnnotation c={c2} peak={peakOf(days, solReb)} text={`SOL peak (${shortDate(solPeak!.day)})`} color="var(--ink)" /> },
      ],
    };
  }, [launch, W]);
  return <SyncedCharts {...charts} />;
}

function TrendCharts({ trend, W }: { trend: ExamplesData["trend"]; W: number }) {
  const charts = useMemo(() => {
    const days = daysOf(trend);
    const pVals = days.map(d => trend.revenue.PREDICT[d] ?? null);
    const qVals = days.map(d => trend.revenue.PERPS[d] ?? null);
    const predictPeak = peakOf(days, pVals), perpsPeak = peakOf(days, qVals);
    const h = innerWidth <= 768 ? 114 : 180;
    const c1Series: Series[] = [{ values: pVals, color: "var(--accent)", width: 2.4 }];
    const c1 = lineChart({ W, H: h, days, tick: compact, series: c1Series, marks: trend.events, label: `PREDICT revenue, ${days[0]} to ${days.at(-1)}` });
    const c2Series: Series[] = [{ values: qVals, color: "var(--accent)", width: 2.4 }];
    const c2 = lineChart({ W, H: h, days, tick: compact, series: c2Series, marks: trend.events.map(e => ({ day: e.day })), label: `PERPS revenue, ${days[0]} to ${days.at(-1)}` });
    return {
      days,
      readout: (i: number) => {
        const pv = pVals[i], qv = qVals[i];
        return `${days[i]}: PREDICT ${pv == null ? "--" : compact(pv)}, PERPS ${qv == null ? "--" : compact(qv)}`;
      },
      charts: [
        { c: c1, series: c1Series, title: <h4><SectorIcon sector="PREDICT" />PREDICT 14-day revenue, USD</h4>,
          annotation: <PeakAnnotation c={c1} peak={predictPeak} text={`Peak ${compact(predictPeak!.value)} (${shortDate(predictPeak!.day)})`} color="var(--accent)" /> },
        { c: c2, series: c2Series, title: <h4><SectorIcon sector="PERPS" />PERPS 14-day revenue, USD</h4>,
          annotation: <PeakAnnotation c={c2} peak={perpsPeak} text={`Peak ${compact(perpsPeak!.value)} (${shortDate(perpsPeak!.day)})`} color="var(--accent)" /> },
      ],
    };
  }, [trend, W]);
  return <SyncedCharts {...charts} />;
}

const Stat = ({ k, v, sig = false }: { k: string; v: string; sig?: boolean }) => (
  <div className="case-stat">
    <span className="case-stat-k">{k}</span>
    <span className={`case-stat-v${sig ? " signal" : ""}`}>{v}</span>
  </div>
);

// Proof of signal: two case rows with peak annotations and synced crosshairs
function Cases({ data }: { data: ExamplesData }) {
  const launch = data.launch, trend = data.trend;
  const launchDays = daysOf(launch), trendDays = daysOf(trend);
  const [r0, r1] = ends(launch.revenue.LAUNCH), [s0, s1] = ends(launch.price.SOL);
  const bear = r1 < r0 && s1 < s0;
  const launchPeak = peakOf(launchDays, launchDays.map(d => launch.revenue.LAUNCH[d] ?? null));
  const solPeak = peakOf(launchDays, launchDays.map(d => launch.price.SOL[d] ?? null));
  const leadDays = (launchPeak && solPeak) ? Math.round((Date.parse(solPeak.day) - Date.parse(launchPeak.day)) / 864e5) : 0;

  const [p0, p1] = ends(trend.revenue.PREDICT), [q0, q1] = ends(trend.revenue.PERPS);
  const perpsPeak = peakOf(trendDays, trendDays.map(d => trend.revenue.PERPS[d] ?? null));
  const trendText = (["PREDICT", "PERPS"] as const).map(s => { const [a, b] = ends(trend.revenue[s]); return `${s} revenue went from ${compact(a)} to ${compact(b)}`; });
  const rose = (["PREDICT", "PERPS"] as const).every(s => { const [a, b] = ends(trend.revenue[s]); return b > a; });

  const launchBox = useRef<HTMLDivElement>(null), trendBox = useRef<HTMLDivElement>(null);
  const launchW = useWidth(launchBox), trendW = useWidth(trendBox);

  return (
    <div className="case-list">
      <article className="case-row">
        <div className="case-copy">
          <h3>{`Launch revenue ${r1 < r0 ? "fell" : "rose"} ${size(r0, r1)} while SOL ${s1 < s0 ? "fell" : "rose"} ${size(s0, s1)}`}</h3>
          <p className="case-dates">{`${launch.from} to ${launch.to}`}</p>
          {leadDays > 0 && bear && <p className="case-verdict">{`LAUNCH peaked ${shortDate(launchPeak!.day)}, ${leadDays} days before SOL peaked ${shortDate(solPeak!.day)}`}</p>}
          <div className="case-stats">
            <Stat k="LAUNCH 14d revenue" v={pct(r0, r1)} sig />
            <Stat k="SOL price" v={pct(s0, s1)} />
          </div>
          <p className="muted">{`LAUNCH revenue went from ${compact(r0)} to ${compact(r1)} (${pct(r0, r1)}), and SOL from ${usd(s0)} to ${usd(s1)} (${pct(s0, s1)}).`
            + (bear ? " Revenue fell with the price: a bear-market signal." : "")}</p>
        </div>
        <div className="plot case-charts" ref={launchBox}>{launchW > 0 && <LaunchCharts launch={launch} W={launchW} />}</div>
      </article>
      <article className="case-row">
        <div className="case-copy">
          <h3>{`Predict and perps revenue ${rose ? "rose" : "moved"} in the same months`}</h3>
          <p className="case-dates">{`${trend.from} to ${trend.to}`}</p>
          {rose && <p className="case-verdict">{`Fees accelerated ahead of consensus: PERPS peaked ${compact(perpsPeak!.value)}`}</p>}
          <div className="case-stats">
            <Stat k="PREDICT 14d" v={`${compact(p0)} to ${compact(p1)}`} sig />
            <Stat k="PERPS 14d" v={pct(q0, q1)} />
          </div>
          <p className="muted">
            {`${trendText.join(" and ")}. Solana hackathons in the same period: `}
            {trend.events.map((e, i) => (
              <Fragment key={e.url}>{i ? " and " : ""}<a href={e.url} target="_blank" rel="noopener">{e.name}</a>{` (from ${e.day})`}</Fragment>
            ))}
            .
          </p>
        </div>
        <div className="plot case-charts" ref={trendBox}>{trendW > 0 && <TrendCharts trend={trend} W={trendW} />}</div>
      </article>
    </div>
  );
}

export function Examples({ data }: { data: Loaded<ExamplesData> }) {
  return (
    <section id="examples" className="surface">
      <div className="wrap">
        <div className="section-head">
          <h2>Revenue moved ahead of the market in two cases</h2>
          <p className="small muted">Each chart shows 14-day revenue in US dollars from a frozen historical dataset, the same window the index uses. Point at, tap or arrow-key any chart to read both series.</p>
        </div>
        <div id="cases">
          {data.status === "loading" && (
            <>
              <span className="skel" style={{ height: 340, width: "100%", marginBottom: 20 }}></span>
              <p className="small muted" style={{ margin: 0 }}>Loading the examples.</p>
            </>
          )}
          {data.status === "error" && <Fail message={`The examples could not be loaded (${data.message}).`} />}
          {data.status === "ready" && <Cases data={data.data} />}
        </div>
      </div>
    </section>
  );
}
