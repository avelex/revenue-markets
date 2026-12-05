# Tasks

## 1. Dependency Setup

- [x] 1.1 Install `lightweight-charts` in `frontend/package.json` and verify `pnpm --dir frontend typecheck` passes

## 2. Pure Chart Data Layer

- [x] 2.1 Create `frontend/src/trade/chartData.ts` implementing `buildPriceSeries`, `visibleLogicalRangeForTimeframe`, `buildChartPriceLines`, and `buildFillMarkers`, plus unit tests in `frontend/src/trade/chartData.test.ts` and verify `pnpm --dir frontend test` passes

## 3. TradingView Price Chart Integration

- [x] 3.1 Create `frontend/src/trade/TradingViewPriceChart.tsx` using `lightweight-charts` v5 (`LineSeries`, `AreaSeries`, `createSeriesMarkers`, `createPriceLine`, `autoSize: true`, crosshair readout sync, and keyboard arrow inspection) and verify `pnpm --dir frontend typecheck` passes
- [x] 3.2 Integrate `TradingViewPriceChart` into `frontend/src/trade/TradeChart.tsx` with `Reset` control, pass position/collateral/userFills from `frontend/src/trade/Trade.tsx`, and style `.tr-tv-host` and `.tr-chart-canvas.is-tv` in `frontend/src/styles.css`; verify `pnpm --dir frontend build` succeeds

## 4. Integration & Browser Verification

- [x] 4.1 Verify `/trade` in a browser at 1440px, 1024px, 390px, and 320px: inspect zoom/pan, `14D`/`30D`/`90D`/`1Y`/`Reset`, keyboard arrow crosshair scrubbing, live order fill update with `Entry`/`Liq` lines and fill markers, market/tab switching (`Pool Curve`, `Funding`), and confirm `pnpm --dir frontend test && pnpm --dir frontend build` pass
