import { useMemo, useState } from "react";
import { compact, int } from "../lib/format";
import { buildPoolLadder, poolPriceOf } from "./engine";
import type { MarketState, PoolTab, Side } from "./types";

const TABS: readonly { id: PoolTab; label: string }[] = [
  { id: "ladder", label: "Pool Ladder" },
  { id: "trades", label: "Trades" },
];

type Props = {
  market: MarketState;
  onSelectTier: (side: Side, size: number) => void;
};

export function PoolPanel({ market, onSelectTier }: Props) {
  const [tab, setTab] = useState<PoolTab>("ladder");
  const { asks, bids } = useMemo(() => buildPoolLadder(market), [market]);
  const spotPool = poolPriceOf(market);
  const bandLo = market.dailyIndex * (1 - market.config.priceBand);
  const bandHi = market.dailyIndex * (1 + market.config.priceBand);
  const maxNotional = Math.max(1, ...asks.map(a => a.notional), ...bids.map(b => b.notional));

  const onTabKey = (e: React.KeyboardEvent, idx: number) => {
    let next = idx;
    if (e.key === "ArrowRight") next = (idx + 1) % TABS.length;
    else if (e.key === "ArrowLeft") next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = TABS.length - 1;
    else return;
    e.preventDefault();
    setTab(TABS[next].id);
    const el = e.currentTarget.parentElement?.children[next] as HTMLElement | undefined;
    el?.focus();
  };

  return (
    <section className="tr-panel tr-pool-panel" aria-label="Virtual pool liquidity and recent trades">
      <div className="tr-panel-bar">
        <div className="tr-tabs" role="tablist" aria-label="Pool views">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              id={`tr-pool-tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls={`tr-pool-panel-${t.id}`}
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

      {tab === "ladder" && (
        <div
          className="tr-ladder"
          role="tabpanel"
          id="tr-pool-panel-ladder"
          aria-labelledby="tr-pool-tab-ladder"
        >
          <div className="tr-ladder-head mono">
            <span>Fill (pp)</span>
            <span className="num">Size</span>
            <span className="num">Notional</span>
          </div>

          <p className="tr-ladder-sub mono is-long">Long impact (buy)</p>
          <div className="tr-ladder-rows">
            {asks.map(tier => {
              const barPct = Math.min(100, (tier.notional / maxNotional) * 100);
              return (
                <button
                  key={`ask-${tier.size}`}
                  type="button"
                  className={`tr-ladder-row is-ask${tier.outsideBand ? " is-band-out" : ""}`}
                  title={tier.outsideBand ? "Exceeds ±10% daily index price band" : `Prefill Long ${tier.size} contracts`}
                  onClick={() => onSelectTier("long", tier.size)}
                >
                  <span className="tr-depth-bar" style={{ transform: `scaleX(${(barPct / 100).toFixed(4)})` }} aria-hidden="true" />
                  <span className="mono is-long tr-ladder-px">
                    {tier.fillPrice.toFixed(2)}
                    {tier.outsideBand && <em className="tr-band-flag">Band</em>}
                  </span>
                  <span className="mono num">{tier.size.toFixed(2)}</span>
                  <span className="mono num muted">{compact(tier.notional)}</span>
                </button>
              );
            })}
          </div>

          <div className="tr-ladder-mid">
            <div className="tr-ladder-mid-row">
              <span className="mono tr-ladder-spot">{`${spotPool.toFixed(2)} pp`}</span>
              <span className="mono small muted">{`Index ${market.dailyIndex.toFixed(2)} pp`}</span>
            </div>
            <div className="tr-ladder-band mono muted">
              {`±10% band: ${bandLo.toFixed(2)} – ${bandHi.toFixed(2)} pp`}
            </div>
          </div>

          <p className="tr-ladder-sub mono is-short">Short impact (sell)</p>
          <div className="tr-ladder-rows">
            {bids.map(tier => {
              const barPct = Math.min(100, (tier.notional / maxNotional) * 100);
              return (
                <button
                  key={`bid-${tier.size}`}
                  type="button"
                  className={`tr-ladder-row is-bid${tier.outsideBand ? " is-band-out" : ""}`}
                  title={tier.outsideBand ? "Exceeds ±10% daily index price band" : `Prefill Short ${tier.size} contracts`}
                  onClick={() => onSelectTier("short", tier.size)}
                >
                  <span className="tr-depth-bar" style={{ transform: `scaleX(${(barPct / 100).toFixed(4)})` }} aria-hidden="true" />
                  <span className="mono is-short tr-ladder-px">
                    {tier.fillPrice.toFixed(2)}
                    {tier.outsideBand && <em className="tr-band-flag">Band</em>}
                  </span>
                  <span className="mono num">{tier.size.toFixed(2)}</span>
                  <span className="mono num muted">{compact(tier.notional)}</span>
                </button>
              );
            })}
          </div>
          <p className="tr-ladder-note muted">
            Select a tier to fill the order ticket. Virtual pool fills immediately with no order book.
          </p>
        </div>
      )}

      {tab === "trades" && (
        <div
          className="tr-trades"
          role="tabpanel"
          id="tr-pool-panel-trades"
          aria-labelledby="tr-pool-tab-trades"
        >
          {market.recentTrades.length === 0 ? (
            <div className="tr-empty">
              <p>No recent pool fills for this market yet.</p>
            </div>
          ) : (
            <>
              <div className="tr-trades-head mono">
                <span>Price (pp)</span>
                <span className="num">Size</span>
                <span className="num">Time</span>
              </div>
              <ul className="tr-trades-list">
                {market.recentTrades.slice(0, 50).map(tr => (
                  <li key={tr.id} className={`tr-trade-row${tr.isUser ? " is-user" : ""}`}>
                    <span className={`mono ${tr.side === "long" ? "is-long" : "is-short"}`}>
                      {`${tr.side === "long" ? "B" : "S"} ${tr.price.toFixed(2)}`}
                      {tr.isUser && <em className="tr-you-tag">You</em>}
                    </span>
                    <span className="mono num">{tr.size.toFixed(2)}</span>
                    <span className="mono num muted">{tr.time}</span>
                  </li>
                ))}
              </ul>
              {market.recentTrades.length > 50 && (
                <p className="tr-ladder-note muted mono">
                  {`Showing latest 50 of ${int(market.recentTrades.length)} trades.`}
                </p>
              )}
            </>
          )}
        </div>
      )}
    </section>
  );
}
