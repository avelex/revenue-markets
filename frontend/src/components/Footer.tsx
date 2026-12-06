import type { ReactNode } from "react";
import { Link } from "react-router";
import { NAME } from "../config";
import { Wordmark } from "./Wordmark";

export function Footer({ inert, children }: { inert?: boolean; children?: ReactNode }) {
  return (
    <footer id="start" className="closing site-footer" inert={inert}>
      <div className="wrap">
        {children}
        <div className="footer-bottom">
          <div className="footer-inner">
            <div className="footer-about">
              <a className="footer-wordmark" href="#hero" aria-label="REM"><Wordmark /></a>
              <p>Sector revenue markets on Solana: a daily Revenue Index, Perpetual Markets, and an on-chain Revenue Oracle.</p>
            </div>
            <nav className="footer-cols" aria-label="Footer">
              <div>
                <p>Page</p>
                <ul>
                  <li><a href="#products">Products</a></li>
                  <li><a href="#markets">Markets</a></li>
                  <li><a href="#verify">Verify</a></li>
                  <li><Link to="/trade">Start trading</Link></li>
                </ul>
              </div>
              <div>
                <p>Project</p>
                <ul>
                  <li><a href="https://github.com/avelex/revenue-markets/blob/main/One-Pager.md">One-pager: limitations, landscape and next steps</a></li>
                  <li><a href="https://github.com/avelex/revenue-markets">Repository</a></li>
                  <li><a href="https://github.com/avelex/revenue-markets/blob/main/LICENSE">Apache 2.0 licence</a></li>
                </ul>
              </div>
            </nav>
          </div>
          <div className="footer-legal">
            <p>&copy; 2026 <span>{NAME}</span></p>
            <p>The market runs on Solana devnet. Nothing on this page is financial advice.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
