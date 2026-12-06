import { Link } from "react-router";
import { SectorDial } from "../components/SectorDial";
import type { Loaded, Print } from "../lib/data";

export function Closing({ print }: { print: Loaded<Print> }) {
  return (
    <div className="cta-grid">
      <div className="cta-copy">
        <h2>Take a side on a Solana sector's revenue</h2>
        <p className="cta-lead">The index is the measured fact; the perp price is the bet on where it goes next.</p>
        <div className="actions">
          <Link className="btn-primary" to="/trade">Start Trading</Link>
        </div>
      </div>
      <SectorDial index={print.status === "ready" ? print.data.index : null} className="cta-dial" />
    </div>
  );
}
