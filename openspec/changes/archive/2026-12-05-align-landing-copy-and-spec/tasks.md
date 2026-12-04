# Tasks

## 1. Remove the examples block

- [x] 1.1 Remove the block from the page: delete `frontend/src/landing/Examples.tsx`, and its import, its load of `/data/examples.json` and its render in `Landing.tsx`; delete the `Examples` type in `frontend/src/lib/data.ts`. Verify `/` shows the blocks hero, calculation, markets, verify, final call to action in that order, and the network log holds no request for `examples.json`.
- [x] 1.2 Remove the "Examples" link from the nav list and the mobile menu in `Header.tsx` and from `Footer.tsx`. Verify no link named "Examples" is left on `/`, and that "Markets" and "Verify" still move to their blocks and mark the current block in the header.
- [x] 1.3 Remove event marks from `frontend/src/components/LineChart.tsx` (`Mark`, the `marks` option and the linked label). Verify the SVG of the markets chart is identical before and after at 1440px, and `pnpm --dir frontend typecheck` passes.
- [x] 1.4 Delete from `frontend/src/styles.css` every rule that can match only inside the removed block. Verify that every class name used in a `className` in `frontend/src` still has a rule, and that screenshots of the calculation, markets and verify blocks at 1440 and 390px are unchanged.
- [x] 1.5 Delete `data/examples.json` and `indexer/examples.py`, and the "Example data" section of `README.md`. Verify `grep -rn "examples" indexer README.md frontend/src` finds nothing, that no helper in `indexer/index.py` is left with `examples.py` as its only caller (it imports `days_back`, `external`, `sector_totals` and `window_revenue`), and that `python3 indexer/index.py --test` still passes.

## 2. Page text

- [x] 2.1 Replace the title and text of the trading placeholder in `frontend/src/trade/Trade.tsx`. Verify `/trade` shows "The trading page is not open yet", the tab title follows it, and the page does not contain "markets are not open".
- [x] 2.2 Write the index unit as "pp" in the markets heading (`Markets.tsx`) and the worked note (`Calc.tsx`). Verify the rendered text of `/` contains no "points".

## 3. Diagram pause control

- [x] 3.1 Add the pause state and button to `Calc` and the `paused` class to `.diagram`, as in `design.md`, decision 2. Verify with `document.getAnimations()` that after one activation every animation of `.diff-dot` and `.flow-pulse` has `playState` "paused", and after a second activation "running".
- [x] 3.2 Style the button in `frontend/src/styles.css` by adding its selector to the `.nav-toggle` rules, and hide it inside the existing reduced-motion block. Verify the button is at least 44px high, shows the focus ring, is reached by Tab between the diagram and the markets block, and is activated by Enter and by Space.
- [x] 3.3 Verify under emulated `prefers-reduced-motion: reduce` that no animation runs in the diagram and the button is not displayed.

## 4. Peer series colour

- [x] 4.1 Set `--series-muted` to `#66666d` in `frontend/src/styles.css`. Verify the computed contrast against `--surface` is at least 3:1, and on screen at 1440 and 390px that the line of the chosen sector still stands out from the ten others; if it does not, reduce the peer line width to 0.75 in `Markets.tsx`.

## 5. Integration

- [x] 5.1 Run `pnpm --dir frontend test`, `pnpm --dir frontend typecheck` and `pnpm --dir frontend build`. Verify all pass.
- [x] 5.2 Walk the scenarios of both spec deltas against the running page and record each as met in `parity.md` of this change. Verify none is unmet, apart from "Trading page missing", which is a publishing rule.

## Workflow follow-up

- Archive the change so the deltas are merged into `openspec/specs/landing-page/spec.md` and `openspec/specs/web-app/spec.md`.
- When archiving, edit the Purpose of `openspec/specs/landing-page/spec.md`: remove "two cases where revenue moved with the market", which a delta cannot change.
