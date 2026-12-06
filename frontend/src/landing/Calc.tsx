import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { HERO, WINDOW } from "../config";
import { Fail } from "../components/Fail";
import { useWidth } from "../components/LineChart";
import { displayName, revenueBySector, rowsOf, sectorsOf, type Board, type Loaded, type Print, type Protocol, type Row } from "../lib/data";
import { addDays, int, millions, plural, pp, sum } from "../lib/format";

const INK = "var(--ink)", MUTED = "var(--muted)", OWN = "var(--accent)";
const MONO = "var(--mono)";

type TextAttrs = { fill?: string; fontSize?: number; fontWeight?: number; fontFamily?: string; letterSpacing?: string; textAnchor?: "start" | "middle" | "end"; className?: string };
const t = (key: string, x: number, y: number, s: ReactNode, a: TextAttrs = {}) => (
  <text key={key} x={x} y={y} fill={MUTED} fontSize={12} textAnchor="middle" {...a}>{s}</text>
);
const vars = (v: Record<string, string>) => v as CSSProperties;
const f = (n: number) => n.toFixed(1);

// A band of a sankey between two spans across the stage axis; `across` swaps the axes for the vertical drawing.
function band(u0: number, a0: number, a1: number, u1: number, b0: number, b1: number, across: boolean) {
  const m = (u0 + u1) / 2;
  const P = (u: number, v: number) => (across ? `${f(v)} ${f(u)}` : `${f(u)} ${f(v)}`);
  return `M${P(u0, a0)}C${P(m, a0)} ${P(m, b0)} ${P(u1, b0)}L${P(u1, b1)}C${P(m, b1)} ${P(m, a1)} ${P(u0, a1)}Z`;
}
function spine(u0: number, a: number, u1: number, b: number, across: boolean) {
  const m = (u0 + u1) / 2;
  const P = (u: number, v: number) => (across ? `${f(v)} ${f(u)}` : `${f(u)} ${f(v)}`);
  return `M${P(u0, a)}C${P(m, a)} ${P(m, b)} ${P(u1, b)}`;
}

type Span = { id: string; sector: string; a: number; b: number };

/**
 * Sankey of the window: transactions flow into protocols (by revenue), protocols into sectors, sectors into the
 * index, which is drawn narrower to read as shares of one whole.
 */
function layout(print: Print, registry: Protocol[], v0: number, v1: number) {
  const sectors = sectorsOf(print);
  const order = sectors.map(([s]) => s);
  const rev = (p: Protocol) => Number(print.window_revenue[p.id]) || 0;
  const protocols = registry.filter(p => p.id in print.window_revenue && order.includes(p.sector))
    .sort((a, b) => order.indexOf(a.sector) - order.indexOf(b.sector) || rev(b) - rev(a));
  const total = sum(protocols.map(rev));
  const bySector = Object.fromEntries(order.map(s => [s, sum(protocols.filter(p => p.sector === s).map(rev))]));
  const P = v1 - v0;

  // transactions: one bar split by revenue without gaps
  let v = v0;
  const tx: Span[] = protocols.map(p => { const h = total ? P * rev(p) / total : 0; const sp = { id: p.id, sector: p.sector, a: v, b: v + h }; v += h; return sp; });
  // protocols: one mark each, small gaps, a minimum height
  const pg = Math.min(1.5, P / protocols.length / 4), pmin = 1;
  const pfree = P - pg * (protocols.length - 1) - pmin * protocols.length;
  v = v0;
  const prot: Span[] = protocols.map(p => { const h = pmin + (total ? pfree * rev(p) / total : 0); const sp = { id: p.id, sector: p.sector, a: v, b: v + h }; v += h + pg; return sp; });
  // sectors: one block each, sized by revenue
  const sg = 6, smin = 2, sfree = P - sg * (order.length - 1) - smin * order.length;
  v = v0;
  const sect: Span[] = order.map(s => { const h = smin + (total ? sfree * bySector[s] / total : 0); const sp = { id: s, sector: s, a: v, b: v + h }; v += h + sg; return sp; });
  // index: the whole at 60% of the height, split by index
  const I = P * 0.6, i0 = v0 + (P - I) / 2;
  v = i0;
  const idx: Span[] = sectors.map(([s, val]) => { const h = I * val / 1e6; const sp = { id: s, sector: s, a: v, b: v + h }; v += h; return sp; });
  // where each protocol lands inside its sector block
  const inSector: Record<string, Span> = {};
  for (const s of sect) {
    let w = s.a;
    for (const p of protocols.filter(p => p.sector === s.id)) {
      const h = bySector[s.id] ? (s.b - s.a) * rev(p) / bySector[s.id] : 0;
      inSector[p.id] = { id: p.id, sector: s.id, a: w, b: w + h };
      w += h;
    }
  }
  return { sectors, protocols, total, tx, prot, sect, idx, inSector };
}

