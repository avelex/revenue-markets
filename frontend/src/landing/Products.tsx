import { useRef, type ReactNode } from "react";
import { Link } from "react-router";
import { HERO, WINDOW } from "../config";
import { useWidth } from "../components/LineChart";
import { displayName, sectorsOf, type Board, type Loaded, type Print, type Protocol } from "../lib/data";
import { millions, plural, pp, sum } from "../lib/format";

function indexFactOf(data: Loaded<Board>): string | null {
  if (data.status !== "ready") return null;
  const [print, registry] = data.data;
  const sectorCount = Object.keys(print.index).length;
  const registered = registry.filter(p => p.id in print.window_revenue);
  if (sectorCount === 0 || registered.length === 0) return null;
  const total = sum(registered.map(p => Number(print.window_revenue[p.id]) || 0));
  return `${sectorCount} ${plural(sectorCount, "sector", "sectors")} · ${registered.length} ${plural(registered.length, "protocol", "protocols")} · ${millions(total)} / ${WINDOW}d`;
}

// Poster visuals: each instrument drawn from the published daily index, at the measured width of its slot
// (one SVG unit is one CSS pixel). While the files load, or when they fail, the slot stays empty at its size.
const VIS_H = 88;
const MONO = "var(--mono)";
const clip = (s: string, chars: number) => (s.length > chars ? `${s.slice(0, Math.max(1, chars - 1))}…` : s);

