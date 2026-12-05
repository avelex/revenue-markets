import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { DAY, HERO, WINDOW } from "../config";
import { Fail } from "../components/Fail";
import { useWidth } from "../components/LineChart";
import { displayName, revenueBySector, rowsOf, sectorsOf, type Board, type Loaded, type Print, type Protocol, type Row } from "../lib/data";
import { addDays, int, millions, plural, pp, sum } from "../lib/format";

const INK = "var(--ink)", MUTED = "var(--muted)", OWN = "var(--accent)", PAPER = "var(--ground)", OWN_INK = "var(--accent-ink)";
const MONO = "var(--mono)";

type TextAttrs = { fill?: string; fontSize?: number; fontWeight?: number; fontFamily?: string; letterSpacing?: string };
const t = (key: string, x: number, y: number, s: ReactNode, a: TextAttrs = {}) => (
  <text key={key} x={x} y={y} fill={MUTED} fontSize={12} textAnchor="middle" {...a}>{s}</text>
);
const head = (id: string, c: string) => (
  <marker id={id} markerWidth={8} markerHeight={6} refX={7} refY={3} orient="auto"><polygon points="0 0, 8 3, 0 6" fill={c} /></marker>
);
const vars = (v: Record<string, string>) => v as CSSProperties;

// Many payments become one index: a four-stage fan-in diagram
function Flow({ print, registry, width, txLabel }: { print: Print; registry: Protocol[]; width: number; txLabel: string }) {
  const sectors = sectorsOf(print);
  const order = sectors.map(([s]) => s);
  const protocols = registry.filter(p => p.id in print.window_revenue).sort((a, b) => order.indexOf(a.sector) - order.indexOf(b.sector));
  const total = sum(protocols.map(p => Number(print.window_revenue[p.id])));
  const title = <title id="flow-title">Many payments become one index</title>;
  const desc = (
    <desc id="flow-desc">{`A public rule counts each protocol's revenue per day from its Solana transactions. Revenue of ${protocols.length} ${plural(protocols.length, "protocol", "protocols")} is summed into ${sectors.length} ${plural(sectors.length, "sector", "sectors")} over ${WINDOW} days. Each sector's share of the total is its index; ${HERO} is ${pp(print.index[HERO])}.`}</desc>
  );

  if (width < 820) {
    // Compact vertical 4-stage flow. The wide drawing is 1032 units across, so below about 820px its labels shrink under 9px.
    const W = 342, H = 374, cx = 171;
    const vArrow = (y1: number, y2: number, label: string, c = MUTED) => [
      <line key={`${label}-l`} x1={cx} y1={y1} x2={cx} y2={y2 - 2} stroke={c} strokeWidth={1.5} markerEnd={`url(#flow-arrow-v${c === OWN ? "-own" : ""})`} />,
      <rect key={`${label}-r`} x={cx + 10} y={(y1 + y2) / 2 - 8} width={52} height={16} rx={2} fill={PAPER} />,
      t(`${label}-t`, cx + 36, (y1 + y2) / 2 + 4, label, { fill: c, fontFamily: MONO, fontSize: 10.5, fontWeight: 600, letterSpacing: "0.06em" }),
    ];
    const dots: ReactNode[] = [];
    for (let j = 0; j < 6; j++) {
      for (let i = 0; i < 24; i++) {
        const h1 = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, f1 = h1 - Math.floor(h1);
        const h2 = Math.sin(i * 39.346 + j * 11.135) * 24634.6345, f2 = h2 - Math.floor(h2);
        dots.push(<circle key={`${i}-${j}`} cx={(28 + 12.4 * i).toFixed(1)} cy={(16 + 7.5 * j).toFixed(1)} r={(1 + f1 * 1.1).toFixed(1)}
          className="diff-dot" fill={f1 > 0.9 ? OWN : INK}
          style={vars({ "--dx": `${((f1 - 0.5) * 6).toFixed(1)}px`, "--dy": `${((f2 - 0.5) * 6).toFixed(1)}px`, "--drift": "2px",
            "--dur": `${(3.2 + f2 * 2.4).toFixed(2)}s`, "--delay": `${(-(f1 * 3.8)).toFixed(2)}s`, "--op-lo": "0.14", "--op-mid": "0.42", "--op-hi": "0.78" })} />);
      }
    }
    const squares = protocols.slice(0, 48).map((p, i) => (
      <rect key={p.id} x={24 + 18.5 * (i % 16)} y={102 + 13 * Math.floor(i / 16)} width={12} height={9} rx={1.5}
        fill={p.sector === HERO ? OWN : INK} fillOpacity={p.sector === HERO ? 0.94 : 0.22} />
    ));
    let sx = 24;
    const bar = sectors.flatMap(([s, v]) => {
      const bw = 294 * v / 1e6, left = sx, mine = s === HERO;
      sx += bw;
      return [
        <rect key={`${s}-r`} x={left} y={196} width={Math.max(bw - 1, 1)} height={28} rx={1} fill={mine ? OWN : INK} fillOpacity={mine ? 0.94 : 0.18} />,
        ...(bw >= 44 ? [t(`${s}-t`, left + bw / 2, 214, s, { fill: mine ? OWN_INK : INK, fontFamily: MONO, fontSize: 10.5, fontWeight: 600 })] : []),
      ];
    });
    return (
      <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" style={{ maxWidth: 420, marginInline: "auto" }} aria-labelledby="flow-title flow-desc">
        {title}
        {desc}
        <defs>{head("flow-arrow-v", MUTED)}{head("flow-arrow-v-own", OWN)}</defs>
        <g fill={INK}>{dots}</g>
        {t("tx", cx, 70, `${txLabel} in ${WINDOW} days`, { fill: INK, fontSize: 12.5, fontWeight: 500 })}
        {vArrow(76, 98, "COUNT")}
        {squares}
        {t("protocols", cx, 156, `${protocols.length} ${plural(protocols.length, "protocol", "protocols")} · ${int(print.rows)} ${plural(print.rows, "revenue record", "revenue records")}`, { fill: INK, fontSize: 12.5, fontWeight: 500 })}
        {vArrow(164, 190, "SUM")}
        {bar}
        {t("sectors", cx, 242, `${sectors.length} ${plural(sectors.length, "sector", "sectors")} · ${millions(total)} in ${WINDOW} days`, { fill: INK, fontSize: 12.5, fontWeight: 500 })}
        {vArrow(250, 282, "SHARE", OWN)}
        <rect x={42} y={288} width={258} height={64} rx={2} fill="var(--accent-surface)" stroke={OWN} strokeWidth={1.5} />
        {t("hero", cx, 316, `${HERO} ${pp(print.index[HERO])}`, { fill: "var(--accent-bright)", fontFamily: MONO, fontSize: 20, fontWeight: 600 })}
        {t("share", cx, 338, "its share of the total · published daily", { fontSize: 12 })}
      </svg>
    );
  }

  const arrow = (x1: number, x2: number, y: number, label: string, c = MUTED) => [
    <line key={`${label}-l`} x1={x1} y1={y} x2={x2 - 2} y2={y} stroke={c} strokeWidth={1.5} markerEnd={`url(#flow-arrow${c === OWN ? "-own" : ""})`} />,
    <rect key={`${label}-r`} x={(x1 + x2) / 2 - 26} y={y - 24} width={52} height={16} rx={2} fill={PAPER} />,
    t(`${label}-t`, (x1 + x2) / 2, y - 12, label, { fill: c, fontFamily: MONO, fontSize: 11, fontWeight: 600, letterSpacing: "0.06em" }),
  ];
  const caption = (cx: number, a: string, b: string) => [
    t(`${cx}-a`, cx, 244, a, { fill: INK, fontSize: 13, fontWeight: 500 }),
    t(`${cx}-b`, cx, 260, b),
  ];

  const dots: ReactNode[] = [];
  for (let j = 0; j < 16; j++) {
    for (let i = 0; i < 20; i++) {
      const h1 = Math.sin(i * 12.9898 + j * 78.233) * 43758.5453, f1 = h1 - Math.floor(h1);
      const h2 = Math.sin(i * 39.346 + j * 11.135) * 24634.6345, f2 = h2 - Math.floor(h2);
      const progress = i / 19;
      const amp = (1 - progress * 0.65) * 9;
      const dx = ((f1 - 0.5) * 2 * amp).toFixed(1), dy = ((f2 - 0.5) * 2 * amp).toFixed(1);
      const drift = (1.5 + progress * 3).toFixed(1);
      const animated = (i + j) % 2 === 0;
      dots.push(<circle key={`${i}-${j}`} cx={(18 + 11 * i).toFixed(1)} cy={(58 + 11 * j).toFixed(1)} r={(1.1 + f1 * 1.15).toFixed(1)}
        className={animated ? "diff-dot" : undefined} fill={(f1 > 0.91 && progress > 0.55) ? OWN : INK}
        fillOpacity={animated ? undefined : Number((0.18 + f1 * 0.28).toFixed(2))}
        style={animated ? vars({ "--dx": `${dx}px`, "--dy": `${dy}px`, "--drift": `${drift}px`, "--dur": `${(3.2 + f2 * 2.4).toFixed(2)}s`,
          "--delay": `${(-(f1 * 4.2 + progress * 1.6)).toFixed(2)}s`, "--op-lo": (0.12 + f2 * 0.16).toFixed(2),
          "--op-hi": (0.55 + progress * 0.32).toFixed(2) }) : undefined} />);
    }
  }

  const squares = protocols.slice(0, 64).map((p, i) => (
    <rect key={p.id} x={300 + 20 * (i % 8)} y={61 + 20 * Math.floor(i / 8)} width={14} height={14} rx={1.5}
      fill={p.sector === HERO ? OWN : INK} fillOpacity={p.sector === HERO ? 0.94 : 0.22}>
      <title>{`${displayName(p)}, ${p.sector}`}</title>
    </rect>
  ));
  let y = 56, heroY = 140;
  const stack = sectors.flatMap(([s, v]) => {
    const h = 168 * v / 1e6, top = y, mine = s === HERO;
    y += h;
    if (mine) heroY = Math.min(180, Math.max(100, top + h / 2));
    return [
      <rect key={`${s}-r`} x={580} y={top} width={120} height={Math.max(h - 1, 0.8)} rx={1} fill={mine ? OWN : INK} fillOpacity={mine ? 0.94 : 0.16}>
        <title>{`${s} ${pp(v)}`}</title>
      </rect>,
      ...(h >= 15 ? [t(`${s}-t`, 640, top + h / 2 + 4, s, { fill: mine ? OWN_INK : INK, fontFamily: MONO, fontSize: 11, fontWeight: 600 })] : []),
    ];
  });

  const pulse = (x1: number, x2: number, y: number, delay: number, c = MUTED) => (
    <circle key={`pulse-${x1}`} cx={x1} cy={y} r={2.6} fill={c} className="flow-pulse" style={vars({ "--travel": `${x2 - x1 - 6}px`, "--pdelay": `${delay}s` })} />
  );

  return (
    <svg width={1032} height={268} viewBox="0 0 1032 268" role="img" aria-labelledby="flow-title flow-desc">
      {title}
      {desc}
      <defs>{head("flow-arrow", MUTED)}{head("flow-arrow-own", OWN)}</defs>
      {([[126, "Transactions"], [378, "Protocols"], [640, "Sectors"], [906, "Index"]] as const).map(([cx, s]) => t(s, cx, 32, s, { fontWeight: 500 }))}
      {arrow(236, 296, 140, "COUNT")}{arrow(460, 580, 140, "SUM")}{arrow(700, 808, heroY, "SHARE", OWN)}
      {pulse(236, 296, 140, 0, MUTED)}{pulse(460, 580, 140, 0.9, MUTED)}{pulse(700, 808, heroY, 1.8, OWN)}
      <g fill={INK}>{dots}</g>
      {squares}
      {stack}
      <rect x={808} y={heroY - 44} width={196} height={88} rx={2} fill="var(--accent-surface)" stroke={OWN} strokeWidth={1.5} />
      {t("hero", 906, heroY - 4, `${HERO} ${pp(print.index[HERO])}`, { fill: "var(--accent-bright)", fontFamily: MONO, fontSize: 22, fontWeight: 600 })}
      {t("share", 906, heroY + 20, "its share of the total", { fontSize: 13 })}
      {t("tx", 126, 244, txLabel, { fill: INK, fontSize: 13, fontWeight: 500 })}
      {t("tx-days", 126, 260, `in ${WINDOW} days`)}
      {caption(378, `${protocols.length} ${plural(protocols.length, "protocol", "protocols")}`, `${int(print.rows)} ${plural(print.rows, "revenue record", "revenue records")}`)}
      {caption(640, `${sectors.length} ${plural(sectors.length, "sector", "sectors")}`, `${millions(total)} in ${WINDOW} days`)}
      {caption(906, "one number per sector", "published once a day")}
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
      <p className="worked">{`${HERO}: ${millions(mine)} ÷ ${millions(total)} = ${share}`}</p>
      <p className="worked-note">{`Every $1M that shifts into ${HERO} moves the index roughly +${perMillion} pp. Measured over ${WINDOW} days to ${print.data_day}, with zero token emissions or unlock noise.`}</p>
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
  const lost = data.status === "error" && <Fail message={`The daily index of ${DAY} could not be loaded (${data.message}).`} />;
  return (
    <section id="calc" className="surface">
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
            <button type="button" className="motion-toggle" onClick={() => setPaused(!paused)}>
              <span className="btn-labels">
                <span data-hidden={paused ? "" : undefined} aria-hidden={paused || undefined}>Pause animation</span>
                <span data-hidden={!paused ? "" : undefined} aria-hidden={!paused || undefined}>Play animation</span>
              </span>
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