function Flow({ print, registry, width, txLabel }: { print: Print; registry: Protocol[]; width: number; txLabel: string }) {
  // the wide drawing needs about 0.2 of its width for the "APPS 31.35" label at 24px, so it starts at 900
  const across = width < 900;
  const phone = width < 520;
  const W = Math.max(280, width);
  const H = phone ? 392 : across ? 560 : 360;
  // stage positions along the flow, and the cross extent
  const [v0, v1] = across ? [12, W - 12] : [44, H - 52];
  const U = phone ? [74, 158, 244, 322] : across ? [104, 214, 338, 446] : [W * 0.17, W * 0.39, W * 0.62, W * 0.8];
  const thick = [6, 8, 12, 14];
  const L = layout(print, registry, v0, v1);
  const { sectors, protocols, total } = L;
  const heroIdx = L.idx.find(s => s.id === HERO);
  const heroMid = heroIdx ? (heroIdx.a + heroIdx.b) / 2 : (v0 + v1) / 2;

  const title = <title id="flow-title">Many payments become one index</title>;
  const desc = (
    <desc id="flow-desc">{`A public rule counts each protocol's revenue per day from its Solana transactions. Revenue of ${protocols.length} ${plural(protocols.length, "protocol", "protocols")} is summed into ${sectors.length} ${plural(sectors.length, "sector", "sectors")} over ${WINDOW} days. Each sector's share of the total is its index; ${HERO} is ${pp(print.index[HERO])}.`}</desc>
  );

  const rect = (key: string, u: number, k: number, sp: Span, fill: string, op: number, tip?: string) => {
    const [x, y, w, h] = across ? [sp.a, u, Math.max(sp.b - sp.a, 0.6), thick[k]] : [u, sp.a, thick[k], Math.max(sp.b - sp.a, 0.6)];
    return <rect key={key} x={f(x)} y={f(y)} width={f(w)} height={f(h)} fill={fill} fillOpacity={op}>{tip && <title>{tip}</title>}</rect>;
  };
  const ribbons: ReactNode[] = [], spines: ReactNode[] = [];
  const link = (key: string, k: number, a: Span, b: Span, mine: boolean, pulse: boolean) => {
    const u0 = U[k] + thick[k], u1 = U[k + 1];
    ribbons.push(<path key={key} d={band(u0, a.a, a.b, u1, b.a, b.b, across)} fill={mine ? OWN : INK} fillOpacity={mine ? 0.42 : 0.09} />);
    if (pulse) spines.push(
      <path key={`${key}-p`} d={spine(u0, (a.a + a.b) / 2, u1, (b.a + b.b) / 2, across)} className="flow-dash" stroke={mine ? "var(--accent-bright)" : INK} strokeOpacity={mine ? 0.95 : 0.4} />
    );
  };
  L.protocols.forEach((p, i) => link(`t-${p.id}`, 0, L.tx[i], L.prot[i], p.sector === HERO, i % 5 === 0 || p.sector === HERO));
  L.protocols.forEach((p, i) => link(`p-${p.id}`, 1, L.prot[i], L.inSector[p.id], p.sector === HERO, p.sector === HERO));
  L.sect.forEach((s, i) => link(`s-${s.id}`, 2, s, L.idx[i], s.id === HERO, s.id === HERO || i % 3 === 0));

  const nodes = [
    rect("tx", U[0], 0, { id: "tx", sector: "", a: v0, b: v1 }, INK, 0.55),
    ...L.prot.map((sp, i) => rect(sp.id, U[1], 1, sp, sp.sector === HERO ? OWN : INK, sp.sector === HERO ? 1 : 0.5, `${displayName(L.protocols[i])}, ${sp.sector}`)),
    ...L.sect.map(sp => rect(sp.id, U[2], 2, sp, sp.id === HERO ? OWN : INK, sp.id === HERO ? 1 : 0.62, `${sp.id} ${pp(print.index[sp.id])}`)),
    ...L.idx.map((sp, i) => rect(`i-${sp.id}`, U[3], 3, sp, sp.id === HERO ? OWN : INK, sp.id === HERO ? 1 : 0.3 + 0.4 * (i % 2))),
  ];

  // drifting dots: the transactions before the rule counts them
  const dots: ReactNode[] = [];
  const cols = phone ? 20 : across ? 26 : 14, rows = phone ? 3 : across ? 5 : 22;
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < cols; i++) {
      const h1 = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, f1 = h1 - Math.floor(h1);
      const u = phone ? 32 + (j / (rows - 1)) * 30 : across ? 34 + (j / (rows - 1)) * 56 : 10 + (i / (cols - 1)) * (U[0] - 24);
      const c = across ? v0 + 6 + (i / (cols - 1)) * (v1 - v0 - 12) : v0 + 4 + (j / (rows - 1)) * (v1 - v0 - 8);
      const [x, y] = across ? [c, u] : [u, c];
      const progress = across ? j / (rows - 1) : i / (cols - 1);
      dots.push(<circle key={`${i}-${j}`} cx={f(x)} cy={f(y)} r={f(1 + f1 * 1.1)} className="diff-dot" fill={f1 > 0.92 ? OWN : INK}
        style={vars({ "--op-hi": f(0.4 + progress * 0.4) })} />);
    }
  }

  const halo = "flow-halo";
  const word = { fontFamily: MONO, fontSize: 11, fontWeight: 600, letterSpacing: "0.08em" };
  const strong = { fill: INK, fontSize: 13, fontWeight: 500, className: halo };

  if (across) {
    const mid = W / 2;
    return (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby="flow-title flow-desc">
        {title}{desc}
        <g>{dots}</g>
        {ribbons}{spines}{nodes}
        {t("tx", mid, phone ? 18 : 22, `${txLabel} in ${WINDOW} days`, strong)}
        {t("prot", mid, U[1] + (phone ? 24 : 28), `${protocols.length} ${plural(protocols.length, "protocol", "protocols")} · ${int(print.rows)} ${plural(print.rows, "revenue record", "revenue records")}`, strong)}
        {t("sect", mid, U[2] + (phone ? 28 : 34), `${sectors.length} ${plural(sectors.length, "sector", "sectors")} · ${millions(total)} in ${WINDOW} days`, strong)}
        {t("count", W - 12, (U[0] + U[1]) / 2 + 4, "COUNT", { ...word, textAnchor: "end", className: halo })}
        {t("sum", W - 12, (U[1] + U[2]) / 2 + (phone ? 14 : 20), "SUM", { ...word, textAnchor: "end", className: halo })}
        {t("share", W - 12, (U[2] + U[3]) / 2 + (phone ? 12 : 16), "SHARE", { ...word, fill: OWN, textAnchor: "end", className: halo })}
        {t("hero", heroMid, U[3] + (phone ? 40 : 48), `${HERO} ${pp(print.index[HERO])}`, { fill: "var(--accent-bright)", fontFamily: MONO, fontSize: phone ? 20 : 22, fontWeight: 600 })}
        {t("hero-sub", heroMid, U[3] + (phone ? 58 : 70), "its share of the total", { fontSize: 12 })}
      </svg>
    );
  }

  const top = 22, cap = H - 30;
  const stage = (k: number) => U[k] + thick[k] / 2;
  const between = (k: number) => (U[k] + thick[k] + U[k + 1]) / 2;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby="flow-title flow-desc">
      {title}{desc}
      <g>{dots}</g>
      {ribbons}{spines}{nodes}
      {t("st0", U[0] / 2, top, "Transactions", { fontWeight: 500, fill: INK })}
      {t("st1", stage(1), top, "Protocols", { fontWeight: 500, fill: INK })}
      {t("st2", stage(2), top, "Sectors", { fontWeight: 500, fill: INK })}
      {t("st3", stage(3), top, "Index", { fontWeight: 500, fill: INK })}
      {t("count", between(0), top, "COUNT", word)}
      {t("sum", between(1), top, "SUM", word)}
      {t("share", between(2), top, "SHARE", { ...word, fill: OWN })}
      {L.sect.filter(s => s.b - s.a >= 13).map(s => t(`l-${s.id}`, U[2] + thick[2] + 8, (s.a + s.b) / 2 + 4, `${s.id} ${pp(print.index[s.id])}`,
        { fill: s.id === HERO ? "var(--accent-bright)" : INK, fontFamily: MONO, fontSize: 11, fontWeight: 600, textAnchor: "start", className: halo }))}
      {t("hero", U[3] + thick[3] + 20, heroMid - 2, `${HERO} ${pp(print.index[HERO])}`, { fill: "var(--accent-bright)", fontFamily: MONO, fontSize: 24, fontWeight: 600, textAnchor: "start" })}
      {t("hero-sub", U[3] + thick[3] + 20, heroMid + 20, "its share of the total", { fontSize: 13, textAnchor: "start" })}
      {t("tx", U[0] / 2, cap, txLabel, { fill: INK, fontSize: 13, fontWeight: 500 })}
      {t("tx-days", U[0] / 2, cap + 16, `in ${WINDOW} days`)}
      {t("c1a", stage(1), cap, `${protocols.length} ${plural(protocols.length, "protocol", "protocols")}`, { fill: INK, fontSize: 13, fontWeight: 500 })}
      {t("c1b", stage(1), cap + 16, `${int(print.rows)} ${plural(print.rows, "revenue record", "revenue records")}`)}
      {t("c2a", stage(2), cap, `${sectors.length} ${plural(sectors.length, "sector", "sectors")}`, { fill: INK, fontSize: 13, fontWeight: 500 })}
      {t("c2b", stage(2), cap + 16, `${millions(total)} in ${WINDOW} days`)}
      {t("c3a", stage(3) + 40, cap, "one number per sector", { fill: INK, fontSize: 13, fontWeight: 500 })}
      {t("c3b", stage(3) + 40, cap + 16, "published once a day")}
    </svg>
  );
}

