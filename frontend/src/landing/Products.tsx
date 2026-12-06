import { Link } from "react-router";
import { WINDOW } from "../config";
import type { Board, Loaded } from "../lib/data";
import { millions, plural, sum } from "../lib/format";

function indexFactOf(data: Loaded<Board>): string | null {
  if (data.status !== "ready") return null;
  const [print, registry] = data.data;
  const sectorCount = Object.keys(print.index).length;
  const registered = registry.filter(p => p.id in print.window_revenue);
  if (sectorCount === 0 || registered.length === 0) return null;
  const total = sum(registered.map(p => Number(print.window_revenue[p.id]) || 0));
  return `${sectorCount} ${plural(sectorCount, "sector", "sectors")} · ${registered.length} ${plural(registered.length, "protocol", "protocols")} · ${millions(total)} / ${WINDOW}d`;
}

// Line drawings for the instrument posters (stroke only, drawn in the poster's ink)
const POSTER_ICONS = {
  index: (
    <svg className="poster-icon" width="96" height="72" viewBox="0 0 96 72" fill="none" aria-hidden="true">
      <path d="M4 68h88" />
      <path d="M10 68V52l10-3v19M30 68V44l10-3v27M50 68V33l10-3v38M70 68V18l10-3v53" />
      <path d="M8 40 L36 26 L52 30 L84 6" strokeDasharray="2 5" />
      <path d="M76 6h8v8" />
    </svg>
  ),
  perps: (
    <svg className="poster-icon" width="96" height="72" viewBox="0 0 96 72" fill="none" aria-hidden="true">
      <path d="M6 56 L22 30 L34 44 L50 14 L62 34 L76 20 L90 40" />
      <path d="M50 14V2M44 8l6-6 6 6" />
      <path d="M62 34v28M56 56l6 6 6-6" />
      <path d="M6 66h84" strokeDasharray="2 5" />
    </svg>
  ),
  oracle: (
    <svg className="poster-icon" width="96" height="72" viewBox="0 0 96 72" fill="none" aria-hidden="true">
      <circle cx="48" cy="36" r="6" />
      <circle cx="48" cy="36" r="16" strokeDasharray="20 6" />
      <circle cx="48" cy="36" r="26" strokeDasharray="34 8" />
      <circle cx="48" cy="36" r="34" strokeDasharray="2 5" />
      <path d="M54 36h40M88 30l6 6-6 6" />
    </svg>
  ),
};

export function Products({ data }: { data: Loaded<Board> }) {
  const indexFact = indexFactOf(data);

  return (
    <section id="products" className="surface">
      <div className="wrap">
        <div className="section-head">
          <h2>One revenue layer, three instruments</h2>
          <p className="muted">
            Major Solana protocols earn tens of millions a month. REM turns that cash flow into a daily benchmark, a perpetual market, and an open settlement feed.
          </p>
        </div>

        <ol className="products-grid">
          <li className="product-card poster-index">
            <div className="product-body">
              <div className="poster-top">
                <p className="product-role mono">01 / BENCHMARK</p>
                <span className="poster-side mono" aria-hidden="true">Solana revenue markets</span>
              </div>
              {POSTER_ICONS.index}
              <h3>Revenue Index</h3>
              <p className="product-desc">
                Daily share of protocol revenue across major Solana sectors over a {WINDOW}-day window, computed from public chain data.
              </p>
            </div>
            <div className="product-foot">
              {indexFact && <p className="product-meta mono">{indexFact}</p>}
              <a className="product-link" href="#markets">
                Explore indexes <span aria-hidden="true">→</span>
              </a>
            </div>
          </li>

          <li className="product-card poster-perps">
            <div className="product-body">
              <div className="poster-top">
                <p className="product-role mono">02 / TRADING</p>
                <span className="poster-side mono" aria-hidden="true">Solana revenue markets</span>
              </div>
              {POSTER_ICONS.perps}
              <h3>Perpetual Markets</h3>
              <p className="product-desc">
                Go long or short a sector's share of Solana revenue without token emissions or market beta. Funding and liquidations anchor to the daily index.
              </p>
            </div>
            <div className="product-foot">
              <p className="product-meta mono">Long / short · Daily funding · Index-settled</p>
              <Link className="product-link" to="/trade">
                Start trading <span aria-hidden="true">→</span>
              </Link>
            </div>
          </li>

          <li className="product-card poster-oracle">
            <div className="product-body">
              <div className="poster-top">
                <p className="product-role mono">03 / INFRASTRUCTURE</p>
                <span className="poster-side mono" aria-hidden="true">Solana revenue markets</span>
              </div>
              {POSTER_ICONS.oracle}
              <h3>Revenue Oracle</h3>
              <p className="product-desc">
                Immutable daily index published on Solana with verifiable commitments over revenue records. An open settlement feed for perps, prediction markets, and vaults.
              </p>
            </div>
            <div className="product-foot">
              <p className="product-meta mono">Daily on-chain feed · Tx-verifiable · Open</p>
              <a className="product-link" href="#verify">
                Verify records <span aria-hidden="true">→</span>
              </a>
            </div>
          </li>
        </ol>
      </div>
    </section>
  );
}
