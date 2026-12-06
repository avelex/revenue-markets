import { useLayoutEffect, useRef, useState } from "react";
import { HERO } from "../config";
import { pp } from "../lib/format";

const SLOTS = 11; // tiles drawn while the index is loading or missing
const TAU = Math.PI * 2;

/** Measured content box, so one SVG unit is one CSS pixel. */
export function useBox() {
  const ref = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return [ref, box] as const;
}

// An annular slice between radii r1 and r2 and angles a0..a1, inset so neighbours keep a straight gap.
function slice(cx: number, cy: number, r1: number, r2: number, a0: number, a1: number, inset: number) {
  const at = (r: number, a: number) => `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  const o0 = a0 + inset / r2, o1 = a1 - inset / r2, i0 = a0 + inset / r1, i1 = a1 - inset / r1;
  const big = o1 - o0 > Math.PI ? 1 : 0;
  return `M${at(r1, i0)}L${at(r2, o0)}A${r2} ${r2} 0 ${big} 1 ${at(r2, o1)}L${at(r1, i1)}A${r1} ${r1} 0 ${big} 0 ${at(r1, i0)}Z`;
}

/**
 * Polar area dial of the sector indexes: one equal slice per sector, the light petal inside it grows
 * with the square root of the index. `half` draws the upper half, standing on the bottom edge.
 */
export function SectorDial({ index, half = false, className = "" }: { index: Record<string, number> | null; half?: boolean; className?: string }) {
  const [ref, { w, h }] = useBox();
  const sectors = index ? Object.entries(index).sort((a, b) => b[1] - a[1]) : [];
  const n = sectors.length || SLOTS;
  const max = Math.max(1, ...sectors.map(([, v]) => v));

  const R = half ? Math.min(w / 2, h) : Math.min(w, h) / 2;
  const cx = w / 2, cy = half ? h : h / 2;
  const hole = R * (half ? 0.26 : 0.28), round = Math.max(4, R * 0.022), gap = Math.max(2, R * 0.008);
  const span = half ? Math.PI : TAU, start = half ? Math.PI : -Math.PI / 2 - span / n / 2;
  const labels = R >= 135;
  const compact = R < 175;
  const label = sectors.length > 0 ? `Sector indexes: ${sectors.map(([s, v]) => `${s} ${pp(v)} pp`).join(", ")}` : "Sector indexes";

  const parts = R > 40 ? Array.from({ length: n }, (_, i) => {
    const [s, v] = sectors[i] ?? ["", 0];
    const a0 = start + (span * i) / n, a1 = a0 + span / n, mid = (a0 + a1) / 2;
    const inner = hole + round / 2, outer = R - round / 2;
    // labels sit on the tile's outer band, so a petal stops short of them
    const lr = R - Math.max(compact ? 22 : 32, R * (compact ? 0.145 : 0.13));
    const top = labels ? lr - (compact ? 18 : 22) - (compact ? 18 : 26) * Math.abs(Math.cos(mid)) : outer - R * 0.04;
    const petal = s ? inner + Math.max(round * 2, (top - inner) * Math.sqrt(v / max)) : inner;
    const mine = s === HERO;
    const tx = cx + lr * Math.cos(mid), ty = cy + lr * Math.sin(mid);
    return (
      <g key={s || i} className={`dial-slice${mine ? " is-hero" : ""}`} style={{ ["--i" as string]: i }}>
        <path className="dial-tile" d={slice(cx, cy, inner, outer, a0, a1, gap / 2 + round / 2)} strokeWidth={round} />
        {s && <path className="dial-petal" d={slice(cx, cy, inner, petal, a0, a1, gap / 2 + round / 2 + 3)} strokeWidth={round} />}
        {labels && s && (
          <text x={tx} y={ty} textAnchor="middle">
            <tspan x={tx} dy="-0.15em" className="dial-num">{pp(v)}</tspan>
            <tspan x={tx} dy="1.3em" className="dial-name">{s}</tspan>
          </text>
        )}
      </g>
    );
  }) : null;

  return (
    <div ref={ref} className={`dial${half ? " dial-half" : ""}${compact ? " is-compact" : ""} ${className}`}>
      {w > 0 && h > 0 && (
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
          {parts}
        </svg>
      )}
    </div>
  );
}
