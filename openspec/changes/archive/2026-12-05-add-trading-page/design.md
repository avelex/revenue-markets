# Design

## Context

See `proposal.md` for motivation and `specs/trading-page/spec.md` for behavioral requirements. Key repository facts that constrain the design:

- The frontend (`frontend/`) is a Vite + React 19 + TypeScript + React Router SPA with zero CSS frameworks, zero component libraries, and zero charting libraries. All styling lives in one global `frontend/src/styles.css` built on CSS custom properties (`--ground: #111112`, `--surface: #18181a`, `--surface-alt: #212124`, `--ink: #f1f1ef`, `--muted: #adaeb3`, `--rule: #2a2a2e`, `--accent: #ef5436`, `--radius: 2px`, `Geist` + `Geist Mono`).
- Published data is served from `/data/2026-11-30/index.json` and `/registry/protocols.json` via symlinks in `frontend/public/`. `frontend/src/lib/data.ts` already provides `json`, `useLoaded`, `Loaded<T>`, and `revenueBySector`.
- `frontend/src/components/LineChart.tsx` establishes the project's SVG charting pattern: measure the container width with `useWidth(ref)` via `ResizeObserver` so 1 SVG unit equals 1 CSS pixel and labels never shrink on phones.
- `frontend/src/NotFound.tsx` currently imports `Page` from `./trade/Trade`.
- `openspec/specs/perp-market/spec.md` defines the exact REM perpetual market math: constant-product virtual pool (`x * y = k`), ±10% price band around the daily index, isolated USDC margin per market, single net position per market (no side-flipping in one order), $1,000 per 1 pp contract size, 0.01 min lot, 0.10% taker fee to insurance fund, 5% maintenance margin evaluated strictly on the daily index, daily funding based on TWAP pool price minus daily index capped at ±2%, and withdrawal limits that exclude unrealized profit.

## Goals / Non-Goals

**Goals:**
- Deliver an authentic, high-craft perpetual trading terminal at `/trade` matching the visual language of the landing page and the structural ergonomics of modern perp terminals (Extended, Variational Omni, Aster), adapted cleanly to REM's virtual pool model.
- Keep all perp math, vAMM pricing, pool ladder generation, and validation in a pure, deterministic TypeScript engine (`src/trade/engine.ts`) covered by Vitest unit tests.
- Load daily indexes, 365-day series, and sector protocol breakdowns from the real published files using the same `Loaded<T>` pattern as `Landing.tsx`, with proper loading and error states.
- Meet `better-interface` / WCAG 2.2 AA standards across 1440px, 1024px, 390px, and 320px viewports, keyboard navigation, focus management, contrast, and `prefers-reduced-motion`.

