import { Link } from "react-router";

export function Closing() {
  return (
    <div className="cta-grid">
      <div className="cta-copy">
        <h2>Take a side on a Solana sector's revenue</h2>
        <p className="cta-lead">The index is the measured fact; the perp price is the bet on where it goes next.</p>
        <div className="actions">
          <Link className="btn-primary" to="/trade">Start Trading</Link>
        </div>
      </div>
      <div className="cta-media">
        <img src="/assets/cta-signal.jpg" srcSet="/assets/cta-signal-800.jpg 800w, /assets/cta-signal.jpg 1376w" sizes="(max-width: 900px) 100vw, 50vw" width="1376" height="768" loading="lazy" decoding="async" alt="High-angle grainy black-and-white photograph of an empty crosswalk cut by a sharp diagonal beam of light" />
      </div>
    </div>
  );
}
