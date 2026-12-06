import { Link } from "react-router";
import { DAY, HERO } from "../config";
import { Fail } from "../components/Fail";
import { SectorIcon } from "../components/SectorIcon";
import { sectorsOf, type Loaded, type Print } from "../lib/data";
import { plural, pp } from "../lib/format";

const SolanaLogo = () => (
  <img
    className="solana-logo"
    src="/assets/solana-logo.svg"
    width={88}
    height={13}
    decoding="async"
    alt="Solana"
  />
);

// Hero index tape: a static list of every sector index
function Tape({ print }: { print: Print }) {
  const sectors = sectorsOf(print);
  const heroSector = HERO in print.index ? HERO : sectors[0]?.[0];
  const heroValue = heroSector != null ? print.index[heroSector] : undefined;
  return (
    <>
      <div className="tape-head">
        <div className="value">
          {heroSector ? <><SectorIcon sector={heroSector} />{`${heroSector} ${pp(heroValue)}`}</> : "No sector index"}
        </div>
        <span className="tape-origin"><SolanaLogo /><span>revenue markets</span></span>
        <span className="day">{`Data day ${print.data_day}`}</span>
      </div>
      {sectors.length > 0 ? (
        <ul className="tape" aria-label="Sector indexes">
          {sectors.map(([s, v]) => (
            <li key={s} className={`idx-tile${s === HERO ? " on" : ""}`}>
              <span className="idx-tile-top"><SectorIcon sector={s} /><span className="idx-ticker">{s}</span></span>
              <span className="idx-val">{`${pp(v)} pp`}</span>
            </li>
          ))}
          <li className="idx-tile idx-tile-total">
            <span className="idx-tile-top"><span className="idx-ticker">{`${sectors.length} ${plural(sectors.length, "SECTOR", "SECTORS")}`}</span></span>
            <span className="idx-val">100.00 pp</span>
          </li>
        </ul>
      ) : (
        <p className="small muted" style={{ margin: 0 }}>No sector indexes published for this data day.</p>
      )}
    </>
  );
}

export function Hero({ print }: { print: Loaded<Print> }) {
  return (
    <section id="hero">
      <picture className="hero-bg" id="hero-bg" aria-hidden="true">
        <source media="(max-aspect-ratio: 1/1)" srcSet="/assets/hero-noise-mobile.jpg" />
        <img src="/assets/hero-noise-wide.jpg" width="1376" height="768" fetchPriority="high" decoding="async" alt="" />
      </picture>
      <div className="wrap hero-shell">
        <div className="hero-main hero-text">
          <div className="hero-copy">
            <h1>
              <span className="line-kicker">Unlock new markets.</span>{" "}
              <span className="line-signal">Solana sector <em>revenue.</em></span>
            </h1>
            <p className="lead">Turn protocol cash flows into tradable instruments — daily sector indexes, perpetual markets, and an on-chain revenue oracle.</p>
            <div className="actions">
              <Link className="btn-primary" to="/trade">Start Trading</Link>
            </div>
          </div>
        </div>

        <div id="print" className="hero-tape" aria-busy={print.status === "loading"}>
          {print.status === "loading" ? (
            <>
              <div className="tape-head">
                <div className="value"><span className="skel skel-inline" style={{ width: 96, height: 16 }} /></div>
                <span className="tape-origin"><SolanaLogo /><span>revenue markets</span></span>
                <span className="day">{`Data day ${DAY}`}</span>
              </div>
              <ul className="tape" aria-hidden="true">
                {Array.from({ length: 11 }, (_, i) => (
                  <li key={i} className="idx-tile">
                    <span className="idx-tile-top"><span className="idx-ticker skel" style={{ width: "70%", height: "1.6em" }} /></span>
                    <span className="idx-val"><span className="skel" style={{ width: "85%", height: "1.6em" }} /></span>
                  </li>
                ))}
                <li className="idx-tile idx-tile-total">
                  <span className="idx-tile-top"><span className="idx-ticker skel" style={{ width: "80%", height: "1.6em" }} /></span>
                  <span className="idx-val"><span className="skel" style={{ width: "75%", height: "1.6em" }} /></span>
                </li>
              </ul>
              <span className="sr-only">Loading the daily index.</span>
            </>
          ) : print.status === "error" ? (
            <Fail message={`The daily index of ${DAY} could not be loaded (${print.message}).`} />
          ) : (
            <Tape print={print.data} />
          )}
        </div>
      </div>
    </section>
  );
}
