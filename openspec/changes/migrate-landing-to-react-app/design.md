# Design

## Context

See `proposal.md` for motivation. The facts that shape the approach:

- `index.html` has three parts: 1,430 lines of CSS, static markup for six blocks plus header and footer, and a 716-line ES module. The module builds DOM with two helpers (`el`, `svg`), draws charts as SVG by hand and uses no library.
- Each block has its own draw function (`hero`, `flow`, `worked`, `board`, `chart`, `examples`, `drilldown`, `showRow`). Each decides by itself what to render on a load error.
- Data comes from relative paths under the repository root: `registry/protocols.json`, `data/<day>/index.json`, `data/examples.json` at start, and `data/<day>/rows.jsonl` and `data/<day>/tx/<id>.jsonl` on demand in the verify block. `data/` is 18 MB and grows with each daily run. The data day is a constant (`DAY = "2026-11-30"`).
- The module ends with two `console.assert` self-checks for `amount` and `short`.
- The repository is private, has no hosting configuration and no CI. There is no stored screenshot baseline: `shots/` and `.hallmark/` are empty.
- The `landing-page` spec (22 requirements) stays the acceptance contract for the page.

## Goals / Non-Goals

**Goals:**

- The ported page is indistinguishable from the current one: same markup structure, class names, copy, styles and interaction.
- Blocks can be rendered with fixture data from outside, without editing them. This is what the later `state-machine` workbenches and the trading page need.
- The line chart is a reusable component.

**Non-Goals:**

- Any redesign, copy edit or accessibility fix. Findings go to the later skill pass.
- Server rendering, a data-fetching library, a state library, a CSS framework or a component library.
- A shared design-token layer beyond the CSS custom properties that already exist.

## Decisions

### 1. Vite, React, TypeScript, React Router

A client-only single-page application. The data is static files and the trading page will be wallet-driven client code, so server rendering buys nothing. React Router gives `/` and `/trade` real addresses in history mode.

Alternatives: Next.js (a server and a framework layer for two static routes); two Vite entry points without a router (the user asked for a route, and shared header, wallet state and navigation without reload will matter once trading exists).

`pnpm` is the package manager; it is installed locally and nothing in the repository argues for another.

### 2. Layout

```
frontend/
  index.html            head tags and font links from the current page
  vite.config.ts
  public/
    assets/             moved from the repository root
    data      -> ../../data        (symlink)
    registry  -> ../../registry    (symlink)
  src/
    main.tsx            router: "/", "/trade", "*"
    styles.css          the current <style> block, verbatim
    config.ts           DAY, NAME, WINDOW, HERO
    lib/format.ts       pp, int, usd, compact, millions, pct, size, short, amount, addDays, shortDate
    lib/data.ts         text, json, jsonl, rowsOf with its Map cache, load hooks
    components/         Header, Footer, Wordmark, SectorIcon, SectorSprite, LineChart
    landing/            Landing, Hero, Calc, Markets, Examples, Verify, Closing
    trade/Trade.tsx     placeholder
    NotFound.tsx
```

One folder per page, shared pieces in `components/`. No deeper nesting until a second consumer appears.

### 3. CSS moves verbatim into one global file

Class names in JSX stay the same as in the current markup. This is the only way to keep pixel parity cheaply, and it keeps the diff reviewable: the CSS is a move, not a rewrite.

Alternatives: CSS modules or Tailwind. Both force a rewrite of 1,430 lines and make parity unverifiable. Splitting the file per component can happen later, when the skill pass touches the styles anyway.

### 4. Data is loaded at the page, blocks take props

`Landing` owns the three initial loads and hands each block a value of one shape:

```ts
type Loaded<T> = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; data: T };
```

Blocks do not call `fetch`. The loading skeleton and the "could not be loaded … Reload the page." message that each draw function renders today become the `loading` and `error` branches of the block.

`Verify` is the exception because it loads on demand (rows when it nears the viewport, a transaction list when a row is chosen). It takes its two loaders as props with the real ones as defaults. The module-level `Map` cache and the `turn` counter that discards stale responses are kept.

A plain `useEffect` hook is enough: three files at start, no refetch, no mutation. Alternative: TanStack Query, which earns its place when the trading page polls chain state, not now.

