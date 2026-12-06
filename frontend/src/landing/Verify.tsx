import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { HERO, WINDOW } from "../config";
import { Fail } from "../components/Fail";
import { useWidth } from "../components/LineChart";
import { SectorIcon } from "../components/SectorIcon";
import { displayName, jsonl, rowsOf, type Board, type Loaded, type Print, type Protocol, type Row, type Tx } from "../lib/data";
import { addDays, amount, compact, int, plural, short, sum, truncateGraphemes, usd } from "../lib/format";

const SYMBOLS: Record<string, string> = { So11111111111111111111111111111111111111112: "SOL", EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "USDC" };

type Loaders = { loadRows?: (day: string) => Promise<Row[]>; loadTxs?: (path: string) => Promise<Tx[]> };

// The protocol's daily revenue ranked against peer protocols in the same sector
function ShareVisual({ protocol, day, dayRows, registry }: { protocol: Protocol; day: string; dayRows: Row[]; registry: Protocol[] }) {
  const sectorIds = new Set(registry.filter(p => p.sector === protocol.sector).map(p => p.id));
  const peerRows = dayRows.filter(r => !r.missing && sectorIds.has(r.protocol))
    .map(r => {
      const reg = registry.find(p => p.id === r.protocol);
      return { id: r.protocol, name: reg ? displayName(reg) : r.protocol, rev: Number(r.revenue_usd) || 0 };
    })
    .sort((a, b) => b.rev - a.rev);
  const sectorTotal = sum(peerRows.map(p => p.rev));
  const topPeers = peerRows.slice(0, 5);
  if (!topPeers.some(p => p.id === protocol.id) && peerRows.some(p => p.id === protocol.id)) {
    topPeers[topPeers.length - 1] = peerRows.find(p => p.id === protocol.id)!;
  }
  const box = useRef<HTMLDivElement>(null);
  const W = useWidth(box); // one SVG unit is one CSS pixel, so the labels keep their size on a phone
  if (!topPeers.length) return null;
  const maxRev = Math.max(1, ...topPeers.map(p => p.rev));
  const shareOf = (rev: number) => (sectorTotal > 0 ? `${(100 * rev / sectorTotal).toFixed(0)}%` : "0%");
  const narrow = W < 380;
  const BAR_X = 132;
  const VALUE_W = 122;
  const maxChars = 16;
  const rowH = narrow ? 36 : 26;
  const svgH = Math.max(82, topPeers.length * rowH);
  return (
    <div className="share-visual" ref={box}>
      <p className="tx-head">{`${protocol.sector} revenue breakdown on ${day} (${compact(sectorTotal)} total)`}</p>
      {W > 0 && (
        <svg width={W} height={svgH} viewBox={`0 0 ${W} ${svgH}`} role="img"
          aria-label={`${protocol.sector} revenue on ${day}: ${topPeers.map(p => `${p.name} ${compact(p.rev)}, ${shareOf(p.rev)}`).join("; ")}`}>
          {topPeers.map((p, i) => {
            const y = i * rowH, mineRow = p.id === protocol.id;
            if (narrow) {
              const bw = Math.max(4, Math.round((W - 2) * p.rev / maxRev));
              return (
                <Fragment key={p.id}>
                  <text x={0} y={y + 12} fill={mineRow ? "var(--ink)" : "var(--muted)"} fontFamily="var(--mono)" fontSize={12} fontWeight={mineRow ? 600 : 400}>
                    <title>{p.name}</title>
                    {truncateGraphemes(p.name, 20)}
                  </text>
                  <text x={W - 2} y={y + 12} textAnchor="end" fill={mineRow ? "var(--accent-bright)" : "var(--muted)"} fontFamily="var(--mono)" fontSize={12} fontWeight={mineRow ? 600 : 400}>
                    {`${compact(p.rev)} (${shareOf(p.rev)})`}
                  </text>
                  <rect x={0} y={y + 18} width={bw} height={8} rx={1.5} fill={mineRow ? "var(--accent)" : "var(--rule-strong)"} />
                </Fragment>
              );
            }
            const avail = Math.max(12, W - BAR_X - VALUE_W - 10);
            const bw = Math.max(4, Math.round(avail * p.rev / maxRev));
            return (
              <Fragment key={p.id}>
                <text x={0} y={y + 12} fill={mineRow ? "var(--ink)" : "var(--muted)"} fontFamily="var(--mono)" fontSize={12} fontWeight={mineRow ? 600 : 400}>
                  <title>{p.name}</title>
                  {truncateGraphemes(p.name, maxChars)}
                </text>
                <rect x={BAR_X} y={y + 2} width={bw} height={12} rx={1.5} fill={mineRow ? "var(--accent)" : "var(--rule-strong)"} />
                <text x={W - 2} y={y + 12} textAnchor="end" fill={mineRow ? "var(--accent-bright)" : "var(--muted)"} fontFamily="var(--mono)" fontSize={12} fontWeight={mineRow ? 600 : 400}>
                  {`${compact(p.rev)} (${shareOf(p.rev)})`}
                </text>
              </Fragment>
            );
          })}
        </svg>
      )}
    </div>
  );
}

