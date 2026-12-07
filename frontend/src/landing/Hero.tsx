import { useEffect, useRef } from "react";
import { Link } from "react-router";
import { HERO } from "../config";
import { Fail } from "../components/Fail";
import { ContourGround } from "../components/ContourGround";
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
          {heroSector ? <><SectorIcon sector={heroSector} />{`${heroSector} ${pp(heroValue)}\u00a0pp`}</> : "No sector index"}
        </div>
        <span className="tape-origin"><SolanaLogo /><span>revenue markets</span></span>
        <span className="day">{`Data day ${print.data_day}`}</span>
      </div>
      {sectors.length > 0 ? (
        <ul className="tape" aria-label="Sector indexes">
          {sectors.map(([s, v]) => (
            <li key={s} className={`idx-tile${s === HERO ? " on" : ""}`}>
              <span className="idx-tile-top"><SectorIcon sector={s} /><span className="idx-ticker">{s}</span></span>
              <span className="idx-val">{`${pp(v)}\u00a0pp`}</span>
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

// The headline ripples under the pointer (taste-skill moment liquid-type, loaded from public/assets).
function useLiquidType() {
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let destroy: (() => void) | undefined, live = true;
    (window as unknown as { __momentsManual?: boolean }).__momentsManual = true;
    // an absolute URL, so the dev server serves the public file as is instead of refusing it as a source import
    const src = new URL("/assets/moments/moments.js", location.origin).href;
    import(/* @vite-ignore */ src)
      .then((m: { mount: (el: Element) => Promise<{ destroy?: () => void } | null> }) => m.mount(el))
      .then(h => { if (live) destroy = h?.destroy; else h?.destroy?.(); })
      .catch(() => {});
    return () => { live = false; destroy?.(); };
  }, []);
  return ref;
}

export function Hero({ print }: { print: Loaded<Print> }) {
  const h1 = useLiquidType();
  return (
    <section id="hero" className="hero" data-enter>
      <ContourGround />
      <div className="wrap hero-shell">
        <div className="hero-copy hero-text">
          <p className="hero-eyebrow">Perpetual markets on Solana sector revenue</p>
          <h1 ref={h1} className="mo-lt__type" data-moment="liquid-type">Solana revenue, unlocked for trading</h1>
          <p className="lead">Protocol cash flows become daily sector indexes, perpetual markets, and an on-chain revenue oracle.</p>
          <div className="actions">
            <Link className="btn-primary" to="/trade">Start trading</Link>
          </div>
        </div>

        <div id="print" className="hero-tape" aria-busy={print.status === "loading"}>
          {print.status === "loading" ? (
            <>
              <div className="tape-head">
                <div className="value"><span className="skel skel-inline" style={{ width: 145, height: 16 }} /></div>
                <span className="tape-origin"><SolanaLogo /><span>revenue markets</span></span>
                <span className="day"><span className="skel skel-inline" style={{ width: "19ch", height: "1em" }} /></span>
              </div>
              <ul className="tape" aria-hidden="true">
                {Array.from({ length: 11 }, (_, i) => (
                  <li key={i} className="idx-tile">
                    <span className="idx-tile-top"><span className="idx-ticker skel" style={{ width: "70%", height: "1.4em" }} /></span>
                    <span className="idx-val"><span className="skel" style={{ width: "85%", height: "1.4em" }} /></span>
                  </li>
                ))}
                <li className="idx-tile idx-tile-total">
                  <span className="idx-tile-top"><span className="idx-ticker skel" style={{ width: "80%", height: "1.4em" }} /></span>
                  <span className="idx-val"><span className="skel" style={{ width: "75%", height: "1.4em" }} /></span>
                </li>
              </ul>
              <span className="sr-only">Loading the daily index.</span>
            </>
          ) : print.status === "error" ? (
            <Fail message={print.message} />
          ) : (
            <Tape print={print.data} />
          )}
        </div>
      </div>
    </section>
  );
}
