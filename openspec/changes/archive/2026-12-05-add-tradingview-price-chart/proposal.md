# Proposal

## Why

The `/trade` terminal currently renders the `Price` view as a static custom SVG that cannot be zoomed, panned, or annotated with live trading overlays. Replacing the `Price` chart with TradingView Lightweight Charts gives traders familiar interactive chart navigation, immediate visual context for open positions and fills, and a clean foundation for real-time market feeds without fabricating daily index data or requiring a backend server.

## What Changes

- Replace the custom SVG `Price` chart in the `/trade` chart panel with an interactive TradingView Lightweight Charts (v5) canvas displaying published `Daily index` (line) and simulated `Pool` price (area/line) across the full 365-day history.
- Keep `14D`, `30D`, `90D`, and `1Y` timeframe controls as interactive visible-range presets, add zoom/pan navigation and a `Reset` control, and preserve pointer, touch, and keyboard arrow crosshair inspection synchronized with the chart readout strip.
- Render `±10%` price band reference lines, open position `Entry` and `Liq` price lines when connected with an active position, and fill markers on the active day when mock orders execute.
- Keep `Pool Curve` and `Funding` chart views on their existing SVG renderers.

## Capabilities

### New Capabilities
- None.

### Modified Capabilities
- `trading-page`: Update the `Price chart with pool and daily index` requirement from a custom SVG chart to an interactive TradingView Lightweight Charts canvas with pan/zoom, reset, and position/fill overlays while preserving honest daily index rendering, timeframe presets, and keyboard/pointer/touch inspection.

## Impact

- Frontend dependency: adds `lightweight-charts` (`^5.x`) to `frontend/package.json`.
- Frontend trade components: adds `frontend/src/trade/chartData.ts`, `frontend/src/trade/chartData.test.ts`, and `frontend/src/trade/TradingViewPriceChart.tsx`; updates `frontend/src/trade/TradeChart.tsx`, `frontend/src/trade/Trade.tsx`, and `frontend/src/styles.css`.
- No changes to the Python data pipeline, published `data/` files, or `Pool Curve` / `Funding` views.
