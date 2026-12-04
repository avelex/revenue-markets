# Proposal

## Why

The landing page is one 2,358-line `index.html` with inline CSS and imperative DOM code, and the trading page it links to (`trade.html`) does not exist. The trading page needs wallet state, forms and live position data, which a single hand-written HTML file cannot carry, so the page has to become an application before trading work starts.

## What Changes

- Add a `frontend/` application (Vite, React, TypeScript) that serves the landing page at `/` and a trading page at `/trade`.
- Port the landing page into React components, one per block, with the same markup, copy, styles and behavior. The port is 1:1: no visual or copy change is intended.
- Rewrite the hand-drawn SVG charts (`lineChart`, the four-stage flow diagram) as components, so the trading page can reuse the line chart.
- Load data only at the page level and pass it to the blocks as props with an explicit loading, error or ready status.
- Add `/trade` as a placeholder page. Every "Start Trading" action now opens `/trade` instead of the missing `trade.html`.
- Serve the published `data/` and `registry/` files to the application from their current location in the repository root; the indexer keeps writing there.
- Move `assets/` into the application's public files.
- **BREAKING**: remove the root `index.html`. `python3 -m http.server` in the repository root no longer serves the page; `README.md` gets the new run command.

Out of scope:

- The trading interface itself (wallet connection, order entry, positions). It is a separate change.
- Hosting and deployment.
- Visual polish with the jakubkrehel skills (`better-interface` and the others) and state workbenches with `state-machine`. They follow as a separate pass on the ported components, so that port regressions and intended design changes stay apart.
- Existing differences between the page and the `landing-page` spec (see `design.md`, Risks). The port keeps the page as it is today.

## Capabilities

### New Capabilities

- `web-app`: the application that hosts the project's pages: which address serves which page, how a visitor moves between the landing page and the trading page, and what an unknown address shows.

### Modified Capabilities

None. The `landing-page` requirements describe behavior and do not name a technology or a file; the ported page has to meet them unchanged.

## Impact

- New: `frontend/` with its own `package.json` (dependencies: `react`, `react-dom`, `react-router`; dev: `vite`, `@vitejs/plugin-react`, `typescript`, `vitest`). Node and `pnpm` become prerequisites for running the page.
- Removed: root `index.html`.
- Moved: `assets/` to `frontend/public/assets/`.
- Changed: `README.md` (run instructions), `.gitignore` (`node_modules`, `dist`).
- Unchanged: `indexer/`, `registry/`, `data/` and the file formats they publish.
