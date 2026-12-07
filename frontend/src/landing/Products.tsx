import { useRef, type ReactNode } from "react";
import { Link } from "react-router";
import { HERO, WINDOW } from "../config";
import { useWidth } from "../components/LineChart";
import { displayName, sectorsOf, type Board, type Loaded, type Print, type Protocol } from "../lib/data";
import { millions, plural, pp, sum } from "../lib/format";

const clip = (s: string, chars: number) => (s.length > chars ? `${s.slice(0, Math.max(1, chars - 1))}…` : s);

function Slot({ draw, height, className = "" }: { draw: ((w: number, h: number) => ReactNode) | null; height: number; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const w = useWidth(ref);
  return (
    <div ref={ref} className={`instrument-vis ${className}`.trim()} data-ui aria-hidden="true">
      {draw && w > 0 && <svg width={w} height={height} viewBox={`0 0 ${w} ${height}`}>{draw(w, height)}</svg>}
    </div>
  );
}

// Lead visual — Perpetual Markets: live 14-day HERO index curve, bounds, and long/short ticket
const perpTicket = (print: Print) => (w: number, h: number) => {
  const days = Object.keys(print.history).filter(d => d <= print.data_day).sort().slice(-WINDOW);
  const vals = days.map(d => print.history[d]?.[HERO] ?? null);
  const nums = vals.filter((v): v is number => v != null);
  const lo = nums.length ? Math.min(...nums) : 0;
  const hi = nums.length ? Math.max(...nums) : 1;
  const span = hi - lo || 1;
  const padX = 16;
  const topY = 44;
  const botY = h - 54;
  const x = (i: number) => padX + (i / Math.max(vals.length - 1, 1)) * (w - padX * 2);
  const y = (v: number) => botY - ((v - lo) / span) * (botY - topY);

  let line = "", area = "", pen = false, firstX = padX, lastX = padX, lastY = botY;
  vals.forEach((v, i) => {
    if (v != null) {
      const px = x(i), py = y(v);
      if (!pen) {
        line += `M${px.toFixed(1)} ${py.toFixed(1)}`;
        area = `M${px.toFixed(1)} ${botY.toFixed(1)}L${px.toFixed(1)} ${py.toFixed(1)}`;
        firstX = px;
      } else {
        line += `L${px.toFixed(1)} ${py.toFixed(1)}`;
        area += `L${px.toFixed(1)} ${py.toFixed(1)}`;
      }
      lastX = px;
      lastY = py;
      pen = true;
    } else {
      pen = false;
    }
  });
  if (area) area += `L${lastX.toFixed(1)} ${botY.toFixed(1)}L${firstX.toFixed(1)} ${botY.toFixed(1)}Z`;

  const half = (w - padX * 2 - 10) / 2;
  const btnY = h - 34;
  const midY = (topY + botY) / 2;
  const current = print.index[HERO];

  return (
    <>
      <defs>
        <linearGradient id="perp-fill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.28" />
          <stop offset="100%" stopColor="var(--accent)" stopOpacity="0.02" />
        </linearGradient>
      </defs>
      <text x={padX} y={20} fontSize={13} fontWeight={600} fill="var(--ink)">{`${HERO}-PERP`}</text>
      <text x={padX + 82} y={20} fontSize={13} fontWeight={600} fill="var(--accent-bright)">{`${pp(current)} pp`}</text>
      <text x={w - padX} y={20} fontSize={11} fontWeight={500} textAnchor="end" fill="var(--muted)">{w < 380 ? `${WINDOW}D INDEX` : `${WINDOW}D INDEX · DEVNET`}</text>
      <line x1={padX} x2={w - padX} y1={topY} y2={topY} stroke="var(--rule)" strokeWidth={1} />
      <line x1={padX} x2={w - padX} y1={midY} y2={midY} stroke="var(--rule)" strokeDasharray="3 4" strokeWidth={1} />
      <line x1={padX} x2={w - padX} y1={botY} y2={botY} stroke="var(--rule)" strokeWidth={1} />
      {nums.length > 1 && (
        <>
          <text x={w - padX} y={topY - 5} fontSize={10} textAnchor="end" fill="var(--muted)">{`High ${pp(hi)}`}</text>
          <text x={w - padX} y={botY + 12} fontSize={10} textAnchor="end" fill="var(--muted)">{`Low ${pp(lo)}`}</text>
          <path d={area} fill="url(#perp-fill)" />
          <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={lastX} cy={lastY} r={4} fill="var(--accent-bright)" stroke="var(--ground)" strokeWidth={2} />
        </>
      )}
      <rect x={padX} y={btnY} width={half} height={24} rx={2} fill="var(--accent)" />
      <text x={padX + half / 2} y={btnY + 15.5} fontSize={11} fontWeight={600} textAnchor="middle" fill="var(--accent-ink)">LONG</text>
      <rect x={padX + half + 10 + 0.5} y={btnY + 0.5} width={half - 1} height={23} rx={2} fill="var(--surface)" stroke="var(--control-border)" strokeWidth={1} />
      <text x={padX + half + 10 + half / 2} y={btnY + 15.5} fontSize={11} fontWeight={600} textAnchor="middle" fill="var(--ink)">SHORT</text>
    </>
  );
};

// Revenue Index: proportional sector-share bar in warm-black + gold
const shareBar = (print: Print, registry: Protocol[]) => (w: number, _h: number) => {
  const sectors = sectorsOf(print);
  const totalShare = sum(sectors.map(([, v]) => v)) || 1;
  const registered = registry.filter(p => p.id in print.window_revenue);
  const totalUsd = sum(registered.map(p => Number(print.window_revenue[p.id]) || 0));
  const padX = 14;
  const barW = w - padX * 2;
  let x = padX;
  const parts = sectors.map(([s, v], i) => {
    const sw = (v / totalShare) * barW, at = x;
    x += sw;
    const on = s === HERO;
    return (
      <g key={s}>
        <rect
          x={at}
          y={32}
          width={Math.max(sw - (sw > 3 ? 2 : 0), 0.8)}
          height={28}
          rx={1}
          fill={on ? "var(--accent)" : "var(--ink)"}
          fillOpacity={on ? 1 : Math.max(0.32 - i * 0.025, 0.1)}
        />
        {sw >= s.length * 6.4 + 8 && (
          <text x={at} y={76} fontSize={10} fontWeight={on ? 600 : 500} fill={on ? "var(--accent-bright)" : "var(--muted)"}>{s}</text>
        )}
      </g>
    );
  });
  return (
    <>
      <text x={padX} y={18} fontSize={12} fontWeight={600} fill="var(--accent-bright)">{`${HERO} ${pp(print.index[HERO])} pp`}</text>
      <text x={w - padX} y={18} fontSize={11} fontWeight={500} textAnchor="end" fill="var(--muted)">{`${millions(totalUsd)} / ${WINDOW}d`}</text>
      {parts}
    </>
  );
};

// Revenue Oracle: largest protocols flow into the daily on-chain index and downstream consumers
const USES = ["Perps", "Predictions", "Vaults"];
const feed = (print: Print, registry: Protocol[]) => (w: number, h: number) => {
  const rev = (id: string) => Number(print.window_revenue[id]) || 0;
  const top = registry.filter(p => p.id in print.window_revenue).sort((a, b) => rev(b.id) - rev(a.id)).slice(0, 3);
  const padX = 14;
  const pw = 54;
  const cx = w / 2;
  const cy = h / 2;
  const arm = Math.min(74, Math.max(46, w * 0.16));
  const lx = cx - arm;
  const rx = cx + arm;
  const ys = [18, cy, h - 18];
  const curve = (x0: number, y0: number, x1: number, y1: number) =>
    `M${x0} ${y0}C${(x0 + x1) / 2} ${y0} ${(x0 + x1) / 2} ${y1} ${x1} ${y1}`;
  const maxLeftChars = Math.max(7, Math.floor((lx - padX - 8) / 6.2));

  return (
    <>
      {ys.map((y, i) => (
        <g key={i}>
          <path d={curve(lx, y, cx - pw / 2, cy)} fill="none" stroke="var(--accent)" strokeWidth={1.25} strokeOpacity={0.6} />
          <path d={curve(cx + pw / 2, cy, rx, y)} fill="none" stroke="var(--ink)" strokeWidth={1.25} strokeOpacity={0.38} />
          <circle cx={lx} cy={y} r={3} fill="var(--accent)" />
          <circle cx={rx} cy={y} r={3} fill="var(--ink)" fillOpacity={0.75} />
          {top[i] && (
            <text x={lx - 8} y={y + 3.5} fontSize={10.5} fontWeight={500} textAnchor="end" fill="var(--ink)">
              {clip(displayName(top[i]), maxLeftChars)}
            </text>
          )}
          <text x={rx + 8} y={y + 3.5} fontSize={10.5} fontWeight={500} fill="var(--muted)">{USES[i]}</text>
        </g>
      ))}
      <rect x={cx - pw / 2} y={cy - 12} width={pw} height={24} rx={2} fill="var(--accent-surface)" stroke="var(--accent)" strokeWidth={1} />
      <text x={cx} y={cy + 3.5} fontSize={10.5} fontWeight={600} textAnchor="middle" fill="var(--accent-bright)">INDEX</text>
    </>
  );
};

export function Products({ data }: { data: Loaded<Board> }) {
  const board = data.status === "ready" ? data.data : null;
  const sectorCount = board ? Object.keys(board[0].index).length : 11;
  const protoCount = board ? board[1].filter(p => p.id in board[0].window_revenue).length : 59;

  return (
    <section id="products" className="surface">
      <div className="wrap">
        <div className="section-head">
          <h2>One revenue layer, three instruments</h2>
          <p className="muted">
            Major Solana protocols earn tens of millions a month. REM turns that public cash flow into a new on-chain primitive, a sector's share of revenue, with three live instruments built on it.
          </p>
        </div>

        <ol className="products-bento">
          <li className="product-card product-lead">
            <Slot draw={board && perpTicket(board[0])} height={224} className="instrument-vis-lead" />
            <div className="product-body">
              <h3>Perpetual Markets</h3>
              <p className="product-desc">
                Go long or short a sector's share of Solana revenue. Funding and liquidations anchor directly to the daily index.
              </p>
            </div>
            <div className="product-foot">
              <Link className="product-link" to="/trade">
                {`Open ${HERO}-PERP`} <span aria-hidden="true">→</span>
              </Link>
            </div>
          </li>

          <li className="product-card">
            <Slot draw={board && shareBar(board[0], board[1])} height={88} />
            <div className="product-body">
              <h3>Revenue Index</h3>
              <p className="product-desc">
                {`Daily share across ${sectorCount} ${plural(sectorCount, "sector", "sectors")} and ${protoCount} ${plural(protoCount, "protocol", "protocols")} over a ${WINDOW}-day rolling window.`}
              </p>
            </div>
            <div className="product-foot">
              <a className="product-link" href="#markets">
                Explore indexes <span aria-hidden="true">→</span>
              </a>
            </div>
          </li>

          <li className="product-card">
            <Slot draw={board && feed(board[0], board[1])} height={88} />
            <div className="product-body">
              <h3>Revenue Oracle</h3>
              <p className="product-desc">
                Published daily on Solana devnet with commitments to every record. An open feed for perps, predictions, and vaults.
              </p>
            </div>
            <div className="product-foot">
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
