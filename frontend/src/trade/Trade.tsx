import { useEffect } from "react";
import { Link } from "react-router";
import { Wordmark } from "../components/Wordmark";

/** Placeholder until the trading interface exists. */
export function Page({ title, text }: { title: string; text: string }) {
  // A route change resets nothing by itself: name the tab after the view, and give it back on leaving.
  useEffect(() => {
    const landing = document.title;
    document.title = `${title} · REM`;
    return () => { document.title = landing; };
  }, [title]);
  return (
    <>
      <header className="site-header nav">
        <div className="wrap header-inner">
          <Link className="brand" to="/" aria-label="REM"><Wordmark /></Link>
        </div>
      </header>
      <main>
        <section>
          <div className="wrap">
            <div className="section-head">
              <h1 tabIndex={-1} ref={h => { h?.focus(); }}>{title}</h1>
              <p className="muted">{text}</p>
            </div>
            <p><Link to="/">Back to the landing page</Link></p>
          </div>
        </section>
      </main>
    </>
  );
}

export default function Trade() {
  return <Page title="Trading is not open yet" text="The sector revenue markets are not open for trading yet. Until they open, you can follow the indexes on the landing page." />;
}