function TxTable({ list, row, file }: { list: Tx[]; row: Row; file: string }) {
  const decimals = new Map(row.assets.map(a => [a.mint, a.decimals]));
  const preview = list.slice(0, 6);
  return (
    <>
      <p className="tx-head">Sample transactions</p>
      {preview.length ? (
        <>
          <div className="list">
            <table>
              <thead>
                <tr>{["Signature", "Asset", "Native amount"].map((t, i) => <th key={t} scope="col" className={i === 2 ? "num" : ""}>{t}</th>)}</tr>
              </thead>
              <tbody>
                {preview.map(([sig, mint, raw], i) => (
                  <tr key={i}>
                    <td><a className="hash" href={`https://explorer.solana.com/tx/${encodeURIComponent(sig)}`} target="_blank" rel="noopener" title={sig}>{short(sig)}</a></td>
                    <td title={mint} className="mono">{SYMBOLS[mint] ?? short(mint)}</td>
                    <td className="num hash" title={`${raw} base units`}>{amount(raw, decimals.get(mint))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="tx-foot">
            <span>{`Showing ${preview.length} of ${int(row.tx_count)} ${plural(row.tx_count, "transaction", "transactions")}`}</span>
            <a href={file} target="_blank" rel="noopener">Open raw JSONL</a>
          </p>
        </>
      ) : (
        <p className="muted">No transaction entries published for this record.</p>
      )}
    </>
  );
}

type View = { row: ReactNode; txs: ReactNode; busy: boolean };

/** The revenue record of one protocol and day, and the transactions behind it. */
function useRecord(print: Print | null, registry: Protocol[], protocol: Protocol | undefined, day: string, loadRows: (day: string) => Promise<Row[]>, loadTxs: (path: string) => Promise<Tx[]>) {
  const [view, setView] = useState<View>({ row: <p className="muted">Loading the revenue records.</p>, txs: null, busy: true });
  const hasLoaded = useRef(false);
  const turn = useRef(0); // a response that arrives after a newer choice is dropped
  useEffect(() => {
    if (!print) return;
    const mine = ++turn.current;
    const current = () => mine === turn.current;
    const set = (v: View) => { if (current()) setView(v); };
    if (hasLoaded.current) {
      // Keep the previous record visible while the next loads so the block does not collapse and jump.
      setView(prev => ({ ...prev, busy: true }));
    } else {
      set({ row: <p className="muted">Loading the revenue record.</p>, txs: null, busy: true });
    }
    if (!protocol) {
      hasLoaded.current = true;
      return set({ row: <p>No protocol is registered in this sector.</p>, txs: null, busy: false });
    }
    (async () => {
      let dayRows: Row[], row: Row | undefined;
      try {
        dayRows = await loadRows(day);
        row = dayRows.find(r => r.protocol === protocol.id);
      } catch (e) {
        hasLoaded.current = true;
        return set({ row: <Fail message={`The revenue records of ${day} could not be loaded.`} />, txs: null, busy: false });
      }
      if (!row) {
        hasLoaded.current = true;
        return set({ row: <p>{`No revenue record is published for ${displayName(protocol)} on ${day}.`}</p>, txs: null, busy: false });
      }

      const record = (
        <>
          <dl>
            <div><dt><SectorIcon sector={protocol.sector} />{" "}Revenue</dt><dd className="big">{row.missing ? "missing" : usd(row.revenue_usd)}</dd></div>
            {!row.missing && <div><dt>Transactions</dt><dd>{int(row.tx_count)}</dd></div>}
          </dl>
          {!row.missing && <ShareVisual protocol={protocol} day={day} dayRows={dayRows} registry={registry} />}
        </>
      );
      if (row.missing) {
        hasLoaded.current = true;
        return set({ row: record, txs: null, busy: false });
      }

      const file = `/data/${day}/tx/${protocol.id}.jsonl`;
      if (!hasLoaded.current) {
        set({ row: record, txs: <p className="muted">Loading the transaction list.</p>, busy: true });
      } else {
        setView(prev => (current() ? { row: record, txs: prev.txs, busy: true } : prev));
      }
      let list: Tx[];
      try {
        list = await loadTxs(file);
      } catch (e) {
        hasLoaded.current = true;
        return set({ row: record, txs: <Fail message={`The transaction list could not be loaded.`} />, busy: false });
      }
      hasLoaded.current = true;
      set({ row: record, txs: <TxTable list={list} row={row} file={file} />, busy: false });
    })();
  }, [print, registry, protocol, day, loadRows, loadTxs]);
  return view;
}

const byRevenue = (print: Print) => (a: Protocol, b: Protocol) =>
  (Number(print.window_revenue[b.id]) || 0) - (Number(print.window_revenue[a.id]) || 0);

// Monospace audit receipt drill-down. The selects are enabled as soon as the daily index arrives,
// whatever the scroll position: a disabled select is skipped by the Tab key.
export function Verify({ data, loadRows = rowsOf, loadTxs = jsonl<Tx> }: { data: Loaded<Board> } & Loaders) {
  const ready = data.status === "ready";
  const print = ready ? data.data[0] : null, registry = ready ? data.data[1] : [];
  const [sector, setSector] = useState(HERO);
  const [protocolId, setProtocolId] = useState<string | null>(null);
  const [day, setDay] = useState<string | null>(null);
  const protocols = print ? registry.filter(p => p.sector === sector).sort(byRevenue(print)) : [];
  const days = print ? Array.from({ length: WINDOW }, (_, i) => addDays(print.data_day, -i)) : [];
  const protocol = protocols.find(p => p.id === protocolId) ?? protocols[0];
  const shownDay = day ?? days[0];
  const view = useRecord(print, registry, protocol, shownDay, loadRows, loadTxs);
  const failed = data.status === "error";

  return (
    <section id="verify">
      <div className="wrap">
        <div className="section-head">
          <h2>Verify any revenue record to the transaction</h2>
          <p className="muted">{`Choose a sector, protocol, and day from the last ${WINDOW} days to inspect its revenue record and raw transactions.`}</p>
        </div>
        <div className="receipt">
          <div className="picks">
            <label>Sector <select id="s-sector" disabled={!print} value={print ? sector : ""} onChange={e => { setSector(e.target.value); setProtocolId(null); }}>
              {print && Object.keys(print.index).map(s => <option key={s}>{s}</option>)}
            </select></label>
            <label>Protocol <select id="s-protocol" disabled={!print} value={protocol?.id ?? ""} onChange={e => setProtocolId(e.target.value)}>
              {protocols.map(p => <option key={p.id} value={p.id}>{displayName(p)}</option>)}
            </select></label>
            <label>Day (UTC) <select id="s-day" disabled={!print} value={shownDay ?? ""} onChange={e => setDay(e.target.value)}>
              {days.map(d => <option key={d}>{d}</option>)}
            </select></label>
          </div>
          <div className={`receipt-body${view.busy && !failed ? " is-busy" : ""}`} data-ui>
            <div id="row" className="row" aria-live="polite" aria-busy={view.busy && !failed}>
              {failed ? <Fail message={data.message} /> : view.row}
            </div>
            <div id="txs" className="tx-pane" aria-busy={view.busy && !failed}>{failed ? null : view.txs}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