**Non-Goals:**
- Adding third-party chart libraries (TradingView/Lightweight Charts), UI libraries, Tailwind, or Solana wallet adapter packages.
- Simulating noisy background price jitter on timers (conflicts with WCAG 2.2.2 pause requirements and REM's slow-market editorial character).
- Implementing prediction markets for the four sectors that fail the perpetual listing rule (`PERPS`, `DEPIN`, `PRIVACY`, `PREDICT`).

## Decisions

### 1. Layout Architecture: 3-Column Desktop Terminal Adapted to vAMM

Reference terminals (Extended, Aster) use a 3-column desktop grid (`[Chart] | [Order Book / Trades] | [Order Ticket + Account]`) above a full-width or left-spanning bottom portfolio panel, while pool-based terminals (Variational Omni) omit a fake order book. Because REM uses a constant-product virtual pool with instant execution rather than a CLOB, we combine the structural familiarity of the 3-column pro terminal with 100% REM domain honesty:

- **Top bar** (`64px` fixed, matching `.site-header`): REM Wordmark (`/`), minimal nav (`Trade`, `Markets`, `Verify`), subtle `Mock devnet` badge, and Mock Wallet connect/address pill.
- **Market ticker strip**: full-width horizontal band directly under the header with the interactive Market Switcher button/popover on the left and horizontal key metrics (`Pool Price`, `Daily Index`, `Basis`, `Est. Daily Funding`, `Open Interest`, `Insurance Fund`, `Data Day`).
- **Workspace grid (`>= 1280px`)**:
  - Left column (`minmax(0, 1fr)`): Chart Panel (`Price` | `Pool Curve` | `Funding`) stacked above the Bottom Portfolio Panel (`Positions` | `Trade History` | `Funding History` | `Collateral` | `Market Specs`).
  - Middle column (`272px`): `Pool Ladder` (discrete vAMM execution impact quotes for Buy and Sell sizes, clickable to prefill size) | `Trades` (recent pool fills).
  - Right column (`320px`): Order Ticket (`Long` / `Short`, leverage, size/USD inputs, percentage quick-picks, reduce-only, max slippage, preview breakdown, submit CTA) stacked above the Isolated Account summary card (`Collateral`, `Equity`, `Unrealized PnL`, `Withdrawable`, `Deposit` / `Withdraw`).
- **Tablet (`900px–1279px`)**: 2-column grid — left column holds Chart, then Pool Ladder/Trades, then Portfolio Tabs; right column (`320px`) holds Order Ticket + Isolated Account.
- **Mobile (`< 900px`)**: Single-column vertical flow ordered by trader workflow: Market Ticker -> Chart -> Order Ticket + Isolated Account -> Pool Ladder/Trades -> Portfolio Tabs. Tables scroll horizontally inside their bordered containers (`overflow-x: auto`) while the page itself never overflows horizontally even at `320px`.

Alternative considered: strictly 2-column layout without a middle ladder panel. Rejected because the Pool Ladder makes virtual pool depth, price impact, and the ±10% price band immediately scannable at a glance and preserves the familiar 3-column rhythm of Extended and Aster.

### 2. Color System Extension (Darkroom Harmony + Verified WCAG AA Contrast)

`styles.css` locks the obsidian charcoal palette and Signal Vermilion (`--accent: #ef5436`) for brand emphasis. Trading UI requires instant distinction between Long/Positive and Short/Negative states while keeping color >= 15° hue-separated from `--accent` and passing WCAG AA (4.5:1):

- `--long: #34d399`, `--long-hover: #4ade80`, `--long-surface: #10241c`, `--long-ink: #111112` (emerald; 9.22:1 on `--surface`, 9.82:1 ink-on-fill).
- `--short: #fb7185`, `--short-hover: #fda4af`, `--short-surface: #261419`, `--short-ink: #111112` (rose; OKLCH hue ~13° vs `--accent` ~33°; 6.59:1 on `--surface`, 7.01:1 ink-on-fill).
- `--accent` remains strictly for brand CTA (`Connect Wallet`), active tabs, selected market highlight, primary chart index/pool emphasis, and `:focus-visible` outlines.
- Every directional indicator pairs color with explicit text or sign (`Long`, `Short`, `+`, `−`).

### 3. Pure vAMM and Perp Math Engine (`src/trade/engine.ts`)

All math lives in pure functions without React state or DOM coupling:

- **Virtual Pool Model**: Each market holds virtual reserves `(baseReserve, quoteReserve)` in contract-units and `pp`-dollars such that `poolPrice = quoteReserve / baseReserve` and `k = baseReserve * quoteReserve`.
  - Buying `dq` contracts reduces `baseReserve` to `baseReserve - dq`, raises `quoteReserve` to `k / (baseReserve - dq)`, gives `avgFillPrice = (newQuote - quoteReserve) / dq`, and new spot `postPoolPrice = newQuote / newBase`.
  - Selling `dq` contracts adds `dq` to `baseReserve`, lowers `quoteReserve` to `k / (baseReserve + dq)`, gives `avgFillPrice = (quoteReserve - newQuote) / dq`, and new spot `postPoolPrice = newQuote / newBase`.
  - Pool depth scales proportionally to each market's open interest cap so price impact feels realistic across both large sectors (`APPS` ~31.35 pp) and small sectors (`MEV` ~0.54 pp).
- **Spec Rules Enforced**:
  - `CONTRACT_USD = 1000`, `MIN_LOT = 0.01`, `TAKER_FEE_RATE = 0.001`, `MAINT_MARGIN_RATIO = 0.05`, `PRICE_BAND = 0.10`, `FUNDING_CAP = 0.02`.
  - Price band: reject if `|postPoolPrice - index| / index > 0.10` AND `|postPoolPrice - index| > |currentPoolPrice - index|` (allowing trades that pull the price back toward the index).
  - Flip check: if existing position is opposite side and `size > existing.size`, reject with an actionable error.
  - Withdrawal limit: `max(0, collateral + min(0, unrealizedPnlAtIndex) - initialMarginAtEntry)`.
  - Liquidation index: for long, `(entry - collateral / (size * 1000)) / (1 - maintRatio)`; for short, `(entry + collateral / (size * 1000)) / (1 + maintRatio)` (clamped at `>= 0`).

### 4. Module Layout and Data Flow

```
frontend/src/
  components/
    SimplePage.tsx        extracted minimal page wrapper for NotFound.tsx
  trade/
    types.ts              MarketConfig, MarketState, Position, Fill, FundingRecord, OrderQuote, TradeState
    markets.ts            7 perp-eligible market configs + deterministic mock state builder from real Print + Protocol[]
    engine.ts             pure vAMM math, quoting, order execution, funding, withdrawal limit, pool ladder
    engine.test.ts        comprehensive Vitest unit suite covering perp-market spec scenarios
    TradeHeader.tsx       64px trading top bar with nav, mock devnet badge, mock wallet connect/disconnect
    MarketTicker.tsx      market selector dropdown + horizontal stats bar
    TradeChart.tsx        hand-drawn responsive SVG charts (Price, Pool Curve, Funding) using useWidth
    PoolPanel.tsx         Pool Ladder (clickable vAMM impact tiers) + Recent Trades tape
    OrderTicket.tsx       Long/Short ticket, leverage, size/USD sync, slippage, preview, submit + Isolated Account card
    PortfolioPanel.tsx    Positions (+ close dialog), Trade History, Funding History, Collateral, Market Specs
    CollateralDialog.tsx  native <dialog> for isolated USDC Deposit / Withdraw
    Trade.tsx             page-level data loader (Loaded<Board>), URL ?market sync, state reducer, layout shell
```

Data loading follows `Landing.tsx`: module-level cached `Promise<Board>` started once so navigating between `/` and `/trade` does not flash or double-fetch, with `loading` skeletons and `error` recovery when `/data/2026-11-30/index.json` fails.

### 5. Native Dialogs & Accessible Composite Widgets

- Deposit/Withdraw and Close Position confirmation use native `<dialog>` opened with `showModal()`, providing built-in focus trapping, `inert` background, backdrop, and `Escape` dismissal.
- All tablists (`Price`/`Pool Curve`/`Funding`, `Pool Ladder`/`Trades`, `Positions`/...) implement `role="tablist"`, `role="tab"`, `aria-selected`, `aria-controls`, `role="tabpanel"`, and Left/Right/Home/End keyboard navigation.
- Order ticket submit button stays enabled (when wallet connected) and validates on submit with `aria-invalid`, `aria-describedby`, and focus movement to the invalid field, matching `better-accessibility`.
- Route entry sets `document.title = "Trade · REM"` (restored on unmount) and focuses the visually integrated or screen-reader `<h1>`.

## Risks / Trade-offs

- [CSS growth in global `styles.css`] → Prefix all new trading classes cleanly with `.tr-` (`tr-page`, `tr-bar`, `tr-grid`, `tr-panel`, etc.) inside a clearly delimited section at the bottom of `styles.css` so landing page selectors are never affected.
- [No real price feed or backend persistence across full reloads] → Explicitly label `Mock devnet` in the header and status bar; keep initial mock state rich and realistic (seeded mock wallet balance, initial isolated collateral on `APPS`, realistic mock trade tape and funding history) so every interaction works immediately out of the box.
- [Small-index markets like `MEV` (0.54 pp) vs large-index markets like `LAUNCH` (35.40 pp)] → Format `pp` consistently to 2 decimals (`0.54 pp`, `35.40 pp`), scale default pool depth and ladder contract sizes proportionally to each market's index and OI cap so every market has clean, readable price steps and realistic notional sizes.
- [`NotFound.tsx` currently imports `Page` from `trade/Trade.tsx`] → Extract `SimplePage.tsx` before replacing `Trade.tsx` so unknown routes keep their exact existing behavior.
