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
          <li className="product-card">
            <div className="product-body">
              <p className="product-role mono">01 / BENCHMARK</p>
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

          <li className="product-card">
            <div className="product-body">
              <p className="product-role mono">02 / TRADING</p>
              <h3>Perpetual Markets</h3>
              <p className="product-desc">
                Go long or short a sector's share of Solana revenue without token unlocks or market beta. Funding and liquidations anchor to the daily index.
              </p>
            </div>
            <div className="product-foot">
              <p className="product-meta mono">Long / short · Daily funding · Index-settled</p>
              <Link className="product-link" to="/trade">
                Start trading <span aria-hidden="true">→</span>
              </Link>
            </div>
          </li>

          <li className="product-card">
            <div className="product-body">
              <p className="product-role mono">03 / INFRASTRUCTURE</p>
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
