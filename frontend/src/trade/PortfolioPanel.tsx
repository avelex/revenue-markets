import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { SectorIcon } from "../components/SectorIcon";
import { revenueBySector, type Print, type Protocol } from "../lib/data";
import { compact, int, plural, sum, usd } from "../lib/format";
import type { MarketView, OrderQuoteResult, TraderAccountView } from "./contract";
import { MARKET_CONFIGS } from "./markets";
import type { PortfolioTab, Position, SectorId, UserFill } from "./types";

type Props = {
  devnet?: boolean;
  /** The last refresh failed: closing waits until one succeeds. */
  blocked?: boolean;
  connected: boolean;
  activeMarketId: SectorId;
  print: Print;
  registry: Protocol[];
  markets: Record<SectorId, MarketView>;
  accounts: Record<SectorId, TraderAccountView>;
  userFills: readonly UserFill[];
  quoteClose: (id: SectorId) => OrderQuoteResult | null;
  onSelectMarket: (id: SectorId) => void;
  onClosePosition: (id: SectorId) => Promise<void>;
  onOpenCollateral: (id: SectorId, mode: "deposit" | "withdraw") => void;
  onConnect: () => void;
};

function signedUsd(v: number) {
  const sign = v > 0 ? "+" : v < 0 ? "−" : "";
  return `${sign}${usd(Math.abs(v))}`;
}

