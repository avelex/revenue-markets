# Tasks

## 1. Foundations, types, and mock perpetual engine

- [x] 1.1 Extract `SimplePage` into `frontend/src/components/SimplePage.tsx` and update `frontend/src/NotFound.tsx` so unknown routes do not depend on `trade/Trade.tsx`. Verify `pnpm --dir frontend typecheck` passes.
- [x] 1.2 Add `frontend/src/trade/types.ts` and `frontend/src/trade/markets.ts` defining the seven perpetual-eligible sector markets (`APPS`, `LAUNCH`, `DEX`, `MINING` at 2x; `CARDS`, `YIELD`, `MEV` at 1x) and deterministic mock state initialization from the published `Print` and `Protocol[]` files. Verify `pnpm --dir frontend typecheck` passes.
- [x] 1.3 Implement `frontend/src/trade/engine.ts` with pure constant-product virtual pool pricing, ±10% price band checks, order quoting, order execution (single net position, 0.10% taker fee to insurance fund, OI cap, reduce-only, slippage limit), daily funding calculation, index-based liquidation price, isolated collateral withdrawal limit, and pool liquidity ladder generation, together with unit tests in `frontend/src/trade/engine.test.ts` covering the `perp-market` spec scenarios. Verify `pnpm --dir frontend test` passes.

## 2. Trading terminal UI components

- [x] 2.1 Add `frontend/src/trade/TradeHeader.tsx` (brand link to `/`, navigation, `Mock devnet` indicator, accessible mobile drawer, and mock wallet connect/disconnect control with shortened `first4…last4` address) and `frontend/src/trade/MarketTicker.tsx` (accessible market switcher dropdown + horizontal stats bar showing pool price, daily index, basis, estimated daily funding, open interest, insurance fund, and data day). Verify `pnpm --dir frontend typecheck` passes.
- [x] 2.2 Add `frontend/src/trade/TradeChart.tsx` rendering hand-drawn responsive SVG charts using `useWidth` across three accessible tabs: `Price` (daily index history + pool price + ±10% band with `14D`/`30D`/`90D`/`1Y` timeframes and pointer/touch/keyboard crosshair), `Pool Curve` (vAMM impact curve with live order preview and ±10% band bounds), and `Funding` (recent daily funding history bars with ±2% cap context). Verify `pnpm --dir frontend typecheck` passes.
- [x] 2.3 Add `frontend/src/trade/PoolPanel.tsx` providing `Pool Ladder` (clickable vAMM buy/sell execution impact tiers with band-limit indication) and `Trades` (recent mock pool fills tape). Verify `pnpm --dir frontend typecheck` passes.
- [x] 2.4 Add `frontend/src/trade/OrderTicket.tsx` and `frontend/src/trade/CollateralDialog.tsx` implementing Long/Short side selection, leverage controls within market max leverage, synced contract size and USDC notional inputs, percentage quick-picks, reduce-only toggle, max slippage control, live order preview, inline submit validation, isolated account summary, and native `<dialog>` for isolated USDC deposit/withdraw. Verify `pnpm --dir frontend typecheck` passes.
- [x] 2.5 Add `frontend/src/trade/PortfolioPanel.tsx` implementing `Positions` (with native `<dialog>` close confirmation), `Trade History`, `Funding History`, `Collateral`, and `Market Specs` (contract parameters + top registered sector protocols from published data). Verify `pnpm --dir frontend typecheck` passes.

## 3. Page assembly, styling, and verification

- [x] 3.1 Assemble `frontend/src/trade/Trade.tsx` with page-level `Loaded<Board>` loading (skeletons and reloadable error state when published files fail), URL `?market=` synchronization, full state reducer wiring, status announcements, and route title/focus management. Verify `pnpm --dir frontend typecheck` passes.
- [x] 3.2 Append scoped `.tr-*` styles and darkroom semantic long/short color tokens (`--long`, `--short`, and surfaces with verified WCAG AA contrast) to `frontend/src/styles.css` supporting 1440px, 1024px, 390px, and 320px viewports and `prefers-reduced-motion`, without altering landing page styles. Verify `pnpm --dir frontend build` and `pnpm --dir frontend test` pass.
- [x] 3.3 Visually and functionally verify `/trade` and `/` in headless Chromium via Playwright across 1440px, 1024px, 390px, and 320px viewports: check zero horizontal overflow, keyboard focus and tab navigation, connect wallet, deposit/withdraw collateral, open and close a position, rejection states (flip/band), market switching (`?market=LAUNCH`), blocked `index.json` error state, vocabulary compliance (no "print", "provisional", "Dune", or "DefiLlama"), and screenshot inspection.

## Workflow follow-up

- Sync delta specs to `openspec/specs/` and archive `add-trading-page` via the OpenSpec archive workflow.
- Validate all main specs with `openspec validate --specs` after archiving.