function Slot({ draw }: { draw: ((w: number) => ReactNode) | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const w = useWidth(ref);
  return (
    <div ref={ref} className="poster-vis" aria-hidden="true">
      {draw && w > 0 && <svg width={w} height={VIS_H} viewBox={`0 0 ${w} ${VIS_H}`}>{draw(w)}</svg>}
    </div>
  );
}

// Revenue Index: the sectors of the daily index as one bar, HERO in full ink
const shareBar = (print: Print) => (w: number) => {
  const sectors = sectorsOf(print);
  const total = sum(sectors.map(([, v]) => v)) || 1;
  let x = 0;
  const parts = sectors.map(([s, v], i) => {
    const sw = (v / total) * w, at = x;
    x += sw;
    const on = s === HERO;
    return (
      <g key={s}>
        <rect x={at} y={26} width={Math.max(sw - (sw > 3 ? 1.5 : 0), 0.5)} height={30} fill="currentColor" fillOpacity={on ? 1 : Math.max(0.36 - i * 0.03, 0.12)} />
        {sw >= s.length * 6.2 + 6 && (
          <text x={at} y={74} fontSize={10} fontWeight={on ? 600 : 500} fillOpacity={on ? 1 : 0.7} fill="currentColor">{s}</text>
        )}
      </g>
    );
  });
  return (
    <>
      <text x={0} y={14} fontSize={12} fontWeight={600} fill="currentColor">{`${HERO} ${pp(print.index[HERO])} pp`}</text>
      {parts}
    </>
  );
};

// Perpetual Markets: a still ticket of the HERO market, its index over the window
const ticket = (print: Print) => (w: number) => {
  const days = Object.keys(print.history).filter(d => d <= print.data_day).sort().slice(-WINDOW);
  const vals = days.map(d => print.history[d]?.[HERO] ?? null);
  const nums = vals.filter((v): v is number => v != null);
  const lo = Math.min(...nums), hi = Math.max(...nums), span = hi - lo || 1;
  const x = (i: number) => 12 + (i / Math.max(vals.length - 1, 1)) * (w - 24);
  const y = (v: number) => 50 - ((v - lo) / span) * 20;
  let d = "", pen = false;
  vals.forEach((v, i) => { if (v != null) d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`; pen = v != null; });
  const half = (w - 30) / 2;
  return (
    <>
      <rect x={0.75} y={0.75} width={w - 1.5} height={VIS_H - 1.5} rx={2} fill="none" stroke="currentColor" strokeWidth={1.5} />
      <text x={12} y={20} fontSize={12} fontWeight={600} fill="currentColor">{`${HERO}-PERP`}</text>
      <text x={w - 12} y={20} fontSize={10} fontWeight={500} textAnchor="end" fill="currentColor" fillOpacity={0.8}>{`${WINDOW}D INDEX`}</text>
      {nums.length > 1 && <path d={d} fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinejoin="round" strokeLinecap="round" />}
      <rect x={12} y={60} width={half} height={18} rx={2} fill="currentColor" />
      <text x={12 + half / 2} y={73} fontSize={10} fontWeight={600} textAnchor="middle" fill="var(--poster)">LONG</text>
      <rect x={18 + half + 0.75} y={60.75} width={half - 1.5} height={16.5} rx={2} fill="none" stroke="currentColor" strokeWidth={1.5} />
      <text x={18 + half + half / 2} y={73} fontSize={10} fontWeight={600} textAnchor="middle" fill="currentColor">SHORT</text>
    </>
  );
};

// Revenue Oracle: the largest protocols feed the daily index, which feeds its consumers
const USES = ["Perps", "Predictions", "Vaults"];
const feed = (print: Print, registry: Protocol[]) => (w: number) => {
  const rev = (id: string) => Number(print.window_revenue[id]) || 0;
  const top = registry.filter(p => p.id in print.window_revenue).sort((a, b) => rev(b.id) - rev(a.id)).slice(0, 3);
  // the consumers' labels set the right edge; the index sits midway, so the protocol names take what is left
  const rx = w - Math.max(...USES.map(u => u.length)) * 6.1 - 12, lx = Math.max(rx - 92, 8), cx = (lx + rx) / 2, cy = VIS_H / 2, pw = 52;
  const ys = [14, cy, VIS_H - 14];
  const curve = (x0: number, y0: number, x1: number, y1: number) => `M${x0} ${y0}C${(x0 + x1) / 2} ${y0} ${(x0 + x1) / 2} ${y1} ${x1} ${y1}`;
  const chars = Math.floor((lx - 10) / 6.1);
  return (
    <>
      {ys.map((y, i) => (
        <g key={i}>
          <path d={curve(lx, y, cx - pw / 2, cy)} fill="none" stroke="currentColor" strokeWidth={1.25} strokeOpacity={0.55} />
          <path d={curve(cx + pw / 2, cy, rx, y)} fill="none" stroke="currentColor" strokeWidth={1.25} strokeOpacity={0.55} />
          <circle cx={lx} cy={y} r={3} fill="currentColor" />
          <circle cx={rx} cy={y} r={3} fill="currentColor" />
          {top[i] && chars >= 6 && <text x={lx - 8} y={y + 3.5} fontSize={10} fontWeight={500} textAnchor="end" fill="currentColor">{clip(displayName(top[i]), chars)}</text>}
          <text x={rx + 8} y={y + 3.5} fontSize={10} fontWeight={500} fill="currentColor">{USES[i]}</text>
        </g>
      ))}
      <rect x={cx - pw / 2} y={cy - 11} width={pw} height={22} rx={2} fill="currentColor" />
      <text x={cx} y={cy + 3.5} fontSize={10} fontWeight={600} textAnchor="middle" fill="var(--poster)">INDEX</text>
    </>
  );
};

export function Products({ data }: { data: Loaded<Board> }) {
  const indexFact = indexFactOf(data);
  const board = data.status === "ready" ? data.data : null;

  return (
    <section id="products" className="surface">
      <div className="wrap">
        <div className="section-head">
          <h2>One revenue layer, three instruments</h2>
          <p className="muted">
            Major Solana protocols earn tens of millions a month. REM turns that cash flow into a Revenue Index, Perpetual Markets, and a Revenue Oracle.
          </p>
        </div>

        <ol className="products-grid">
          <li className="product-card poster-index">
            <div className="product-body">
              <div className="poster-top">
                <p className="product-role mono">01 / BENCHMARK</p>
              </div>
              <Slot draw={board && shareBar(board[0])} />
              <h3>Revenue Index</h3>
              <p className="product-desc">
                Daily share of protocol revenue across major Solana sectors over a {WINDOW}-day window, computed from public chain data.
              </p>
            </div>
            <div className="product-foot">
              {indexFact && <p className="product-meta mono">{indexFact}</p>}
              <a className="product-link" href="#markets">
                Explore indexes <span aria-hidden="true">→</span>
              </a>
            </div>
          </li>

          <li className="product-card poster-perps">
            <div className="product-body">
              <div className="poster-top">
                <p className="product-role mono">02 / TRADING</p>
              </div>
              <Slot draw={board && ticket(board[0])} />
              <h3>Perpetual Markets</h3>
              <p className="product-desc">
                Go long or short a sector's share of Solana revenue without token emissions or market beta. Funding and liquidations anchor to the daily index.
              </p>
            </div>
            <div className="product-foot">
              <p className="product-meta mono">Long / short · Daily funding · Liquidation at the index</p>
              <Link className="product-link" to="/trade">
                Start trading <span aria-hidden="true">→</span>
              </Link>
            </div>
          </li>

          <li className="product-card poster-oracle">
            <div className="product-body">
              <div className="poster-top">
                <p className="product-role mono">03 / INFRASTRUCTURE</p>
              </div>
              <Slot draw={board && feed(board[0], board[1])} />
              <h3>Revenue Oracle</h3>
              <p className="product-desc">
                The daily index, written to Solana devnet once a day with a commitment to every revenue record. An open feed for perps, prediction markets, and vaults.
              </p>
            </div>
            <div className="product-foot">
              <p className="product-meta mono">Daily on-chain feed · Checkable to the transaction · Open</p>
              <a className="product-link" href="#verify">
                Verify records <span aria-hidden="true">→</span>
              </a>
            </div>
          </li>
        </ol>
      </div>
    </section>
  );
}
