import { useMemo, useRef, useState } from "react";
import { DAY, HERO, WINDOW } from "../config";
import { Fail } from "../components/Fail";
import { dayAt, LineChart, lineChart, useWidth } from "../components/LineChart";
import { SectorIcon } from "../components/SectorIcon";
import { revenueBySector, sectorsOf, type Board, type Loaded, type Print, type Protocol } from "../lib/data";
import { millions, pp, sum } from "../lib/format";

const MOVES: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, PageUp: -30, PageDown: 30 };

// Chart-first spotlight and a grid of sector buttons
function Board({ print, registry }: { print: Print; registry: Protocol[] }) {
  const [current, setCurrent] = useState(HERO);
  // null: at rest, the readout shows the last day and the crosshair is hidden
  const [hover, setHover] = useState<number | null>(null);
  const plotRef = useRef<HTMLDivElement>(null);
  const W = useWidth(plotRef);
  const bySector = revenueBySector(print, registry);
  const sorted = sectorsOf(print);
  const registered = registry.filter(p => p.id in print.window_revenue);
  const total = sum(registered.map(p => Number(print.window_revenue[p.id])));
  const n = Object.keys(print.index).length;

  const days = Object.keys(print.history).sort(), last = days.length - 1;
  const series = (s: string) => days.map(d => print.history[d]?.[s] ?? null);
  const values = series(current), real = values.filter((v): v is number => v !== null);
  const lo = Math.min(...real), hi = Math.max(...real), dayOf = (v: number) => days[values.indexOf(v)];
  const c = useMemo(() => {
    if (!W) return null;
    const H = W < 440 ? 220 : innerWidth <= 1024 ? 260 : Math.max(220, Math.min(340, innerHeight - 520));
    const others = Object.keys(print.index).filter(s => s !== current);
    return lineChart({ W, H, days, R: 62, tick: (v, step) => (v / 1e4).toFixed(step < 1e4 ? 1 : 0),
      label: `${current} index, ${days[0]} to ${days[last]}. Low ${pp(lo)}, high ${pp(hi)}. Use the arrow keys to read days.`,
      series: [
        ...others.map(s => ({ values: series(s), color: "var(--series-muted)", width: 1 })),
        { values, color: "var(--accent)", width: 2.75 },
      ] });
  }, [print, current, W]);

  const at = hover ?? last, v = values[at], end = values[last];
  const seen = hover !== null && v !== null ? "visible" : "hidden";
  const show = (i: number) => setHover(Math.max(0, Math.min(last, i)));
  const rest = () => setHover(null);
  const choose = (s: string) => { setCurrent(s); setHover(null); };

  return (
    <>
      <div className="spotlight-chart">
        <div className="charthead">
          <div>
            <h3>{`Index over ${days.length} data days`}</h3>
            <p className="small muted">{`${current}: low ${pp(lo)} on ${dayOf(lo)}, high ${pp(hi)} on ${dayOf(hi)}`}</p>
          </div>
        </div>
        <p className="readout" role="status"><SectorIcon sector={current} />{`${days[at]}: ${current} ${v === null ? "no index" : pp(v)}`}</p>
        <div className="plot" ref={plotRef}>
          {c && (
            <LineChart chart={c} tabIndex={0}
              onPointerMove={e => show(dayAt(c, last, e))} onPointerDown={e => show(dayAt(c, last, e))}
              onPointerLeave={rest} onBlur={rest}
              onKeyDown={e => { const move = MOVES[e.key]; if (move) { e.preventDefault(); show(at + move); } }}>
              <line x1={c.x(at)} x2={c.x(at)} y1={c.T} y2={c.H - c.B} stroke="var(--ink)" strokeOpacity={0.45} visibility={seen} />
              <circle r={5} cx={v === null ? undefined : c.x(at)} cy={v === null ? undefined : c.y(v)} fill="var(--accent)" stroke="var(--surface)" strokeWidth={2} visibility={seen} />
              {end != null && (
                <>
                  <circle cx={c.x(last)} cy={c.y(end)} r={4.5} fill="var(--accent)" />
                  <text x={c.x(last) + 10} y={c.y(end) + 4} className="strong">{pp(end)}</text>
                </>
              )}
            </LineChart>
          )}
        </div>
      </div>
      <div className="sector-grid" role="group" aria-label="Tracked sectors">
        {sorted.map(([s, v]) => {
          const list = bySector[s] ?? [], sectorTotal = sum(list.map(p => p.revenue));
          const top = list.reduce((a, b) => (b.revenue > a.revenue ? b : a), { name: "none", revenue: 0 });
          return (
            <button key={s} type="button" className={`sector-cell${s === current ? " active" : ""}`} aria-pressed={s === current} onClick={() => choose(s)}>
              <span className="sector-top">
                <span className="sector-name"><SectorIcon sector={s} />{s}</span>
                <span className="sector-pp">{pp(v)}</span>
              </span>
              <span className="sector-proto">{sectorTotal ? `${top.name}, ${(100 * top.revenue / sectorTotal).toFixed(0)}%` : "no revenue"}</span>
            </button>
          );
        })}
        {/* 12th cell completes the grid with the board total and a link to the records */}
        <div className="sector-total">
          <span className="sector-total-num">{`${millions(total)} over ${WINDOW} days`}</span>
          <p className="sector-total-sub">{`${registered.length} protocols in ${n === 11 ? "eleven" : n} sectors`}</p>
          <a href="#verify">Verify records</a>
        </div>
      </div>
    </>
  );
}

export function Markets({ data }: { data: Loaded<Board> }) {
  const leader = data.status === "ready" ? sectorsOf(data.data[0])[0] : null;
  return (
    <section id="markets">
      <div className="wrap">
        <div className="section-head">
          <h2 id="leader">{leader ? `${leader[0]} earns the largest share: ${pp(leader[1])} points` : "Which sector is winning"}</h2>
          <p className="muted">Each index covers the registered protocols: major Solana protocols whose revenue can be computed from public chain data. <code>{HERO}</code> is the market open on devnet.</p>
        </div>
        <div id="boardbody">
          {data.status === "loading" && (
            <>
              <span className="skel" style={{ height: 380, width: "100%", marginBottom: 24 }}></span>
              <p className="small muted" style={{ margin: 0 }}>Loading the daily index.</p>
            </>
          )}
          {data.status === "error" && <Fail message={`The daily index of ${DAY} could not be loaded (${data.message}).`} />}
          {data.status === "ready" && <Board print={data.data[0]} registry={data.data[1]} />}
        </div>
      </div>
    </section>
  );
}