### 5. Charts become components that render SVG as JSX

`lineChart` returns an SVG tree built from data and a width; that is already a pure render function, so it maps directly onto a component with the same parameters. The flow diagram and the board chart follow. Width comes from a `useWidth(ref)` hook that wraps the existing `ResizeObserver` logic of `onWidth`.

Pointer interaction that today mutates SVG attributes directly (the synced crosshair of `wireSync`, the board chart readout) becomes state in the owning block: one hovered index, passed to the charts that share it.

Alternative considered: keep the imperative draw functions and mount them into a `ref` from `useEffect`. It is the smallest port, but it leaves two rendering models in the app and gives the trading page nothing to reuse. Rejected for the charts; no chart library is added either, since the charts are small and their look is part of the design.

### 6. Published data reaches the app through symlinks

`frontend/public/data` and `frontend/public/registry` are symlinks to the root directories. The fetch paths stay `data/...` and `registry/...`, now resolved from the site root (`/data/...`). The indexer is untouched, and the page still reads only files published in the repository.

Alternatives: copy the files into `frontend/public` (18 MB duplicated and stale after each daily run); fetch from `raw.githubusercontent.com` (fails while the repository is private and makes local development depend on pushed data).

### 7. Links

- Trading actions use the router's `Link` to `/trade`.
- Block links stay plain `<a href="#markets">`; the browser handles them. Because the blocks render after the script runs, the landing page scrolls to `location.hash` once after its first render, so `/#verify` still opens at the block.
- The header's current-section marker keeps its `IntersectionObserver`, inside an effect in `Header`.
- The mobile drawer keeps its behavior (Escape closes, `inert` on the rest of the page, closes above 768 px) with `open` as state.

### 8. Trading page and unknown addresses

`/trade` renders the shared header brand, one heading, one sentence and a link to `/`. No wallet code, no dependency on Solana libraries. `*` renders a not-found message with the same link.

### 9. Checks

- The two `console.assert` lines become one `lib/format.test.ts` run by Vitest. No component tests in this change: the acceptance check for a 1:1 port is visual and behavioral parity.
- `tsc --noEmit` and `vite build` must pass.
- Parity: before any block is ported, screenshots of the current page are taken per block at 1440 px and 390 px width. Each ported block is compared against them. The baseline is working material and is not committed.

## Risks / Trade-offs

- [Symlinks are not followed by the dev server or are copied as links by the build] → Verified in the first task group, before any porting. Fallback: a `predev`/`prebuild` script that copies `data/` and `registry/` into `public/`, with those copies ignored by git.
- [Symlinks break on Windows checkouts] → Accepted; the project is developed on macOS and no Windows contributor exists. The same fallback applies.
- [History-mode routing needs a host that serves `index.html` for unknown paths; GitHub Pages does not] → Hosting is out of scope. `vite dev` and `vite preview` both serve the fallback, which is what the `web-app` scenarios are checked against. The hosting change has to pick a host with a fallback rule.
- [Subtle visual drift from JSX whitespace, attribute casing in SVG, or re-render timing of charts] → Per-block screenshot comparison at two widths, plus a check of hover, focus and reduced-motion behavior for each interactive block.
- [The port turns into a redesign] → The rule for this change is that any difference from the baseline is a bug. Improvements are written down for the skill pass and not applied.
- [The page does not match its spec in places today] → Observed while reading the page: the hero offers one action where the spec requires a secondary action to the verify block; the hero lead says "zero trading fees" while `perp-market` defines a taker fee; the actions say "Start Trading" without naming devnet; the one-pager link points at a private repository. The port preserves the page as it is. These are not fixed here and should get their own change.
- [The placeholder at `/trade` contradicts the landing page's "live on devnet" wording] → Already true today, since `trade.html` is missing. The `landing-page` rule that the page is published only when the trading page exists still stands; a placeholder does not satisfy it.

## Migration Plan

1. Build `frontend/` beside the current page. The root `index.html` keeps working throughout and is the parity reference.
2. When every block passes parity, delete the root `index.html` and update `README.md`.
3. Rollback is a `git revert` of the removal commit; nothing is deployed, so there is no live traffic to move.
