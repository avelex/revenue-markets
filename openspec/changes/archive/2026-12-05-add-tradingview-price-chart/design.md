# Design

## Context

The `/trade` page is a static Vite/React 19 SPA with no backend API. It loads 365 days of published daily sector indexes from `/data/<day>/index.json` and simulates constant-product virtual pools (`markets.ts`, `engine.ts`) in client state. See `proposal.md` for motivation.

Currently, `TradeChart.tsx` renders all three views (`Price`, `Pool Curve`, `Funding`) with hand-drawn SVG. Only `Price` is a time series; `Pool Curve` plots price against signed contract size (`x * y = k`), and `Funding` plots a compact 14-day bar chart.

## Goals / Non-Goals

**Goals:**
- Render the `Price` view with TradingView `lightweight-charts` v5 (`createChart`, `LineSeries`, `AreaSeries`, `createSeriesMarkers`, `createPriceLine`).
- Preserve honest representation of published daily index data (no synthetic OHLC wicks; missing days represented as `WhitespaceData`).
- Provide full zoom/pan over the 365-day history, timeframe visible-range presets (`14D`, `30D`, `90D`, `1Y`), and a `Reset` action.
- Synchronize crosshair movement (pointer, touch, and keyboard arrow keys via `setCrosshairPosition`) with the existing `.tr-chart-readout` strip.
- Display `±10%` band lines, open position `Entry` / `Liq` price lines, and active-day user fill markers without resetting user pan/zoom on live order fills.
- Match REM's darkroom palette (`styles.css` CSS tokens) and responsive breakpoints (`1440px`, `1024px`, `390px`, `320px`).

**Non-Goals:**
- Replacing `Pool Curve` or `Funding` SVGs.
- Integrating TradingView Advanced Charts (`charting_library`), drawing toolbars, or server-side UDF/WebSocket datafeeds.
- Fabricating intraday OHLC candlesticks for daily index or simulated pool history.

## Decisions

1. **Use `lightweight-charts` v5 (Apache-2.0) over TradingView Advanced Charts.**
   - *Rationale:* Lightweight Charts installs via npm (~45 KB gzip), requires no license approval or private repo mirroring, reads arrays directly from client state, and matches REM's darkroom aesthetic cleanly via theme options.
   - *Alternative:* Advanced Charts offers drawing tools and 100+ indicators, but requires manual licensing, ~20 MB of non-redistributable static bundles, and OHLC bars that do not fit 1-point-per-day data.

2. **Line (`Daily index`) + Area (`Pool`) series without synthetic candles.**
   - *Rationale:* Published index files provide one value per data day. Rendering honest line/area series respects the `trading-page` rule against fabricating data and keeps the basis between pool and daily index visually immediate.

3. **Separate pure data shaping (`chartData.ts`) from the imperative chart lifecycle (`TradingViewPriceChart.tsx`).**
   - *Rationale:* Lightweight Charts mutates a DOM canvas imperatively. Extracting `buildPriceSeries`, `visibleRangeForTimeframe`, `buildChartPriceLines`, and `buildFillMarkers` into pure functions makes all series alignment, gap handling, range clamping, and overlay calculations unit-testable in Vitest without jsdom/canvas mocks.

4. **Preserve keyboard crosshair inspection using `setCrosshairPosition`.**
   - *Rationale:* Canvas charts do not expose per-point DOM focus. Binding `ArrowLeft`, `ArrowRight`, `PageUp`, `PageDown`, and `Escape` on the focusable chart wrapper and calling `chart.setCrosshairPosition(price, time, series)` preserves the keyboard accessibility contract while updating both the visual crosshair and `.tr-chart-readout`.

5. **Keep `layout.attributionLogo: true`.**
   - *Rationale:* Satisfies the Apache-2.0 attribution requirement for TradingView Lightweight Charts out of the box without adding extra footer chrome.

## Risks / Trade-offs

- **Canvas sizing inside CSS `contain: size` panel** → Mount the chart on a `100% x 100%` inner host with `autoSize: true` so Lightweight Charts tracks panel dimensions via `ResizeObserver` without pushing grid row height or overflowing at `320px`.
- **React 19 StrictMode double effect invocation** → Create and dispose (`chart.remove()`) the chart instance strictly inside one lifecycle effect, clearing refs on cleanup so no orphan canvases remain.
- **Price scale clipping of `±10%` band or distant `Liq` lines** → Keep `Daily index` and `Pool` on the right price scale with vertical margins (`top: 0.14`, `bottom: 0.12`); price lines attach with `axisLabelVisible: true` so out-of-range levels remain clear without distorting the core price series.
