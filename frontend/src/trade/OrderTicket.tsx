import { useEffect, useRef, useState } from "react";
import { usd } from "../lib/format";
import type { MarketView, OrderQuoteResult, TraderAccountView } from "./contract";
import { CONTRACT_USD } from "./markets";
import type { Side } from "./types";

const SLIPPAGES = [0.5, 1.0, 2.0, 5.0] as const;

type Props = {
  /** Devnet: quotes come from the program, the wallet signs, no leverage control. */
  devnet?: boolean;
  /** The last refresh failed: submission waits until one succeeds. */
  blocked?: boolean;
  prefills: number;
  connected: boolean;
  market: MarketView;
  account: TraderAccountView;
  side: Side;
  sizeInput: string;
  leverage: number;
  maxSlippage: number;
  reduceOnly: boolean;
  quote: OrderQuoteResult | null;
  onMaxOrderContracts: () => number;
  onSideChange: (s: Side) => void;
  onSizeInputChange: (val: string) => void;
  onLeverageChange: (lev: number) => void;
  onMaxSlippageChange: (slip: number) => void;
  onReduceOnlyChange: (v: boolean) => void;
  onConnect: () => void;
  onSubmitOrder: () => Promise<string | null>;
  onOpenCollateral: (mode: "deposit" | "withdraw") => void;
};

function signedUsd(v: number) {
  const sign = v > 0 ? "+" : v < 0 ? "−" : "";
  return `${sign}${usd(Math.abs(v))}`;
}

