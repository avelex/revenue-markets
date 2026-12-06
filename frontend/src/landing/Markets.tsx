import { useMemo, useRef, useState } from "react";
import { HERO, WINDOW } from "../config";
import { Fail } from "../components/Fail";
import { dayAt, LineChart, lineChart, useWidth } from "../components/LineChart";
import { SectorIcon } from "../components/SectorIcon";
import { revenueBySector, sectorsOf, type Board, type Loaded, type Print, type Protocol } from "../lib/data";
import { millions, plural, pp, sum } from "../lib/format";

const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: -30, PageDown: 30, Home: -1e9, End: 1e9 };

// Chart-first spotlight and a grid of sector buttons
function Board({ print, registry }: { print: Print; registry: Protocol[] }) {
  const sorted = sectorsOf(print);
  const defaultSector = HERO in print.index ? HERO : (sorted[0]?.[0] ?? HERO);
  const [current, setCurrent] = useState(defaultSector);
  // null: at rest, the readout shows the last day and the crosshair is hidden
  const [hover, setHover] = useState<number | null>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const W = useWidth(plotRef);
  const bySector = revenueBySector(print, registry);
  const registered = registry.filter(p => p.id in print.window_revenue);
  const total = sum(registered.map(p => Number(print.window_revenue[p.id]) || 0));
  const n = Object.keys(print.index).length;

  const days = Object.keys(print.history).sort(), last = days.length - 1;
  const series = (s: string) => days.map(d => print.history[d]?.[s] ?? null);
  const values = series(current), real = values.filter((v): v is number => v !== null && Number.isFinite(v));
  const hasReal = real.length > 0;
  const lo = hasReal ? Math.min(...real) : 0;
  const hi = hasReal ? Math.max(...real) : 0;
  const dayOf = (v: number) => days[values.indexOf(v)] ?? "";
  const c = useMemo(() => {
    if (!W || days.length === 0) return null;
    const H = W < 440 ? 220 : innerWidth <= 1024 ? 260 : Math.max(220, Math.min(340, innerHeight - 520));
    const others = Object.keys(print.index).filter(s => s !== current);
    const label = hasReal
      ? `${current} index, ${days[0]} to ${days[last]}. Low ${pp(lo)}, high ${pp(hi)}. Use the arrow keys to read days.`
      : `${current} index has no published history over ${days.length} ${plural(days.length, "data day", "data days")}.`;
    return lineChart({ W, H, days, R: 62, tick: (v, step) => (v / 1e4).toFixed(step < 1e4 ? 1 : 0),
      label,
      series: [
        ...others.map(s => ({ values: series(s), color: "var(--series-muted)", width: 1 })),
        { values, color: "var(--accent)", width: 2.75 },
      ] });
  }, [print, current, W]);

  const at = days.length > 0 ? Math.max(0, Math.min(last, hover ?? last)) : -1;
  const v = at >= 0 ? values[at] : null;
  const end = last >= 0 ? values[last] : null;
  const seen = hover !== null && v !== null ? "visible" : "hidden";
  const readout = at >= 0 ? `${days[at]}: ${current} ${v === null ? "no index" : pp(v)}` : `${current}: no history`;
  const show = (i: number) => setHover(Math.max(0, Math.min(last, i)));
  const rest = () => setHover(null);
  const choose = (s: string) => { setCurrent(s); setHover(null); };

  if (sorted.length === 0) {
    return <p className="muted">No sectors are published for this daily index.</p>;
  }

  return (
    <>
      <div className="spotlight-chart">
        <div className="charthead">
          <div>
            <h3>{days.length > 0 ? `Index over ${days.length} ${plural(days.length, "data day", "data days")}` : "No index history published"}</h3>
            <p className="small muted">
              {hasReal
                ? `${current}: low ${pp(lo)} on ${dayOf(lo)}, high ${pp(hi)} on ${dayOf(hi)}`
                : `${current}: no historical index values published`}
            </p>
          </div>
        </div>
        <p className="readout">
          <SectorIcon sector={current} />
          {readout}
        </p>
        <div className="plot" ref={plotRef}>
          {c ? (
            <LineChart chart={c} tabIndex={0}
              // a keyboard-operated control: the day is its value, read out on each move instead of a live region
              role="slider" aria-valuemin={0} aria-valuemax={last} aria-valuenow={at} aria-valuetext={readout}
              onPointerMove={e => show(dayAt(c, last, e))} onPointerDown={e => show(dayAt(c, last, e))}
              onPointerLeave={rest} onBlur={rest}
              onKeyDown={e => { const move = MOVES[e.key]; if (move) { e.preventDefault(); show(at + move); } }}>
              <line x1={c.x(at)} x2={c.x(at)} y1={c.T} y2={c.H - c.B} stroke="var(--ink)" strokeOpacity={0.45} visibility={seen} />
              {v !== null && (
                <circle r={5} cx={c.x(at)} cy={c.y(v)} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} visibility={seen} />
              )}
              {end != null && (
                <>
                  <circle cx={c.x(last)} cy={c.y(end)} r={4.5} fill="var(--accent)" />
                  <text x={c.x(last) + 10} y={c.y(end) + 4} className="strong">{pp(end)}</text>
                </>
              )}
            </LineChart>
          ) : (
            <p className="small muted" style={{ padding: "48px 0", margin: 0 }}>No historical series available to plot.</p>
          )}
        </div>
      </div>
      <div className="sector-grid" role="group" aria-label="Tracked sectors">
        {sorted.map(([s, val]) => {
          const list = bySector[s] ?? [], sectorTotal = sum(list.map(p => p.revenue));
          const top = list.reduce((a, b) => (b.revenue > a.revenue ? b : a), { name: "none", revenue: 0 });
          const protoLabel = sectorTotal ? `${top.name}, ${(100 * top.revenue / sectorTotal).toFixed(0)}%` : "no revenue";
          return (
            <button key={s} type="button" className={`sector-cell${s === current ? " active" : ""}`} aria-pressed={s === current} onClick={() => choose(s)}>
              <span className="sector-top">
                <span className="sector-name"><SectorIcon sector={s} />{s}</span>
                <span className="sector-pp">{pp(val)}</span>
              </span>
              <span className="sector-proto" dir="auto" title={protoLabel}>{protoLabel}</span>
            </button>
          );
        })}
        {/* 12th cell completes the grid with the board total and a link to the records */}
        <div className="sector-total">
          <span className="sector-total-num">{`${millions(total)} over ${WINDOW} days`}</span>
          <p className="sector-total-sub">{`${registered.length} ${plural(registered.length, "protocol", "protocols")} in ${n === 11 ? "eleven" : n} ${plural(n, "sector", "sectors")}`}</p>
          <a href="#verify">Verify records</a>
        </div>
      </div>
    </>
  );
}

