import { useEffect } from "react";
import { Link } from "react-router";
import { Wordmark } from "../components/Wordmark";
import { short, usd } from "../lib/format";
import type { TradeMode } from "./Trade";

const REPO = "https://github.com/avelex/revenue-markets";

type Props = {
  mode: TradeMode;
  onMode: (m: TradeMode) => void;
  connected: boolean;
  walletAddress: string;
  walletUsdc: number;
  menu: boolean;
  setMenu: (open: boolean) => void;
  onConnect: () => void;
  onDisconnect: () => void;
};

const DISCLOSURE: Record<TradeMode, { badge: string; title: string; usdc: string }> = {
  devnet: { badge: "Solana devnet · test USDC, no value", title: "Orders and transfers are devnet transactions your wallet signs", usdc: "Test USDC" },
  simulation: { badge: "Simulation · no on-chain transaction", title: "Client-side simulation with no on-chain transaction", usdc: "Simulated USDC" },
};

function ModeSwitch({ mode, onMode }: { mode: TradeMode; onMode: (m: TradeMode) => void }) {
  return (
    <div className="tr-mode-switch" role="group" aria-label="Execution mode">
      {(["devnet", "simulation"] as const).map(m => (
        <button key={m} type="button" className={`tr-mode-btn${mode === m ? " active" : ""}`} aria-pressed={mode === m} onClick={() => onMode(m)}>
          {m === "devnet" ? "Devnet" : "Simulation"}
        </button>
      ))}
    </div>
  );
}

export function TradeHeader({ mode, onMode, connected, walletAddress, walletUsdc, menu, setMenu, onConnect, onDisconnect }: Props) {
  const d = DISCLOSURE[mode];
  useEffect(() => {
    if (!menu) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMenu(false); };
    const wide = matchMedia("(min-width: 769px)");
    const onWide = () => setMenu(false);
    document.addEventListener("keydown", onKey);
    wide.addEventListener("change", onWide);
    return () => {
      document.removeEventListener("keydown", onKey);
      wide.removeEventListener("change", onWide);
    };
  }, [menu, setMenu]);

  const close = () => setMenu(false);

  return (
    <>
      <header className="site-header tr-header">
        <a className="skip-link" href="#trade-main">Skip to trading workspace</a>
        <div className="tr-header-inner">
          <div className="tr-header-left">
            <Link className="brand" to="/" aria-label="REM home">
              <Wordmark />
            </Link>
            <nav aria-label="Trading navigation">
              <Link to="/trade" aria-current="page">Trade</Link>
              <Link to="/#markets">Markets</Link>
              <Link to="/#verify">Verify</Link>
              <a href={REPO}>GitHub</a>
            </nav>
          </div>
          <div className="tr-header-right">
            <ModeSwitch mode={mode} onMode={onMode} />
            <span className="tr-net-badge" title={d.title}>
              {d.badge}
            </span>
            {connected ? (
              <div className="tr-wallet-group">
                <span className="tr-wallet-bal">
                  {usd(walletUsdc)} <span className="tr-wallet-sim">{d.usdc}</span>
                </span>
                <span className="tr-wallet-addr mono" title={walletAddress}>
                  {short(walletAddress)}
                </span>
                <button type="button" className="tr-btn-ghost" onClick={onDisconnect}>
                  Disconnect
                </button>
              </div>
            ) : (
              <button type="button" className="tr-btn-ghost tr-connect-btn" onClick={onConnect}>
                Connect Wallet
              </button>
            )}
            <button
              type="button"
              className="nav-toggle"
              aria-expanded={menu}
              aria-controls="trade-mobile-menu"
              onClick={() => setMenu(!menu)}
            >
              <span className="btn-labels">
                <span data-hidden={menu ? "" : undefined} aria-hidden={menu || undefined}>Menu</span>
                <span data-hidden={!menu ? "" : undefined} aria-hidden={!menu || undefined}>Close</span>
              </span>
            </button>
          </div>
        </div>
      </header>
      <nav className="mobile-drawer" id="trade-mobile-menu" aria-label="Mobile menu" hidden={!menu}>
        <Link to="/trade" aria-current="page" onClick={close}>Trade</Link>
        <Link to="/#markets" onClick={close}>Markets</Link>
        <Link to="/#verify" onClick={close}>Verify</Link>
        <a href={REPO} onClick={close}>GitHub</a>
        <div className="tr-drawer-wallet">
          <ModeSwitch mode={mode} onMode={m => { onMode(m); close(); }} />
          <span className="tr-net-badge">{d.badge}</span>
          {connected ? (
            <>
              <p className="mono small" title={walletAddress}>{`${short(walletAddress)} · ${usd(walletUsdc)} ${d.usdc}`}</p>
              <button type="button" className="tr-btn-ghost" onClick={() => { onDisconnect(); close(); }}>
                Disconnect wallet
              </button>
            </>
          ) : (
            <button type="button" className="btn-primary" onClick={() => { onConnect(); close(); }}>
              Connect Wallet
            </button>
          )}
        </div>
      </nav>
    </>
  );
}
