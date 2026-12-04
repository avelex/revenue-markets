import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { HERO, WINDOW } from "../config";
import { Fail } from "../components/Fail";
import { useWidth } from "../components/LineChart";
import { SectorIcon } from "../components/SectorIcon";
import { jsonl, rowsOf, type Board, type Loaded, type Print, type Protocol, type Row, type Tx } from "../lib/data";
import { addDays, amount, compact, int, short, sum, usd } from "../lib/format";

const SYMBOLS: Record<string, string> = { So11111111111111111111111111111111111111112: "SOL", EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v: "USDC" };

type Loaders = { loadRows?: (day: string) => Promise<Row[]>; loadTxs?: (path: string) => Promise<Tx[]> };

// The protocol's daily revenue ranked against peer protocols in the same sector
function ShareVisual({ protocol, day, dayRows, registry }: { protocol: Protocol; day: string; dayRows: Row[]; registry: Protocol[] }) {
  const sectorIds = new Set(registry.filter(p => p.sector === protocol.sector).map(p => p.id));
  const peerRows = dayRows.filter(r => !r.missing && sectorIds.has(r.protocol))
    .map(r => ({ id: r.protocol, name: registry.find(p => p.id === r.protocol)?.name ?? r.protocol, rev: Number(r.revenue_usd) || 0 }))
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
  const BAR_X = 132, VALUE_W = 104; // name column, and room for a value such as "$149.9K (24%)"
  return (
    <div className="share-visual" ref={box}>
      <p className="tx-head">{`${protocol.sector} revenue breakdown on ${day} (${compact(sectorTotal)} total)`}</p>
      {W > 0 && (
        <svg viewBox={`0 0 ${W} ${Math.max(82, topPeers.length * 26)}`} role="img"
          aria-label={`${protocol.sector} revenue on ${day}: ${topPeers.map(p => `${p.name} ${compact(p.rev)}, ${shareOf(p.rev)}`).join("; ")}`}>
          {topPeers.map((p, i) => {
            const y = i * 26, bw = Math.max(4, Math.round((W - BAR_X - VALUE_W) * p.rev / maxRev)), mineRow = p.id === protocol.id;
            return (
              <Fragment key={p.id}>
                <text x={0} y={y + 12} fill={mineRow ? "var(--ink)" : "var(--muted)"} fontFamily="var(--mono)" fontSize={12} fontWeight={mineRow ? 600 : 400}>
                  <title>{p.name}</title>
                  {p.name.length > 16 ? `${p.name.slice(0, 15)}…` : p.name}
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
              <colgroup>
                <col style={{ width: "36%" }} />
                <col style={{ width: "18%" }} />
                <col style={{ width: "46%" }} />
              </colgroup>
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
            <span>{`Showing ${preview.length} of ${int(row.tx_count)} transactions`}</span>
            <a href={file} target="_blank" rel="noopener">Open raw JSONL</a>
          </p>
        </>
      ) : (
        <p className="muted">No transaction entries published for this record.</p>
      )}
    </>
  );
}

type View = { row: ReactNode; txs: ReactNode };

/** The revenue record of one protocol and day, and the transactions behind it. */
function useRecord(print: Print | null, registry: Protocol[], protocol: Protocol | undefined, day: string, loadRows: (day: string) => Promise<Row[]>, loadTxs: (path: string) => Promise<Tx[]>) {
  const [view, setView] = useState<View>({ row: <p className="muted">Loading the revenue records.</p>, txs: null });
  const turn = useRef(0); // a response that arrives after a newer choice is dropped
  useEffect(() => {
    if (!print) return;
    const mine = ++turn.current;
    const current = () => mine === turn.current;
    const set = (v: View) => { if (current()) setView(v); };
    set({ row: <p className="muted">Loading the revenue record.</p>, txs: null });
    if (!protocol) return set({ row: <p>No protocol is registered in this sector.</p>, txs: null });
    (async () => {
      let dayRows: Row[], row: Row | undefined;
      try {
        dayRows = await loadRows(day);
        row = dayRows.find(r => r.protocol === protocol.id);
      } catch (e) {
        return set({ row: <Fail message={`The revenue records of ${day} could not be loaded (${(e as Error).message}).`} />, txs: null });
      }
      if (!row) return set({ row: <p>{`No revenue record is published for ${protocol.name} on ${day}.`}</p>, txs: null });

      const record = (
        <>
          <dl>
            <div><dt><SectorIcon sector={protocol.sector} />{" "}Revenue</dt><dd className="big">{row.missing ? "missing" : usd(row.revenue_usd)}</dd></div>
            {!row.missing && <div><dt>Transactions</dt><dd>{int(row.tx_count)}</dd></div>}
          </dl>
          {!row.missing && <ShareVisual protocol={protocol} day={day} dayRows={dayRows} registry={registry} />}
        </>
      );
      if (row.missing) return set({ row: record, txs: null });

      const file = `/data/${day}/tx/${protocol.id}.jsonl`;
      set({ row: record, txs: <p className="muted">Loading the transaction list.</p> });
      let list: Tx[];
      try {
        list = await loadTxs(file);
      } catch (e) {
        return set({ row: record, txs: <Fail message={`The transaction list could not be loaded (${(e as Error).message}).`} /> });
      }
      set({ row: record, txs: <TxTable list={list} row={row} file={file} /> });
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
          <h2>You can check every revenue record down to the transaction</h2>
          <p className="muted">Choose a sector, a protocol and a day. You get that protocol's revenue record for the day and the transactions behind it.</p>
        </div>
        <div className="receipt">
          <div className="picks">
            <label>Sector <select id="s-sector" disabled={!print} value={print ? sector : ""} onChange={e => { setSector(e.target.value); setProtocolId(null); }}>
              {print && Object.keys(print.index).map(s => <option key={s}>{s}</option>)}
            </select></label>
            <label>Protocol <select id="s-protocol" disabled={!print} value={protocol?.id ?? ""} onChange={e => setProtocolId(e.target.value)}>
              {protocols.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
            <label>Day (UTC) <select id="s-day" disabled={!print} value={shownDay ?? ""} onChange={e => setDay(e.target.value)}>
              {days.map(d => <option key={d}>{d}</option>)}
            </select></label>
          </div>
          <div className="receipt-body">
            <div id="row" className="row" aria-live="polite">
              {failed ? <Fail message={`The revenue records could not be loaded (${data.message}).`} /> : view.row}
            </div>
            <div id="txs" className="tx-pane">{failed ? null : view.txs}</div>
          </div>
        </div>
      </div>
    </section>
  );
}
