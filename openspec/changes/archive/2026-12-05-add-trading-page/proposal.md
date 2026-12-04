# Proposal

## Why

The `/trade` route currently renders a placeholder page stating that the trading page is not open yet. Every primary call to action on the landing page links to `/trade`, so judges and traders need a working, interactive REM perpetual trading terminal that follows the landing page's darkroom visual system and faithfully models the `perp-market` mechanics with mock execution while the on-chain Solana program is still unbuilt.

## What Changes

- Replace the `/trade` placeholder with a full sector-revenue perpetual trading interface in `frontend/src/trade/`, styled with the landing page's obsidian charcoal palette, `2px` architectural geometry, Geist / Geist Mono typography, and Signal Vermilion accent.
- Load published daily index data (`/data/2026-11-30/index.json`) and protocol registry (`/registry/protocols.json`) at the page level so every market's daily index, 365-day history, and constituent sector protocols come from the published data files rather than hardcoded values.
- Implement a client-side mock perpetual trading engine (`frontend/src/trade/engine.ts`) covering the seven perp-eligible sector markets (`APPS`, `LAUNCH`, `DEX`, `MINING` at up to 2x leverage; `CARDS`, `YIELD`, `MEV` at 1x) with constant-product virtual pool pricing, ±10% price band enforcement, isolated USDC margin per market, single net position accounting, 0.10% taker fee to the insurance fund, index-based liquidation, daily funding calculation, and collateral withdrawal limits.
- Provide the standard perpetual terminal workspace adapted to REM's virtual pool model:
  - Top trading header with brand return link, navigation, mock devnet indicator, and mock Solana wallet connect/disconnect control.
  - Full-width market ticker strip with market selector dropdown, pool price, daily index, basis, estimated daily funding rate, open interest vs. cap, insurance fund balance, and active data day.
  - Interactive hand-drawn SVG chart panel (`Price` showing pool price vs. daily index with timeframe toggles and crosshair, `Pool Curve` showing the constant-product vAMM impact curve and ±10% band, and `Funding` showing recent daily funding rates).
  - Virtual pool liquidity ladder and recent trades tape (`Pool Ladder` / `Trades`) where clicking a liquidity tier prefills order size.
  - Order ticket supporting Long/Short side selection, leverage control within market max leverage, size/notional input with percentage quick-picks, reduce-only toggle, max slippage limit price, real-time order preview, and inline validation.
  - Isolated collateral summary and deposit/withdraw modal dialog, plus bottom portfolio tabs (`Positions`, `Trade History`, `Funding History`, `Collateral`, `Market Specs`) with position closing confirmation.
- Extract the minimal page wrapper (`NotFound.tsx`) so `/trade` no longer exports the shared placeholder layout.
- **BREAKING**: Remove the temporary `Trading page placeholder` requirement from `web-app`; `/trade` now serves the trading interface.

Out of scope:
- On-chain Solana program integration, wallet adapter libraries (`@solana/wallet-adapter-*`), RPC calls, or backend APIs.
- Prediction markets for sectors that fail the perpetual listing rule (`PERPS`, `DEPIN`, `PRIVACY`, `PREDICT`).
- Changes to the landing page (`/`), data pipeline (`indexer/`), or published data format.

## Capabilities

### New Capabilities

- `trading-page`: the client-side perpetual trading interface at `/trade` for REM sector revenue markets, covering market selection, real daily index loading, virtual pool charting and liquidity ladder, mock wallet and isolated USDC collateral management, order quoting and mock execution, and portfolio views.

### Modified Capabilities

- `web-app`: remove the temporary `Trading page placeholder` requirement now that `/trade` renders the trading interface.

## Impact

- Modified: `frontend/src/trade/Trade.tsx`, `frontend/src/NotFound.tsx`, `frontend/src/styles.css`.
- Added: `frontend/src/trade/` modules (types, mock market catalog and fixtures, pure vAMM/perp math engine with Vitest unit tests, and terminal UI components).
- Unchanged: `frontend/package.json` dependencies (no new runtime dependencies), `frontend/src/landing/`, `indexer/`, `registry/`, `data/`.