function Worked({ print, registry }: { print: Print; registry: Protocol[] }) {
  const bySector = revenueBySector(print, registry);
  const total = sum(Object.values(bySector).flat().map(p => p.revenue)), mine = sum((bySector[HERO] ?? []).map(p => p.revenue));
  const share = total > 0 ? (100 * mine / total).toFixed(2) : "0.00";
  const perMillion = total > 0 ? (100 / (total / 1e6)).toFixed(1) : "0.0";
  return (
    <>
      <p className="worked">{`${HERO}: ${millions(mine)} ÷ ${millions(total)} = ${share}\u00a0pp`}</p>
      <p className="worked-note">{`Every $1M that shifts into ${HERO} moves the index roughly +${perMillion} pp. Measured over ${WINDOW} days to ${print.data_day}, counting fees paid on chain and no token emissions.`}</p>
    </>
  );
}

/** Transactions behind the window: the sum of `tx_count` over its daily records, once they arrive. */
function useTxLabel(print: Print | undefined, loadRows: (day: string) => Promise<Row[]>) {
  const [label, setLabel] = useState("Transactions");
  useEffect(() => {
    if (!print) return;
    let live = true;
    Promise.all(Array.from({ length: WINDOW }, (_, i) => loadRows(addDays(print.data_day, -i))))
      .then(days => {
        if (!live) return;
        const totalTx = sum(days.flat().map(r => r.tx_count ?? 0));
        setLabel(totalTx >= 1e6 ? `${(totalTx / 1e6).toFixed(1)}M transactions` : `${int(totalTx)} ${plural(totalTx, "transaction", "transactions")}`);
      })
      .catch(() => {});
    return () => { live = false; };
  }, [print, loadRows]);
  return label;
}

