# Proposal

## Why

The REM trading frontend and the upcoming Solana on-chain programs are being built in parallel by different contributors. Today, `perp-market` and the `/trade` client simulation are tightly coupled to a constant-product virtual pool (`baseReserve`, `quoteReserve`), which forces the UI and the core program boundary to change whenever the underlying execution mechanism changes (vAMM, CLOB, or LP pool). Establishing an explicit, venue-agnostic interface-to-program contract now lets the program contributor implement `oracle-print` and `perp-market` independently while keeping the frontend decoupled from execution-venue math.

## What Changes

- Define a formal, venue-agnostic **Interface <-> Program Contract** (`program-interface` capability) covering two Solana programs (`oracle-print` and `perp-market`), fixed-point units, write instructions, read-only view instructions (`quote_order`, `get_depth` via `simulateTransaction`), canonical on-chain events, canonical error codes, and an internal Rust `ExecutionVenue` trait boundary.
- Fix the v1 order model to **immediate-fill (IOC / taker)** orders with `limit_price` slippage protection; resting limit orders (`OpenOrders`, `cancel_order`) and concrete venue pricing formulas (vAMM vs CLOB) are explicitly out of scope for v1.
- **BREAKING** Abstract the execution mechanism in `perp-market` so market configuration, order execution, funding TWAP tracking, and liquidation execution reference an abstract execution venue rather than a hard-coded constant-product virtual pool.
- Align the frontend `/trade` client boundary (`TradeClient`) to consume the venue-agnostic contract while preserving the existing mock simulation behind the same interface until devnet programs are ready.

## Capabilities

### New Capabilities
- `program-interface`: Defines the stable Solana interface-to-program contract between the REM frontend/SDK and the two on-chain programs (`oracle-print` and `perp-market`), including program topology, immediate-fill order instructions, on-chain read-only quote/depth views, canonical events, canonical error codes, fixed-point scales, and the abstract `ExecutionVenue` boundary.

### Modified Capabilities
- `perp-market`: Abstracts the execution venue out of market configuration, order fills, TWAP funding inputs, and liquidation execution so the core perpetual rules do not hard-code a constant-product virtual pool.

## Impact

- **On-chain programs (external / colleague implementation):** Receives a frozen handoff specification (`oracle-print` + `perp-market` with an internal `ExecutionVenue` trait, view instructions, canonical events, and error codes).
- **Frontend (`frontend/src/trade/`):** Introduces a venue-agnostic `TradeClient` abstraction over the existing mock engine, decouples depth display from vAMM reserves, and treats vAMM-only views (`Pool Curve`) as optional venue capabilities.
- **Specs (`openspec/specs/`):** Adds `program-interface` and updates `perp-market` to keep execution-venue mechanics abstract.
