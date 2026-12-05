# Tasks

> **Scope note:** On-chain Solana program implementation (`oracle-print` and `perp-market` in Rust/Anchor) is owned externally by the program contributor against `design.md` and `specs/program-interface/spec.md`. Tasks below track only the frontend/client contract layer and handoff verification in this repository.

## 1. Venue-Agnostic Client Contract (`frontend/src/trade/`)

- [x] 1.1 Define the venue-agnostic TypeScript contract types (`ProgramErrorCode`, `CanonicalEvent`, `DepthSnapshot`, `DepthLevel`, `OrderQuoteResult`, `TradeClient`) in `frontend/src/trade/contract.ts`, mirroring the fixed-point scales, view return shapes, canonical events, and error codes from `design.md`, and verify `pnpm --dir frontend typecheck` passes.
- [x] 1.2 Implement fixed-point conversion helpers (`ppToUnits`, `unitsToPp`, `sizeToUnits`, `usdcToUnits`, `notionalUnits`) and unit tests in `frontend/src/trade/contract.test.ts` covering the exact reference vectors (`notional`, `withdrawable`, `funding`, `liquidation_index`), and verify `pnpm --dir frontend exec vitest run src/trade/contract.test.ts` passes.

## 2. Mock Adapter Behind `TradeClient`

- [x] 2.1 Wrap the existing local simulation (`frontend/src/trade/engine.ts` and `markets.ts`) in a `MockTradeClient` implementing `TradeClient` (`getMarkets`, `getTraderAccount`, `quoteOrder`, `getDepth`, `placeOrder`, `depositCollateral`, `withdrawCollateral`, `getHistory`, plus optional `getPoolCurve`), emitting canonical `ProgramErrorCode` values, and verify adapter unit tests pass via `pnpm --dir frontend test`.
- [x] 2.2 Refactor `frontend/src/trade/Trade.tsx`, `OrderTicket.tsx`, `PoolPanel.tsx`, `TradeChart.tsx`, and `PortfolioPanel.tsx` to read state, quotes, depth tiers, and error messages exclusively through `TradeClient` instead of accessing vAMM fields (`baseReserve`, `quoteReserve`) directly, and verify `pnpm --dir frontend typecheck && pnpm --dir frontend test` pass.

## 3. Venue-Agnostic UI Adjustments

- [x] 3.1 Update `PoolPanel.tsx` to render generic `DepthSnapshot` (`asks`/`bids` tiers) without assuming constant-product reserves, and gate the `Pool Curve` chart tab in `TradeChart.tsx` on the optional `getPoolCurve` capability so the terminal renders cleanly with or without a curve provider; verify with unit tests and `pnpm --dir frontend build`.
- [x] 3.2 Add canonical `ProgramErrorCode` -> inline UI message mapping in `frontend/src/trade/errors.ts` covering every error code in `specs/program-interface/spec.md` and verify every code maps to plain-vocabulary copy with a unit test via `pnpm --dir frontend test`.

## 4. Handoff Verification

- [x] 4.1 Verify `/trade` works end-to-end in a browser at `1440px`, `1024px`, `390px`, and `320px` viewports with keyboard navigation (quotes, depth tier click, order submit, close position, collateral deposit/withdraw, and error states) and confirm `pnpm --dir frontend build` succeeds cleanly.
- [x] 4.2 Review exported fixed-point test vectors, Anchor IDL account/instruction/view/event schemas, and error codes from `design.md` with the program contributor so `MockTradeClient` and the upcoming `AnchorTradeClient` share identical signatures.