export function Markets({ data }: { data: Loaded<Board> }) {
  const leader = data.status === "ready" ? sectorsOf(data.data[0])[0] : null;
  return (
    <section id="markets" className="surface">
      <div className="wrap">
        <div className="section-head">
          <h2 id="leader">{leader ? `${leader[0]} earns the largest share: ${pp(leader[1])}\u00a0pp` : "Which sector is winning"}</h2>
          <p className="muted">Each index covers the registered protocols: major Solana protocols whose revenue can be computed from public chain data. <code>{HERO}</code> is the market open on devnet.</p>
        </div>
        <div id="boardbody" data-ui>
          {data.status === "loading" && (
            <>
              <div className="spotlight-chart" aria-hidden="true">
                <span className="skel" style={{ height: 26, width: "52%", marginBottom: 8 }} />
                <span className="skel" style={{ height: 18, width: "75%", marginBottom: 16 }} />
                <span className="skel" style={{ height: 280, width: "100%" }} />
              </div>
              <div className="sector-grid" aria-hidden="true">
                {Array.from({ length: 12 }, (_, i) => (
                  <div key={i} className="sector-total">
                    <span className="skel" style={{ height: 20, width: "75%" }} />
                    <span className="skel" style={{ height: 16, width: "55%" }} />
                  </div>
                ))}
              </div>
              <span className="sr-only">Loading the daily index.</span>
            </>
          )}
          {data.status === "error" && <Fail message={data.message} />}
          {data.status === "ready" && <Board print={data.data[0]} registry={data.data[1]} />}
        </div>
      </div>
    </section>
  );
}
