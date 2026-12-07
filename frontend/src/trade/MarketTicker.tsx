import { useEffect, useRef, useState } from "react";
import { SectorIcon } from "../components/SectorIcon";
import { compact } from "../lib/format";
import type { MarketView } from "./contract";
import { MARKET_CONFIGS } from "./markets";
import type { SectorId } from "./types";

type Props = {
  devnet?: boolean;
  activeId: SectorId;
  markets: Record<SectorId, MarketView>;
  onSelect: (id: SectorId) => void;
};

function signedPp(delta: number) {
  const sign = delta >= 0 ? "+" : "−";
  return `${sign}${Math.abs(delta).toFixed(2)} pp`;
}

function signedPct(ratio: number) {
  const sign = ratio >= 0 ? "+" : "−";
  return `${sign}${Math.abs(ratio * 100).toFixed(2)}%`;
}

export function MarketTicker({ devnet = false, activeId, markets, onSelect }: Props) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const market = markets[activeId];
  const pool = market.markPrice;
  const basis = pool === null ? null : pool - market.dailyIndex;
  const basisPct = basis !== null && market.dailyIndex > 0 ? basis / market.dailyIndex : 0;
  const idxChange = market.prevDailyIndex > 0 ? (market.dailyIndex - market.prevDailyIndex) / market.prevDailyIndex : 0;
  const funding = market.fundingRate;
  const oi = market.openInterestUsd;

  useEffect(() => {
    if (!open) return;
    const selectedOpt = menuRef.current?.querySelector<HTMLButtonElement>('[role="option"][aria-selected="true"]');
    selectedOpt?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const choose = (id: SectorId) => {
    onSelect(id);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const onOptionKey = (e: React.KeyboardEvent, idx: number) => {
    const count = MARKET_CONFIGS.length;
    let next = idx;
    if (e.key === "ArrowDown") next = (idx + 1) % count;
    else if (e.key === "ArrowUp") next = (idx - 1 + count) % count;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = count - 1;
    else return;
    e.preventDefault();
    const opts = menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="option"]');
    opts?.[next]?.focus();
  };

  return (
    <section className="tr-ticker" aria-label="Selected market summary">
      <div className="tr-ticker-picker" ref={wrapRef}>
        <button
          ref={triggerRef}
          type="button"
          className="tr-market-btn"
          aria-expanded={open}
          aria-haspopup="listbox"
          aria-controls="tr-market-listbox"
          onClick={() => setOpen(v => !v)}
        >
          <span className="tr-market-btn-main">
            <SectorIcon sector={market.config.id} />
            <span className="tr-market-sym mono">{`${market.config.id}-PERP`}</span>
            <span className="tr-lev-tag mono">{`${market.config.maxLeverage}x`}</span>
          </span>
          <span className="tr-market-sub">{market.config.name}</span>
          <svg
            className={`tr-caret${open ? " is-open" : ""}`}
            width="12"
            height="12"
            viewBox="0 0 12 12"
            fill="none"
            aria-hidden="true"
          >
            <path d="M2.5 4.25L6 7.75L9.5 4.25" stroke="currentColor" strokeWidth="1.5" strokeLinecap="square" />
          </svg>
        </button>

        {open && (
          <div ref={menuRef} className="tr-market-menu" id="tr-market-listbox" role="listbox" aria-label="Perpetual markets">
            <div className="tr-market-menu-head mono">
              <span>Market</span>
              <span className="num">{devnet ? "Mark" : "Pool"}</span>
              <span className="num">Daily Index</span>
              <span className="num">Max Lev</span>
            </div>
            {MARKET_CONFIGS.map((cfg, idx) => {
              const m = markets[cfg.id];
              const p = m.markPrice;
              const selected = cfg.id === activeId;
              return (
                <button
                  key={cfg.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  className={`tr-market-opt${selected ? " active" : ""}`}
                  onClick={() => choose(cfg.id)}
                  onKeyDown={e => onOptionKey(e, idx)}
                >
                  <span className="tr-market-opt-name">
                    <SectorIcon sector={cfg.id} />
                    <span>
                      <strong className="mono">{cfg.id}</strong>
                      <small>{cfg.name}</small>
                    </span>
                  </span>
                  <span className="mono num">{p === null ? "No quotes" : `${p.toFixed(2)} pp`}</span>
                  <span className="mono num muted">{`${m.dailyIndex.toFixed(2)} pp`}</span>
                  <span className="mono num tr-opt-lev">{`${cfg.maxLeverage}x`}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="tr-ticker-price">
        <span className="tr-ticker-label mono">{devnet ? "Mark price" : "Pool price"}</span>
        <strong className="tr-price-main mono">{pool === null ? "No quotes" : `${pool.toFixed(2)} pp`}</strong>
        {basis === null ? (
          <span className="tr-basis mono muted">No quotes</span>
        ) : (
          <span className={`tr-basis mono ${basis >= 0 ? "is-long" : "is-short"}`}>
            {`${signedPp(basis)} (${signedPct(basisPct)})`}
          </span>
        )}
      </div>

      <dl className="tr-ticker-stats">
        <div>
          <dt>Daily index</dt>
          <dd className="mono">
            <span>{`${market.dailyIndex.toFixed(2)} pp`}</span>
            <small className={idxChange >= 0 ? "is-long" : "is-short"}>{signedPct(idxChange)}</small>
          </dd>
        </div>
        <div>
          <dt>Est. daily funding</dt>
          <dd className="mono">
            {funding === null ? (
              <span className="muted">No quotes</span>
            ) : (
              <>
                <span className={funding >= 0 ? "is-long" : "is-short"}>{signedPct(funding)}</span>
                <small className="muted">{funding >= 0 ? "Longs pay · 00:00 UTC" : "Shorts pay · 00:00 UTC"}</small>
              </>
            )}
          </dd>
        </div>
        <div>
          <dt>Open interest</dt>
          <dd className="mono">
            <span>{compact(oi.totalUsd)}</span>
            <small className="muted">{`Cap ${compact(market.config.oiCapUsd)}`}</small>
          </dd>
        </div>
        <div>
          <dt>Insurance fund</dt>
          <dd className="mono">
            <span>{compact(market.insuranceFundUsd)}</span>
            <small className="muted">Isolated pool</small>
          </dd>
        </div>
        <div>
          <dt>Data day</dt>
          <dd className="mono">
            <span>{market.dataDay}</span>
            <small className="muted">14d window</small>
          </dd>
        </div>
      </dl>
    </section>
  );
}
