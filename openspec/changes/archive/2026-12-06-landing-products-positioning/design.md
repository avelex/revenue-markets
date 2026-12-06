# Design

## Context

See `proposal.md` for motivation and positioning goals, and `specs/landing-page/spec.md` for behavior requirements.

The landing page (`frontend/src/landing/Landing.tsx`) currently fetches the daily index and protocol registry once at mount and passes `Loaded<Print>` to `Hero` and `Loaded<Board>` to `Calc`, `Markets`, and `Verify`. Styling lives in a single global stylesheet (`frontend/src/styles.css`) using an obsidian monochrome + Signal Vermilion (`--accent`) palette with `--radius: 2px` sharp print geometry. All `main > section` blocks currently default to `min-height: 100svh`, and `#calc` uses `className="surface"` (`--surface`) against `--ground` sections.

## Goals / Non-Goals

**Goals:**
- Introduce `Products` (`frontend/src/landing/Products.tsx`) as a clean, data-driven block reusing the existing `Loaded<Board>` prop pattern with no additional `fetch` calls.
- Keep vertical pacing tight so adding `#products` after `#hero` gives immediate architectural clarity without burying `#calc` and `#markets` beneath excessive whitespace.
- Maintain visual surface alternation across all six blocks and preserve full responsiveness at `1440px`, `390px`, and `320px` widths plus keyboard navigation.
- Remove the `.line-noise` blur treatment from the Hero H1 since the new two-line headline ("Unlock new markets. / Solana sector revenue.") no longer uses a blurred-noise metaphor.

**Non-Goals:**
- Adding new routes, subpages, or interactive forms on the landing page.
- Changing data files, pipeline outputs, `/trade`, or the `Calc`, `Markets`, `Verify`, and `Closing` mechanics.
- Displaying deployment status badges or leverage/margin parameters inside `#products`.

## Decisions

### 1. Placement and vertical sizing of `#products`
- **Decision:** Render `<Products data={board} />` immediately after `<Hero print={print} />` and override `min-height` on `#products` (`min-height: auto`) with tight editorial vertical padding rather than inheriting `min-height: 100svh`.
- **Rationale:** Judges scanning top-down immediately see the three-instrument stack before diving into the calculation diagram and market board, while keeping `#calc` within one short scroll.
- **Alternatives considered:**
  - *Full-viewport `100svh` section:* Rejected because three concise cards would leave a large empty vertical band on desktop screens.
  - *Placing `#products` after `#markets`:* Rejected because it breaks the direct `Markets -> Verify` bridge (`Verify records` CTA in the 12th sector grid cell) and delays explaining the oracle and three-instrument framing.

### 2. Surface alternation across six blocks
- **Decision:** Give `#products` `className="surface"` (`--surface`), shift `#calc` to `--ground` (remove `className="surface"`), give `#markets` `className="surface"`, and keep `#verify` on `--ground` before the `footer.closing` band.
- **Rationale:** Preserves clean visual separation between every pair of adjacent sections (`ground -> surface -> ground -> surface -> ground -> footer`) without adding borders or heavy boxes. Note: `Calc.tsx` uses `--ground` (`PAPER`) for arrow-label backing boxes inside the SVG (`Calc.tsx:8, 36, 86`), which matches even better once `#calc` sits on `--ground`!
- **Alternatives considered:**
  - *Leaving `#calc` on `.surface` and putting `#products` on `--ground`:* Creates two consecutive `--ground` blocks (`#hero` fades into `--ground` at its bottom edge), blurring the boundary between Hero and Products.

### 3. Hero headline typography and copy
- **Decision:** Replace `.line-noise` blur (`text-shadow` fuzz) with a clean, crisp hierarchy: line 1 (`Unlock new markets.`) in `--muted` (or crisp secondary ink without blur), line 2 (`Solana sector <em>revenue.</em>`) in `--ink` with `--accent` on `revenue.`. Update the lead sentence to:
  > Turn protocol cash flows into tradable instruments — daily sector indexes, perpetual markets, and an on-chain revenue oracle.
  Update the tape origin text next to `<SolanaLogo />` from `sector perps` to `revenue markets`.
- **Rationale:** Keeps the editorial two-tone visual rhythm of the darkroom Hero without making "Unlock new markets." look out-of-focus, places "Solana" directly in the H1 on the first screen, and eliminates the inaccurate "zero trading fees" claim.

### 4. Card structure and data binding in `Products.tsx`
- **Decision:** Use a 3-column architectural CSS grid (`grid-template-columns: repeat(3, minmax(0, 1fr))` on desktop, collapsing to 1 column at `<= 900px` / `<= 768px`) with 1px `--rule` framing, sharp `2px` radius, and zero status badges:
  1. `01 / BENCHMARK` — **Revenue Index**: dynamic mono fact line computed from `board` when `data.status === "ready"` (`${sectorCount} sectors · ${protocolCount} protocols · ${millions(total)} / ${WINDOW}d`). When loading or error, omit the numeric fact line cleanly (no hardcoded fallback numbers). Link: `Explore indexes` (`<a href="#markets">`).
  2. `02 / TRADING` — **Perpetual Markets**: static architectural fact line (`Long / short · Daily funding · Index-settled`). Link: `Start trading` (`<Link to="/trade">`).
  3. `03 / INFRASTRUCTURE` — **Revenue Oracle**: static architectural fact line (`Daily on-chain feed · Tx-verifiable · Open`). Link: `Verify records` (`<a href="#verify">`).
- **Rationale:** Every card follows the same vertical rhythm (mono eyebrow -> `h3` title -> concise description -> bottom-aligned mono fact strip + action link), enforces `Values come from the published files`, and uses semantic links (`<a>` for in-page anchors, React Router `<Link>` for `/trade`).

### 5. Navigation and Footer alignment
- **Decision:** Add `"products"` as the first entry in `SECTIONS` in `Header.tsx` (so both desktop nav, IntersectionObserver active highlight, and mobile drawer include `Products`), add `<li><a href="#products">Products</a></li>` to `Footer.tsx`, and update the footer summary sentence to:
  > Sector revenue markets on Solana. Daily revenue indexes, perpetual contracts, and an open on-chain oracle.
- **Rationale:** Keeps header, mobile menu, scrollspy, and footer synchronized with the 6-block structure and removes residual "perps-only" framing from the footer summary while preserving the required devnet note in `.footer-legal`.

## Risks / Trade-offs

- **[Risk] Three cards could read as unfocused scope to hackathon judges ("pick one wedge")** -> Mitigation: Frame the section heading (`One revenue layer, three instruments`) and intro around a single layered primitive where the Index, Perps, and Oracle depend on each other, and link every card to a live proof/action on the site.
- **[Risk] Changing `#calc` from `.surface` to `--ground` might affect contrast of subtle elements inside `#calc`** -> Mitigation: Verify `Calc` SVG dots, arrows, `.filter-canvas`, and `.worked-bar` visually at desktop and mobile widths; arrow label masks already use `var(--ground)`, which improves contrast alignment.
- **[Risk] Header nav crowding on narrow desktop viewports after adding `Products`** -> Mitigation: Check `1440px`, `1024px`, `768px`, `390px`, and `320px` viewports to confirm zero wrapping or overflow before the mobile menu breakpoint.
