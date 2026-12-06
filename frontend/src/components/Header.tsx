import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Wordmark } from "./Wordmark";

const REPO = "https://github.com/avelex/revenue-markets";
const SECTIONS = ["products", "markets", "verify"];

type Props = { menu: boolean; setMenu: (open: boolean) => void };

export function Header({ menu, setMenu }: Props) {
  const [current, setCurrent] = useState<string | null>(null);

  // The nav marks the section on screen
  useEffect(() => {
    const watch = new IntersectionObserver(hits => {
      for (const h of hits) if (h.isIntersecting) setCurrent(h.target.id);
    }, { rootMargin: "-50% 0px -50% 0px" });
    document.querySelectorAll("main > section, footer#start").forEach(sec => watch.observe(sec));
    return () => watch.disconnect();
  }, []);

  // Mobile menu drawer: Escape and a wide window close it
  useEffect(() => {
    if (!menu) return;
    // Escape hides the focused link, so focus goes back to the button that opened the menu
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setMenu(false); document.getElementById("nav-toggle")?.focus(); } };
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
      <header className="site-header nav">
        <a className="skip-link" href="#hero">Skip to content</a>
        <div className="wrap header-inner">
          <a className="brand" href="#hero" aria-label="REM">
            <Wordmark />
          </a>
          <div className="nav-right">
            <nav aria-label="Page">
              {SECTIONS.map(id => (
                <a key={id} href={`#${id}`} aria-current={current === id ? "true" : undefined}>{id[0].toUpperCase() + id.slice(1)}</a>
              ))}
              <a href={REPO}>GitHub</a>
            </nav>
            <Link className="nav-cta" to="/trade">Start trading</Link>
            <button type="button" className="nav-toggle" id="nav-toggle" aria-expanded={menu} aria-controls="mobile-menu" onClick={() => setMenu(!menu)}>
              <span className="btn-labels">
                <span data-hidden={menu ? "" : undefined} aria-hidden={menu || undefined}>Menu</span>
                <span data-hidden={!menu ? "" : undefined} aria-hidden={!menu || undefined}>Close</span>
              </span>
            </button>
          </div>
        </div>
      </header>
      <nav className="mobile-drawer" id="mobile-menu" aria-label="Mobile menu" hidden={!menu}>
        <a href="#products" onClick={close}>Products</a>
        <a href="#markets" onClick={close}>Markets</a>
        <a href="#verify" onClick={close}>Verify</a>
        <a href={REPO} onClick={close}>GitHub</a>
        <Link to="/trade" onClick={close}>Start trading</Link>
      </nav>
    </>
  );
}