export function PortfolioPanel({
  devnet = false,
  blocked = false,
  connected,
  activeMarketId,
  print,
  registry,
  markets,
  accounts,
  userFills,
  quoteClose,
  onSelectMarket,
  onClosePosition,
  onOpenCollateral,
  onConnect,
}: Props) {
  const [tab, setTab] = useState<PortfolioTab>("positions");
  const [fillsPage, setFillsPage] = useState(0);
  const [closingId, setClosingId] = useState<SectorId | null>(null);
  const [closing, setClosing] = useState(false);
  const closeDialogRef = useRef<HTMLDialogElement>(null);
  const PAGE_SIZE = 25;
  const totalFillPages = Math.max(1, Math.ceil(userFills.length / PAGE_SIZE));
  const safeFillsPage = Math.min(fillsPage, totalFillPages - 1);
  const visibleFills = useMemo(
    () => userFills.slice(safeFillsPage * PAGE_SIZE, (safeFillsPage + 1) * PAGE_SIZE),
    [userFills, safeFillsPage]
  );

  const openPositions = useMemo(
    () => (
      connected
        ? Object.values(accounts)
          .map(acc => acc.position)
          .filter((p): p is Position => Boolean(p && p.size > 0))
        : []
    ),
    [connected, accounts]
  );

  const activeMarket = markets[activeMarketId];
  const sectorProtocols = useMemo(() => {
    const bySector = revenueBySector(print, registry);
    const list = [...(bySector[activeMarketId] ?? [])].sort((a, b) => b.revenue - a.revenue);
    const total = sum(list.map(p => p.revenue));
    return { list, total };
  }, [print, registry, activeMarketId]);

  const closingPos = closingId ? accounts[closingId].position : undefined;
  const closingMarket = closingId ? markets[closingId] : undefined;
  const closingQuote = useMemo(() => {
    if (!closingId || !closingPos) return null;
    return quoteClose(closingId);
  }, [closingId, closingPos, quoteClose]);

  useEffect(() => {
    const el = closeDialogRef.current;
    if (!el) return;
    if (closingId && closingPos && !el.open) el.showModal();
    else if ((!closingId || !closingPos) && el.open) el.close();
  }, [closingId, closingPos]);

  const tabs: { id: PortfolioTab; label: string }[] = [
    { id: "positions", label: `Positions (${openPositions.length})` },
    { id: "trades", label: `Trade History (${connected ? userFills.length : 0})` },
    { id: "funding", label: "Funding History" },
    { id: "collateral", label: "Collateral" },
    { id: "specs", label: "Market Specs" },
  ];

  const onTabKey = (e: React.KeyboardEvent, idx: number) => {
    let next = idx;
    if (e.key === "ArrowRight") next = (idx + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    else return;
    e.preventDefault();
    setTab(tabs[next].id);
    const el = e.currentTarget.parentElement?.children[next] as HTMLElement | undefined;
    el?.focus();
  };

  return (
    <section className="tr-panel tr-portfolio" aria-label="Positions, history and market details">
      <div className="tr-panel-bar">
        <div className="tr-tabs" role="tablist" aria-label="Portfolio tabs">
          {tabs.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tr-port-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`tr-port-panel-${t.id}`}
              tabIndex={tab === t.id ? 0 : -1}
              className={`tr-tab${tab === t.id ? " active" : ""}`}
              onClick={() => setTab(t.id)}
              onKeyDown={e => onTabKey(e, i)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div
        className="tr-port-body"
        role="tabpanel"
        id={`tr-port-panel-${tab}`}
        aria-labelledby={`tr-port-tab-${tab}`}
      >
        {tab === "positions" && (
          !connected ? (
            <div className="tr-empty">
              <p>Connect a wallet to view and manage open positions.</p>
              <button type="button" className="tr-btn-ghost" onClick={onConnect}>Connect Wallet</button>
            </div>
          ) : openPositions.length === 0 ? (
            <div className="tr-empty">
              <p>{`No open positions yet. Enter a contract size in the order ticket to open a long or short against ${devnet ? "the best maker quote" : "the virtual pool"}.`}</p>
            </div>
          ) : (
            <div className="tr-table-wrap">
              <table className="tr-table mono">
                <thead>
                  <tr>
                    <th>Market</th>
                    <th>Side</th>
                    <th className="num">Size</th>
                    <th className="num">Entry</th>
                    <th className="num">Pool</th>
                    <th className="num">Daily Index</th>
                    <th className="num">PnL (Index)</th>
                    <th className="num">Liq. Index</th>
                    <th className="num">Margin</th>
                    <th className="num">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {openPositions.map(pos => {
                    const m = markets[pos.market];
                    const acc = accounts[pos.market];
                    const pool = m.markPrice;
                    const upnlIdx = acc.unrealizedPnlIndex;
                    const liq = acc.liquidationIndex;
                    const margin = acc.initialMargin;
                    return (
                      <tr key={pos.market}>
                        <td>
                          <button type="button" className="tr-link-btn mono" onClick={() => onSelectMarket(pos.market)}>
                            <SectorIcon sector={pos.market} />
                            <span>{pos.market}</span>
                          </button>
                        </td>
                        <td className={pos.side === "long" ? "is-long" : "is-short"}>
                          {pos.side === "long" ? "Long" : "Short"}
                        </td>
                        <td className="num">{pos.size.toFixed(2)}</td>
                        <td className="num">{`${pos.entryPrice.toFixed(2)} pp`}</td>
                        <td className="num">{pool === null ? "No quotes" : `${pool.toFixed(2)} pp`}</td>
                        <td className="num">{`${m.dailyIndex.toFixed(2)} pp`}</td>
                        <td className={`num ${upnlIdx >= 0 ? "is-long" : "is-short"}`}>
                          {signedUsd(upnlIdx)}
                        </td>
                        <td className="num">{liq != null ? `${liq.toFixed(2)} pp` : "—"}</td>
                        <td className="num">{usd(margin)}</td>
                        <td className="num">
                          <button
                            type="button"
                            className="tr-close-btn"
                            onClick={() => setClosingId(pos.market)}
                          >
                            Close
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === "trades" && devnet && (
          <p className="tr-ladder-note muted mono">Fills made from this page since it was loaded.</p>
        )}
        {tab === "trades" && (
          !connected || userFills.length === 0 ? (
            <div className="tr-empty">
              <p>
                {connected
                  ? devnet
                    ? "No fills from this page yet. Confirmed orders appear here with taker fees and realized PnL; the list starts again when the page is reloaded."
                    : "No fills in this session yet. Executed mock orders appear here with taker fees and realized PnL."
                  : "Connect a wallet to record and review your trade history."}
              </p>
            </div>
          ) : (
            <>
              <div className="tr-table-wrap">
                <table className="tr-table mono">
                  <thead>
                    <tr>
                      <th>Time</th>
                      <th>Market</th>
                      <th>Action</th>
                      <th>Side</th>
                      <th className="num">Size</th>
                      <th className="num">Fill</th>
                      <th className="num">Fee</th>
                      <th className="num">Realized PnL</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleFills.map(f => (
                      <tr key={f.id}>
                        <td className="muted">{f.time}</td>
                        <td>{f.market}</td>
                        <td>{f.action}</td>
                        <td className={f.side === "long" ? "is-long" : "is-short"}>
                          {f.side === "long" ? "Long" : "Short"}
                        </td>
                        <td className="num">{f.size.toFixed(2)}</td>
                        <td className="num">{`${f.price.toFixed(2)} pp`}</td>
                        <td className="num muted">{usd(f.fee)}</td>
                        <td className={`num ${f.realizedPnl == null ? "muted" : f.realizedPnl >= 0 ? "is-long" : "is-short"}`}>
                          {f.realizedPnl == null ? "—" : signedUsd(f.realizedPnl)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {userFills.length > PAGE_SIZE && (
                <div className="tr-pager mono">
                  <span className="muted">
                    {`Showing ${int(safeFillsPage * PAGE_SIZE + 1)}–${int(Math.min((safeFillsPage + 1) * PAGE_SIZE, userFills.length))} of ${int(userFills.length)} ${plural(userFills.length, "fill", "fills")}`}
                  </span>
                  <div className="tr-pager-btns">
                    <button
                      type="button"
                      className="tr-mini-btn"
                      disabled={safeFillsPage === 0}
                      onClick={() => setFillsPage(p => Math.max(0, p - 1))}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="tr-mini-btn"
                      disabled={safeFillsPage >= totalFillPages - 1}
                      onClick={() => setFillsPage(p => Math.min(totalFillPages - 1, p + 1))}
                    >
                      Next
                    </button>
                  </div>
                </div>
              )}
            </>
          )
        )}

        {tab === "funding" && (
          activeMarket.fundingHistory.length === 0 ? (
            <div className="tr-empty">
              <p>{devnet ? "Funding history is not available on devnet yet." : "No daily funding settlements are published for this market yet."}</p>
            </div>
          ) : (
            <div className="tr-table-wrap">
              <table className="tr-table mono">
                <thead>
                  <tr>
                    <th>Data day</th>
                    <th>Market</th>
                    <th className="num">TWAP pool</th>
                    <th className="num">Daily index</th>
                    <th className="num">Funding rate</th>
                    <th>Settlement direction</th>
                  </tr>
                </thead>
                <tbody>
                  {[...activeMarket.fundingHistory].reverse().map(f => (
                    <tr key={f.day}>
                      <td className="muted">{f.day}</td>
                      <td>{activeMarketId}</td>
                      <td className="num">{`${f.twapPool.toFixed(2)} pp`}</td>
                      <td className="num">{`${f.dailyIndex.toFixed(2)} pp`}</td>
                      <td className={`num ${f.rate >= 0 ? "is-long" : "is-short"}`}>
                        {`${f.rate >= 0 ? "+" : "−"}${Math.abs(f.rate * 100).toFixed(2)}%`}
                      </td>
                      <td className="muted">{f.rate >= 0 ? "Longs pay shorts" : "Shorts pay longs"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === "collateral" && (
          !connected ? (
            <div className="tr-empty">
              <p>Connect a wallet to inspect or transfer isolated USDC margin across markets.</p>
              <button type="button" className="tr-btn-ghost" onClick={onConnect}>Connect Wallet</button>
            </div>
          ) : (
            <div className="tr-table-wrap">
              <table className="tr-table mono">
                <thead>
                  <tr>
                    <th>Market</th>
                    <th className="num">Max Lev</th>
                    <th className="num">Collateral</th>
                    <th className="num">Position</th>
                    <th className="num">PnL (Index)</th>
                    <th className="num">Withdrawable</th>
                    <th className="num">Transfer</th>
                  </tr>
                </thead>
                <tbody>
                  {MARKET_CONFIGS.map(cfg => {
                    const acc = accounts[cfg.id];
                    const pos = acc.position;
                    const col = acc.collateral;
                    const upnl = acc.unrealizedPnlIndex;
                    const wd = acc.withdrawable;
                    return (
                      <tr key={cfg.id}>
                        <td>
                          <button type="button" className="tr-link-btn mono" onClick={() => onSelectMarket(cfg.id)}>
                            <SectorIcon sector={cfg.id} />
                            <span>{cfg.id}</span>
                          </button>
                        </td>
                        <td className="num">{`${cfg.maxLeverage}x`}</td>
                        <td className="num">{usd(col)}</td>
                        <td className="num muted">
                          {pos ? `${pos.side === "long" ? "Long" : "Short"} ${pos.size.toFixed(2)}` : "None"}
                        </td>
                        <td className={`num ${upnl === 0 ? "muted" : upnl > 0 ? "is-long" : "is-short"}`}>
                          {pos ? signedUsd(upnl) : "—"}
                        </td>
                        <td className="num">{usd(wd)}</td>
                        <td className="num tr-col-btns">
                          <button type="button" className="tr-mini-btn" onClick={() => onOpenCollateral(cfg.id, "deposit")}>
                            Deposit
                          </button>
                          <button type="button" className="tr-mini-btn" onClick={() => onOpenCollateral(cfg.id, "withdraw")}>
                            Withdraw
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === "specs" && (
          <div className="tr-specs">
            <div className="tr-specs-col">
              <h3 className="tr-subhead">{`${activeMarketId} perpetual specification`}</h3>
              <dl className="tr-spec-list mono">
                <div><dt>Contract size</dt><dd>$1,000 per 1.00 pp of index</dd></div>
                <div><dt>Minimum lot</dt><dd>0.01 contracts</dd></div>
                <div><dt>Maximum leverage</dt><dd>{`${activeMarket.config.maxLeverage}x (${100 / activeMarket.config.maxLeverage}% initial margin)`}</dd></div>
                <div><dt>Maintenance margin</dt><dd>5% of notional at daily index</dd></div>
                <div><dt>Liquidation trigger</dt><dd>Daily index only (not pool price)</dd></div>
                <div><dt>Price band</dt><dd>±10% around latest daily index</dd></div>
                <div><dt>Taker fee</dt><dd>0.10% to market insurance fund</dd></div>
                <div><dt>Funding</dt><dd>Once per daily index, capped at ±2%</dd></div>
                <div><dt>Open interest cap</dt><dd>{compact(activeMarket.config.oiCapUsd)} per side</dd></div>
                <div><dt>Margin mode</dt><dd>Isolated USDC per market</dd></div>
              </dl>
            </div>

            <div className="tr-specs-col">
              <div className="tr-specs-proto-head">
                <h3 className="tr-subhead">{`${activeMarketId} sector protocols (14d revenue)`}</h3>
                <Link className="mono small" to="/#verify">Verify records</Link>
              </div>
              {sectorProtocols.list.length === 0 ? (
                <div className="tr-empty">
                  <p>{`No registered protocols with 14-day revenue in ${activeMarketId}.`}</p>
                </div>
              ) : (
                <div className="tr-table-wrap">
                  <table className="tr-table mono">
                    <thead>
                      <tr>
                        <th>Protocol</th>
                        <th className="num">14d revenue</th>
                        <th className="num">Sector share</th>
                      </tr>
                    </thead>
                    <tbody>
                      {sectorProtocols.list.slice(0, 8).map(p => (
                        <tr key={p.name}>
                          <td className="tr-table-proto" dir="auto" title={p.name}>{p.name}</td>
                          <td className="num">{compact(p.revenue)}</td>
                          <td className="num muted">
                            {sectorProtocols.total > 0 ? `${((100 * p.revenue) / sectorProtocols.total).toFixed(1)}%` : "0%"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {sectorProtocols.list.length > 8 && (
                <p className="small muted tr-specs-more">
                  {`Showing top 8 of ${sectorProtocols.list.length} registered protocols in ${activeMarketId}.`}
                </p>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Confirmation dialog before closing a position */}
      <dialog
        ref={closeDialogRef}
        className="tr-dialog"
        aria-labelledby="tr-close-title"
        onCancel={e => {
          e.preventDefault();
          setClosingId(null);
        }}
        onClick={e => {
          if (e.target === closeDialogRef.current) setClosingId(null);
        }}
      >
        {closingPos && closingMarket && closingQuote && (
          <div className="tr-dialog-box">
            <div className="tr-dialog-head">
              <h2 id="tr-close-title">{`Close ${closingPos.market} ${closingPos.side}?`}</h2>
              <button type="button" className="tr-btn-ghost" onClick={() => setClosingId(null)} aria-label="Cancel close position">
                Close
              </button>
            </div>
            <p className="small muted tr-dialog-note">
              {`Closing settles your full ${closingPos.size.toFixed(2)}-contract position against ${devnet ? "the best maker quote" : "the virtual pool"} and releases remaining isolated margin.`}
            </p>
            <dl className="tr-preview mono">
              <div><dt>Entry price</dt><dd>{`${closingPos.entryPrice.toFixed(2)} pp`}</dd></div>
              <div><dt>Est. close fill</dt><dd>{closingQuote.pending ? "Waiting for quote…" : `${closingQuote.fillPrice.toFixed(2)} pp`}</dd></div>
              <div><dt>Taker fee (0.10%)</dt><dd>{usd(closingQuote.fee)}</dd></div>
              <div>
                <dt>Est. realized PnL</dt>
                <dd className={(closingQuote.realizedPnl ?? 0) >= 0 ? "is-long" : "is-short"}>
                  {signedUsd((closingQuote.realizedPnl ?? 0) - closingQuote.fee)}
                </dd>
              </div>
            </dl>
            {devnet && !closingQuote.pending && !closingQuote.valid && closingQuote.error && (
              <p className="tr-field-error fail" role="alert">{closingQuote.error}</p>
            )}
            <div className="tr-dialog-actions">
              <button type="button" className="tr-btn-ghost" onClick={() => setClosingId(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="tr-submit-btn is-short-cta"
                disabled={closing || (devnet && (blocked || closingQuote.pending || !closingQuote.valid))}
                aria-busy={closing || undefined}
                onClick={async () => {
                  if (closing) return;
                  setClosing(true);
                  await onClosePosition(closingPos.market).finally(() => setClosing(false));
                  setClosingId(null);
                }}
              >
                {closing ? (devnet ? "Signing and confirming…" : "Closing…") : "Close position"}
              </button>
            </div>
          </div>
        )}
      </dialog>
    </section>
  );
}
