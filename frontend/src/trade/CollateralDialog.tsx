import { useEffect, useRef, useState } from "react";
import { explorerTx } from "../config";
import { usd } from "../lib/format";
import { TEST_USDC_CAP, type TradeActionResult } from "./contract";
import type { SectorId } from "./types";

type Mode = "deposit" | "withdraw";

type Props = {
  devnet?: boolean;
  /** The last refresh failed: transfers wait until one succeeds. */
  blocked?: boolean;
  onSimulation?: () => void;
  /** Tops the wallet up from the faucet; absent where the client has no faucet (Simulation). */
  onClaim?: () => Promise<TradeActionResult>;
  open: boolean;
  initialMode: Mode;
  marketId: SectorId;
  walletUsdc: number;
  collateral: number;
  withdrawable: number;
  onClose: () => void;
  onSubmit: (mode: Mode, amount: number) => Promise<string | null>;
};

export function CollateralDialog({
  devnet = false,
  blocked = false,
  onSimulation,
  onClaim,
  open,
  initialMode,
  marketId,
  walletUsdc,
  collateral,
  withdrawable,
  onClose,
  onSubmit,
}: Props) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [raw, setRaw] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [claiming, setClaiming] = useState(false);
  const [claim, setClaim] = useState<TradeActionResult | null>(null);

  useEffect(() => {
    setMode(initialMode);
    setRaw("");
    setError(null);
    setClaim(null);
  }, [initialMode, open, marketId]);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) return;
    if (open && !el.open) {
      el.showModal();
      inputRef.current?.focus();
    } else if (!open && el.open) {
      el.close();
    }
  }, [open]);

  const maxAmount = mode === "deposit" ? walletUsdc : withdrawable;
  const usdcLabel = devnet ? "Test USDC" : "Simulated USDC";
  // Without test USDC a deposit cannot happen; the faucet tops the wallet up to the cap.
  const noTestUsdc = devnet && mode === "deposit" && walletUsdc <= 0;
  const canClaim = !!onClaim && mode === "deposit" && walletUsdc < TEST_USDC_CAP;

  const handleClaim = async () => {
    if (claiming || !onClaim) return;
    setClaiming(true);
    setClaim(null);
    setClaim(await onClaim().finally(() => setClaiming(false)));
  };

  const setPct = (pct: number) => {
    const val = Math.floor(maxAmount * pct * 100) / 100;
    setRaw(val > 0 ? val.toFixed(2) : "");
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    const amount = Number(raw);
    setSubmitting(true);
    const err = await onSubmit(mode, amount).finally(() => setSubmitting(false));
    if (err) {
      setError(err);
      inputRef.current?.focus();
      return;
    }
    setRaw("");
    setError(null);
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="tr-dialog"
      aria-labelledby="tr-col-title"
      onCancel={e => {
        e.preventDefault();
        onClose();
      }}
      onClick={e => {
        if (e.target === dialogRef.current) onClose();
      }}
    >
      <form className="tr-dialog-box" onSubmit={handleSubmit} noValidate>
        <div className="tr-dialog-head">
          <h2 id="tr-col-title">{`${marketId} isolated collateral`}</h2>
          <button type="button" className="tr-btn-ghost" onClick={onClose} aria-label="Close collateral dialog">
            Close
          </button>
        </div>

        <p className="small muted tr-dialog-note">
          Margin is isolated to {marketId}. Collateral here never covers positions in other markets.
        </p>

        <div className="tr-seg" role="group" aria-label="Transfer direction">
          <button
            type="button"
            className={`tr-seg-btn${mode === "deposit" ? " active" : ""}`}
            aria-pressed={mode === "deposit"}
            onClick={() => { setMode("deposit"); setError(null); }}
          >
            Deposit
          </button>
          <button
            type="button"
            className={`tr-seg-btn${mode === "withdraw" ? " active" : ""}`}
            aria-pressed={mode === "withdraw"}
            onClick={() => { setMode("withdraw"); setError(null); }}
          >
            Withdraw
          </button>
        </div>

        <dl className="tr-dialog-stats mono">
          <div>
            <dt>{usdcLabel}</dt>
            <dd>{usd(walletUsdc)}</dd>
          </div>
          <div>
            <dt>{`${marketId} collateral`}</dt>
            <dd>{usd(collateral)}</dd>
          </div>
          <div>
            <dt>Withdrawable</dt>
            <dd>{usd(withdrawable)}</dd>
          </div>
        </dl>

        <div className="tr-field">
          <label htmlFor="tr-col-amount">
            <span>{mode === "deposit" ? "Deposit amount (USDC)" : "Withdraw amount (USDC)"}</span>
          </label>
          <div className="tr-input-wrap">
            <input
              ref={inputRef}
              id="tr-col-amount"
              name="amount"
              type="text"
              inputMode="decimal"
              autoComplete="off"
              placeholder="1000.00"
              value={raw}
              aria-invalid={error ? "true" : undefined}
              aria-describedby={error ? "tr-col-error" : "tr-col-hint"}
              onChange={e => { setRaw(e.target.value); setError(null); }}
            />
            <span className="tr-input-unit mono">USDC</span>
          </div>
          <p id="tr-col-hint" className="tr-field-hint muted">
            {mode === "deposit"
              ? `Available ${usdcLabel.toLowerCase()}: ${usd(walletUsdc)}`
              : `Max withdrawable: ${usd(withdrawable)} (excludes unrealized profit)`}
          </p>
          <div className="tr-error-slot" aria-live="polite">
            {(noTestUsdc || canClaim) && (
              <p className="tr-field-hint tr-faucet">
                <span>
                  {noTestUsdc
                    ? "Trading on devnet needs test USDC in this wallet."
                    : `The faucet tops this wallet up to ${usd(TEST_USDC_CAP)} test USDC.`}
                </span>
                {canClaim && (
                  <button type="button" className="tr-mini-btn" disabled={claiming || blocked} aria-busy={claiming || undefined} onClick={handleClaim}>
                    {claiming ? "Signing and confirming…" : "Get test USDC"}
                  </button>
                )}
                {noTestUsdc && onSimulation && (
                  <button type="button" className="tr-link-btn" onClick={onSimulation}>
                    Use Simulation instead
                  </button>
                )}
              </p>
            )}
            {claim?.ok && (
              <p className="tr-field-hint">
                Test USDC received.{" "}
                {claim.signature && <a href={explorerTx(claim.signature)} target="_blank" rel="noreferrer">View transaction</a>}
              </p>
            )}
            {claim && !claim.ok && (
              <p className="tr-field-error fail" role="alert">
                {claim.error ?? "Test USDC could not be claimed."}{" "}
                {claim.errorCode === "InsufficientSol" && (
                  <a href="https://faucet.solana.com/" target="_blank" rel="noreferrer">Get devnet SOL</a>
                )}
                {claim.errorCode !== "InsufficientSol" && claim.signature && (
                  <a href={explorerTx(claim.signature)} target="_blank" rel="noreferrer">View transaction</a>
                )}
              </p>
            )}
            {blocked && <p className="tr-field-hint">Transfers are paused until Solana devnet answers again.</p>}
            {error && (
              <p id="tr-col-error" className="tr-field-error fail" role="alert">
                {error}
              </p>
            )}
          </div>
        </div>

        <div className="tr-pct-row" role="group" aria-label="Quick amount percentages">
          {[0.25, 0.5, 0.75, 1].map(pct => (
            <button key={pct} type="button" className="tr-pct-btn mono" onClick={() => setPct(pct)}>
              {pct === 1 ? "Max" : `${pct * 100}%`}
            </button>
          ))}
        </div>

        <div className="tr-dialog-actions">
          <button type="button" className="tr-btn-ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn-primary" disabled={submitting || blocked || noTestUsdc} aria-busy={submitting || undefined}>
            {submitting ? (devnet ? "Signing and confirming…" : "Submitting…") : mode === "deposit" ? "Deposit USDC" : "Withdraw USDC"}
          </button>
        </div>
      </form>
    </dialog>
  );
}
