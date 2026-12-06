import { useEffect, useRef } from "react";

// The page palette, read from the tokens on :root (styles.css), so a palette variant recolours the lines too.
function palette() {
  const css = getComputedStyle(document.documentElement), v = (n: string) => css.getPropertyValue(n).trim();
  return { bg: v("--ground"), surface: v("--surface"), ink: v("--ink"), muted: v("--muted"), accent: v("--accent"), accentInk: v("--accent-ink") };
}
// Still lines (speed 0), quiet where the headline sits. A drifting ground would need a pause control (landing-page spec).
const PARAMS = { speed: 0, calmX: 0.5, calmY: 0.4, calm: 0.85, opacity: 0.4, levels: 22 };

/** Topographic contour ground: the taste-skill `contour-lines` effect (public/assets/effects), drawn into its own layer. */
export function ContourGround() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let live = true;
    // an absolute URL, so the dev server serves the public file as is instead of refusing it as a source import
    const src = new URL("/assets/effects/fx.js", location.origin).href;
    // mount only while this effect is live; a cleanup that runs first (StrictMode) never mounts at all
    const api = import(/* @vite-ignore */ src)
      .then((fx: { mount: (el: Element, id: string, o: object) => Promise<{ pause: () => void; destroy: () => void }> }) =>
        live ? fx.mount(el, "contour-lines", { palette: palette(), params: PARAMS, seed: 21 }) : null)
      // speed 0 draws the same frame forever: pause the frame loop. A paused effect still draws once on show and on resize.
      .then(a => { a?.pause(); return a; })
      .catch(() => null);
    return () => { live = false; api.then(a => a?.destroy()); };
  }, []);
  return <div ref={ref} className="hero-ground" aria-hidden="true" />;
}
