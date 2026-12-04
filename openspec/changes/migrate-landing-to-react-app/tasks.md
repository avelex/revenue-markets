# Tasks

## 1. Scaffold and data access

- [x] 1.1 Create `frontend/` with Vite, React, TypeScript and React Router using `pnpm`; add `frontend/node_modules` and `frontend/dist` to `.gitignore`. Verify `pnpm --dir frontend dev` serves an empty page and `pnpm --dir frontend build` succeeds.
- [x] 1.2 Move `assets/` to `frontend/public/assets/` with `git mv`, and point the root `index.html` at the new location so the reference page still renders. Verify both `http://127.0.0.1:8000/` (root page) and `/assets/logo.svg` on the dev server load.
- [x] 1.3 Add the symlinks `frontend/public/data` and `frontend/public/registry`. Verify the dev server returns `/data/2026-11-30/index.json` and `/registry/protocols.json`, and that `frontend/dist/data/2026-11-30/index.json` is a regular file after a build. If either check fails, replace the symlinks with a `predev`/`prebuild` copy script and git-ignore the copies.
- [x] 1.4 Capture the parity baseline: screenshots of the current page for each of the six blocks, the header, the open mobile drawer and the footer at 1440 px and 390 px width, into a directory that is not committed. Verify the directory holds one image per block and width.

## 2. Shell, routes and shared pieces

- [x] 2.1 Move the `<style>` block into `src/styles.css` verbatim and the head tags (meta, title, favicon, font links) into `frontend/index.html`. Verify `diff` between the extracted block and `styles.css` is empty.
- [x] 2.2 Add `src/config.ts` and `src/lib/format.ts` with the constants and formatting helpers from the module, and `src/lib/format.test.ts` with the two existing assertions (`amount`, `short`). Verify `pnpm --dir frontend test` passes.
- [x] 2.3 Add `src/lib/data.ts`: `text`, `json`, `jsonl`, the cached `rowsOf`, the `Loaded<T>` type and a load hook. Verify with `tsc --noEmit` and by logging the loaded daily index once in the browser.
- [x] 2.4 Add the router in `main.tsx` with `/`, `/trade` and `*`, the `Trade` placeholder and `NotFound`. Verify against the `web-app` spec: `/trade` opened directly and reloaded shows the placeholder with a link to `/` and no wallet or order controls; `/trade.html` shows the not-found message.
- [x] 2.5 Port `Header` (with `Wordmark`, the mobile drawer and the current-section marker), `Footer` and `SectorSprite`/`SectorIcon`. Verify against the baseline at both widths, and by hand: Escape closes the drawer, the page behind it is inert, the drawer closes when the window grows past 768 px.

## 3. Landing page blocks

- [x] 3.1 Add `Landing` with the three initial loads and the scroll to `location.hash` after first render. Verify `/#verify` opened in a new tab lands on the verify block.
- [x] 3.2 Port `LineChart` and the `useWidth` hook. Verify by rendering it with the board data and comparing the SVG path `d` attributes with those the current page produces at the same width.
- [x] 3.3 Port `Hero` with its loading, error and ready branches. Verify against the baseline, and that blocking `/data/2026-11-30/index.json` in the browser shows the same "could not be loaded" message as the current page.
- [x] 3.4 Port `Calc`: the four-stage flow diagram and the worked bar, including the transaction count that arrives after the diagram is shown. Verify against the baseline at both widths and that the diagram renders before the count is known.
- [x] 3.5 Port `Markets`: the board, the sector buttons and the index chart with its readout. Verify against the baseline, that choosing a sector redraws the chart, and that the readout follows the pointer as on the current page.
- [x] 3.6 Port `Examples`: both cases, the synced crosshair across stacked charts, the peak annotations and the hackathon marks. Verify against the baseline and that hovering one chart moves the crosshair in its partner.
- [x] 3.7 Port `Verify`: the three selects, the revenue record, the transaction list, the deferred load near the viewport and the stale-response guard, with loaders passed as props. Verify against the baseline for one sector, protocol and day; verify a missing record and a blocked `rows.jsonl` request show the same text as the current page; verify no `rows.jsonl` request is made before the block nears the viewport.
- [x] 3.8 Port `Closing` and point every trading action (header, drawer, hero, closing, footer) at `/trade` with the router's link. Verify each of the five actions changes the address to `/trade` without a full page load and that the browser's back action returns to the landing page.

## 4. Cut over

- [x] 4.1 Walk the 22 requirements of `openspec/specs/landing-page/spec.md` against the new page at `/` and record each as met, or as not met in the same way as the current page. Verify no requirement is met by the old page and not by the new one.
- [x] 4.2 Compare every block of the new page with the baseline at 1440 px and 390 px, and with `prefers-reduced-motion` set. Verify no visible difference remains.
- [x] 4.3 Delete the root `index.html` and rewrite the run section of `README.md` for `pnpm --dir frontend install` and `pnpm --dir frontend dev`. Verify the documented commands work from a clean checkout of `frontend/`.
- [x] 4.4 Run `pnpm --dir frontend test`, `tsc --noEmit`, `pnpm --dir frontend build` and `pnpm --dir frontend preview`. Verify all pass and that `/`, `/trade` and `/#verify` work on the preview server.
