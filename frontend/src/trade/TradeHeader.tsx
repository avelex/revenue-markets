import { useEffect } from "react";
import { Link } from "react-router";
import { Wordmark } from "../components/Wordmark";
import { short, usd } from "../lib/format";

const REPO = "https://github.com/avelex/revenue-markets";

type Props = {
  connected: boolean;
  walletAddress: string;
  walletUsdc: number;
  menu: boolean;
  setMenu: (open: boolean) => void;
  onConnect: () => void;
  onDisconnect: () => void;
};

export function TradeHeader({ connected, walletAddress, walletUsdc, menu, setMenu, onConnect, onDisconnect }: Props) {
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
            <span className="tr-net-badge" title="Client-side simulation with no on-chain transaction">
              Mock devnet
            </span>
            {connected ? (
              <div className="tr-wallet-group">
                <span className="tr-wallet-bal">
                  {usd(walletUsdc)} <span className="tr-wallet-sim">Simulated USDC</span>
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
          <span className="tr-net-badge">Mock devnet</span>
          {connected ? (
            <>
              <p className="mono small" title={walletAddress}>{`${short(walletAddress)} · ${usd(walletUsdc)} Simulated USDC`}</p>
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
