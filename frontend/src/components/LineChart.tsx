import { useLayoutEffect, useState, type ReactNode, type RefObject, type SVGProps } from "react";

export type Series = { values: (number | null)[]; color: string; width?: number; dash?: string };
export type Mark = { day: string; name?: string; url?: string };
export type ChartOptions = {
  W: number;
  H: number;
  days: string[];
  series: Series[];
  zero?: boolean;
  tick?: (v: number, step: number) => string | number;
  marks?: Mark[];
  R?: number;
  label: string;
};
export type Chart = ReturnType<typeof lineChart>;

/** Width of an element, updated when it resizes; 0 until first measured. */
export function useWidth(ref: RefObject<HTMLElement | null>) {
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const box = ref.current!;
    const watch = new ResizeObserver(() => setW(box.clientWidth));
    watch.observe(box);
    return () => watch.disconnect();
  }, [ref]);
  return w;
}

// A null value is a gap.
const path = (values: (number | null)[], x: (i: number) => number, y: (v: number) => number) => {
  let d = "", pen = false;
  values.forEach((v, i) => {
    if (v != null) d += `${pen ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
    pen = v != null;
  });
  return d;
};

/** Scales of a line chart; pass the result to <LineChart>. */
export function lineChart(o: ChartOptions) {
  const { W, H, days, series, zero = true, R = 16 } = o;
  const L = 56, T = 22, B = 32;
  const all = series.flatMap(s => s.values).filter((v): v is number => v != null);
  const raw = (Math.max(...all) - (zero ? 0 : Math.min(...all))) / 5 || 1, pow = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map(m => m * pow).find(s => s >= raw)!;
  const lo = zero ? 0 : Math.floor(Math.min(...all) / step) * step, hi = Math.ceil(Math.max(...all) / step) * step;
  const x = (i: number) => L + i * (W - L - R) / Math.max(1, days.length - 1);
  const y = (v: number) => T + (H - T - B) * (1 - (v - lo) / (hi - lo || 1));
  return { o, x, y, L, R, T, B, W, H, lo, hi, step };
}

type Props = { chart: Chart; children?: ReactNode } & Omit<SVGProps<SVGSVGElement>, "children">;

export function LineChart({ chart, children, ...rest }: Props) {
  const { o, x, y, L, R, T, B, W, H, lo, hi, step } = chart;
  const { days, series, tick = (v: number) => v, marks = [], label } = o;
  const grid: number[] = [];
  for (let v = lo; v <= hi + step / 1e6; v += step) grid.push(v);
  const firsts = days.flatMap((d, i) => (d.endsWith("-01") ? [i] : []));
  const every = Math.max(1, Math.ceil(firsts.length * 68 / (W - L - R)));
  const months = firsts.filter((_, k) => k % every === 0);
  const marked = marks.map(m => [days.indexOf(m.day), m] as const).filter(([i]) => i >= 0);
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label} {...rest}>
      {grid.map(v => (
        <g key={v}>
          <line x1={L} x2={W - R} y1={y(v)} y2={y(v)} stroke="var(--rule)" />
          <text x={L - 8} y={y(v) + 4} textAnchor="end">{tick(v, step)}</text>
        </g>
      ))}
      {months.map(i => (
        <text key={i} x={x(i)} y={H - 8} textAnchor="middle">
          {new Date(days[i]).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" })}
        </text>
      ))}
      {marked.map(([i, m]) => (
        <g key={m.day}>
          <line x1={x(i)} x2={x(i)} y1={T - 8} y2={H - B} stroke="var(--ink)" strokeDasharray="3 3" strokeOpacity={0.65} />
          {m.name && (
            <a href={m.url} target="_blank" rel="noopener">
              <text x={x(i) + (x(i) > W / 2 ? -6 : 6)} y={T - 6} textAnchor={x(i) > W / 2 ? "end" : "start"}>{m.name}</text>
            </a>
          )}
        </g>
      ))}
      {series.map((s, k) => (
        <path key={k} d={path(s.values, x, y)} fill="none" stroke={s.color} strokeWidth={s.width ?? 2.25}
          strokeDasharray={s.dash ?? "none"} strokeLinejoin="round" strokeLinecap="round" />
      ))}
      {children}
    </svg>
  );
}

/** Day index under the pointer, for a chart whose x axis spans `last + 1` days. */
export const dayAt = (chart: Chart, last: number, e: { clientX: number; currentTarget: Element }) =>
  Math.round((e.clientX - e.currentTarget.getBoundingClientRect().left - chart.L) / (chart.W - chart.L - chart.R) * last);