export function Calc({ data, loadRows = rowsOf }: { data: Loaded<Board>; loadRows?: (day: string) => Promise<Row[]> }) {
  const flowRef = useRef<HTMLDivElement>(null);
  const width = useWidth(flowRef);
  const txLabel = useTxLabel(data.status === "ready" ? data.data[0] : undefined, loadRows);
  const [paused, setPaused] = useState(false);
  // stop the dashes off-screen: stroke-dashoffset repaints the SVG every frame. A data attribute, so React's className leaves it alone.
  useEffect(() => {
    const el = flowRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => { el.dataset.offscreen = e.isIntersecting ? "" : "true"; });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  const lost = data.status === "error" && <Fail message={data.message} />;
  return (
    <section id="calc">
      <div className="wrap">
        <div className="section-head">
          <h2>An index is one sector's share of revenue</h2>
        </div>
        <div className="filter-canvas">
          <div className={`diagram${paused ? " paused" : ""}`} id="flow" ref={flowRef}>
            {data.status === "loading" && <span className="skel" style={{ height: 240, width: "100%" }}></span>}
            {lost}
            {data.status === "ready" && width > 0 && <Flow print={data.data[0]} registry={data.data[1]} width={width} txLabel={txLabel} />}
          </div>
          {data.status === "ready" && (
            <button
              type="button"
              className="motion-toggle"
              aria-pressed={paused}
              aria-label={paused ? "Play flow animation" : "Pause flow animation"}
              onClick={() => setPaused(!paused)}
            >
              {paused ? "Play flow" : "Pause flow"}
            </button>
          )}
        </div>
        <div id="worked" className="worked-bar">
          {data.status === "loading" && <p className="muted" style={{ margin: 0 }}>Loading the daily index.</p>}
          {data.status === "ready" && <Worked print={data.data[0]} registry={data.data[1]} />}
        </div>
      </div>
    </section>
  );
}