export function OrderTicket({
  devnet = false,
  blocked = false,
  connected,
  market,
  account,
  side,
  sizeInput,
  leverage,
  maxSlippage,
  reduceOnly,
  quote,
  onMaxOrderContracts,
  onSideChange,
  onSizeInputChange,
  onLeverageChange,
  onMaxSlippageChange,
  onReduceOnlyChange,
  onConnect,
  onSubmitOrder,
  onOpenCollateral,
  prefills,
}: Props) {
  const sizeRef = useRef<HTMLInputElement>(null);

  // A ladder tier filled the size from across the screen: flash the field so the eye lands on it.
  // Colour only, so it also runs under reduced motion; WAAPI restarts it on every prefill.
  useEffect(() => {
    if (!prefills) return;
    const wrap = sizeRef.current?.parentElement;
    if (!wrap) return;
    const flash = getComputedStyle(wrap).getPropertyValue("--accent-surface");
    wrap.animate(
      [{ backgroundColor: flash }],
      { duration: 300, easing: "cubic-bezier(0.23, 1, 0.32, 1)" } // --ease-out
    );
  }, [prefills]);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [usdDraft, setUsdDraft] = useState<string | null>(null);

  const { position, collateral, unrealizedPnlIndex: upnlIndex, equity, withdrawable } = account;
  const spotPool = market.markPrice;
  const parsedSize = Number(sizeInput);
  const validSize = Number.isFinite(parsedSize) && parsedSize > 0 ? parsedSize : 0;
  const computedUsd = validSize > 0 && spotPool !== null ? (validSize * CONTRACT_USD * spotPool).toFixed(0) : "";
  const shownUsd = usdDraft !== null ? usdDraft : computedUsd;

  const handleSizeChange = (val: string) => {
    setUsdDraft(null);
    setSubmitError(null);
    onSizeInputChange(val);
  };

  const handleUsdChange = (val: string) => {
    setUsdDraft(val);
    setSubmitError(null);
    const num = Number(val);
    if (!val.trim() || !Number.isFinite(num) || num <= 0 || spotPool === null || spotPool <= 0) {
      onSizeInputChange("");
      return;
    }
    const contracts = num / (CONTRACT_USD * spotPool);
    onSizeInputChange((Math.floor(contracts * 100) / 100).toFixed(2));
  };

  const applyPct = (pct: number) => {
    const maxContracts = onMaxOrderContracts();
    const picked = Math.floor(maxContracts * pct * 100) / 100;
    setUsdDraft(null);
    setSubmitError(null);
    onSizeInputChange(picked >= 0.01 ? picked.toFixed(2) : "");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!connected) {
      onConnect();
      return;
    }
    if (submitting) return;
    setSubmitting(true);
    const err = await onSubmitOrder().finally(() => setSubmitting(false));
    if (err) {
      setSubmitError(err);
      sizeRef.current?.focus();
    } else {
      setSubmitError(null);
      setUsdDraft(null);
    }
  };

  const noQuotes = devnet && spotPool === null;
  const quotePending = validSize > 0 && Boolean(quote?.pending);
  const previewError = noQuotes || quotePending
    ? submitError
    : submitError || (validSize > 0 && quote && !quote.valid ? quote.error : null);
  // Devnet submits only what the program has already quoted as fillable.
  const devnetHold = devnet && (blocked || noQuotes || quotePending || (validSize > 0 && quote !== null && !quote.valid));
  const actionVerb = position && position.side !== side
    ? (quote?.action === "Close" ? `Close ${market.config.id} ${position.side}` : `Reduce ${market.config.id} ${position.side}`)
    : (side === "long" ? `Buy Long ${market.config.id}` : `Sell Short ${market.config.id}`);

  return (
    <div className="tr-right-rail">
      <section className="tr-panel tr-ticket" aria-label="Order entry">
        <div className="tr-ticket-top">
          <div className="tr-ticket-mode">
            <span className="tr-mode-pill mono">{devnet ? "Maker quotes" : "Virtual Pool"}</span>
            <span className="tr-mode-tag mono muted">Isolated</span>
          </div>
          <div className="tr-lev-picker" role="group" aria-label="Leverage">
            {devnet ? (
              <span className="tr-lev-fixed mono" title="Margin is collateral against notional over the market's maximum leverage">
                {`${market.config.maxLeverage}x max`}
              </span>
            ) : market.config.maxLeverage === 2 ? (
              <>
                <button
                  type="button"
                  className={`tr-lev-btn mono${leverage === 1 ? " active" : ""}`}
                  aria-pressed={leverage === 1}
                  onClick={() => { onLeverageChange(1); setSubmitError(null); }}
                >
                  1x
                </button>
                <button
                  type="button"
                  className={`tr-lev-btn mono${leverage === 2 ? " active" : ""}`}
                  aria-pressed={leverage === 2}
                  onClick={() => { onLeverageChange(2); setSubmitError(null); }}
                >
                  2x
                </button>
              </>
            ) : (
              <span className="tr-lev-fixed mono" title="Maximum leverage for this sector is 1x">
                1x max
              </span>
            )}
          </div>
        </div>

        <form className="tr-ticket-form" onSubmit={handleSubmit} noValidate>
          <div className="tr-side-toggle" role="group" aria-label="Order side">
            <button
              type="button"
              className={`tr-side-btn is-long-btn${side === "long" ? " active" : ""}`}
              aria-pressed={side === "long"}
              onClick={() => { onSideChange("long"); setSubmitError(null); }}
            >
              <span>Long</span>
              <small className="mono">Buy</small>
            </button>
            <button
              type="button"
              className={`tr-side-btn is-short-btn${side === "short" ? " active" : ""}`}
              aria-pressed={side === "short"}
              onClick={() => { onSideChange("short"); setSubmitError(null); }}
            >
              <span>Short</span>
              <small className="mono">Sell</small>
            </button>
          </div>

          <div className="tr-ticket-meta mono">
            <div>
              <span className="muted">Isolated collateral</span>
              <span>{connected ? usd(collateral) : "—"}</span>
            </div>
            <div>
              <span className="muted">Current position</span>
              <span>
                {connected && position
                  ? `${position.side === "long" ? "Long" : "Short"} ${position.size.toFixed(2)}`
                  : "None"}
              </span>
            </div>
          </div>

          <div className="tr-inputs-grid">
            <div className="tr-field">
              <label htmlFor="tr-order-size">Size (contracts)</label>
              <div className="tr-input-wrap">
                <input
                  ref={sizeRef}
                  id="tr-order-size"
                  name="size"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="0.50"
                  value={sizeInput}
                  aria-invalid={previewError ? "true" : undefined}
                  aria-describedby={previewError ? "tr-order-error" : "tr-order-unit-hint"}
                  onChange={e => handleSizeChange(e.target.value)}
                />
                <span className="tr-input-unit mono">{market.config.id}</span>
              </div>
            </div>

            <div className="tr-field">
              <label htmlFor="tr-order-usd">Value (USDC)</label>
              <div className="tr-input-wrap">
                <input
                  id="tr-order-usd"
                  name="notional"
                  type="text"
                  inputMode="decimal"
                  autoComplete="off"
                  placeholder="15700"
                  value={shownUsd}
                  onChange={e => handleUsdChange(e.target.value)}
                  onBlur={() => setUsdDraft(null)}
                />
                <span className="tr-input-unit mono">USDC</span>
              </div>
            </div>
          </div>

          <p id="tr-order-unit-hint" className="tr-field-hint mono muted">
            1 contract = $1,000 per 1 pp · min 0.01
          </p>

          <div className="tr-pct-row" role="group" aria-label="Order size percentage of available margin">
            {[0.25, 0.5, 0.75, 1].map(pct => (
              <button key={pct} type="button" className="tr-pct-btn mono" onClick={() => applyPct(pct)}>
                {`${pct * 100}%`}
              </button>
            ))}
          </div>

          <div className="tr-opts-row">
            <label className="tr-check">
              <input
                type="checkbox"
                checked={reduceOnly}
                onChange={e => { onReduceOnlyChange(e.target.checked); setSubmitError(null); }}
              />
              <span>Reduce-only</span>
            </label>

            <div className="tr-slip-wrap">
              <span className="mono muted tr-slip-label">Max slippage</span>
              <div className="tr-slip-btns" role="group" aria-label="Maximum slippage tolerance">
                {SLIPPAGES.map(s => (
                  <button
                    key={s}
                    type="button"
                    className={`tr-slip-btn mono${maxSlippage === s ? " active" : ""}`}
                    aria-pressed={maxSlippage === s}
                    onClick={() => { onMaxSlippageChange(s); setSubmitError(null); }}
                  >
                    {`${s}%`}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="tr-error-slot" aria-live="polite">
            {noQuotes && (
              <p className="tr-field-hint">
                No quotes in this market. No order can fill until a maker posts a quote; deposits and withdrawals stay open.
              </p>
            )}
            {previewError && (
              <p id="tr-order-error" className="tr-field-error fail" role="alert">
                {previewError}
              </p>
            )}
          </div>

          <button
            type="submit"
            className={connected ? `tr-submit-btn ${side === "long" ? "is-long-cta" : "is-short-cta"}` : "btn-primary tr-submit-btn"}
            disabled={submitting || (connected && devnetHold)}
            aria-busy={submitting || undefined}
          >
            {!connected ? "Connect Wallet" : submitting ? (devnet ? "Signing and confirming…" : "Submitting…") : actionVerb}
          </button>

          <dl className="tr-preview mono">
            <div>
              <dt>Est. fill price</dt>
              <dd>
                {quotePending
                  ? "Waiting for quote…"
                  : quote && validSize > 0 && (quote.valid || !devnet)
                  ? `${quote.fillPrice.toFixed(2)} pp (${quote.impactPct >= 0 ? "+" : "−"}${Math.abs(quote.impactPct).toFixed(2)}%)`
                  : spotPool === null ? "No quotes" : `${spotPool.toFixed(2)} pp`}
              </dd>
            </div>
            <div>
              <dt>Limit price</dt>
              <dd>
                {quote && !noQuotes
                  ? `${side === "long" ? "≤" : "≥"} ${quote.limitPrice.toFixed(2)} pp`
                  : "—"}
              </dd>
            </div>
            {devnet && (
              <div>
                <dt>Max leverage</dt>
                <dd>{`${market.config.maxLeverage}x`}</dd>
              </div>
            )}
            <div>
              <dt>{devnet ? "Initial margin" : "Margin required"}</dt>
              <dd>{quote && validSize > 0 ? usd(quote.requiredMargin) : "$0.00"}</dd>
            </div>
            <div>
              <dt>Taker fee (0.10%)</dt>
              <dd>{quote && validSize > 0 ? usd(quote.fee) : "$0.00"}</dd>
            </div>
            <div>
              <dt>Est. liq. index</dt>
              <dd>
                {quote && validSize > 0 && quote.estLiqIndex != null
                  ? `${quote.estLiqIndex.toFixed(2)} pp`
                  : "—"}
              </dd>
            </div>
          </dl>
        </form>
      </section>

      <section className="tr-panel tr-account" aria-label="Isolated market account">
        <div className="tr-account-head">
          <h2 className="tr-subhead">{`${market.config.id} isolated margin`}</h2>
          <span className="mono small muted">USDC</span>
        </div>
        <dl className="tr-preview mono">
          <div>
            <dt>Collateral</dt>
            <dd>{connected ? usd(collateral) : "—"}</dd>
          </div>
          <div>
            <dt>Unrealized PnL (index)</dt>
            <dd className={connected && upnlIndex !== 0 ? (upnlIndex > 0 ? "is-long" : "is-short") : ""}>
              {connected ? signedUsd(upnlIndex) : "—"}
            </dd>
          </div>
          <div>
            <dt>Market equity</dt>
            <dd>{connected ? usd(equity) : "—"}</dd>
          </div>
          <div>
            <dt>Withdrawable</dt>
            <dd>{connected ? usd(withdrawable) : "—"}</dd>
          </div>
        </dl>
        <div className="tr-account-actions">
          {connected ? (
            <>
              <button type="button" className="tr-btn-ghost" onClick={() => onOpenCollateral("deposit")}>
                Deposit
              </button>
              <button type="button" className="tr-btn-ghost" onClick={() => onOpenCollateral("withdraw")}>
                Withdraw
              </button>
            </>
          ) : (
            <p className="small muted tr-account-hint">
              {`Connect a wallet to deposit ${devnet ? "test" : "simulated"} USDC or open a position.`}
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
