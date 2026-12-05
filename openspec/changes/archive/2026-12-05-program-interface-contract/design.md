# Design: Interface <-> Program Contract (Venue-Agnostic)

## Context

See `proposal.md` for motivation. This repository currently holds the off-chain revenue pipeline (`registry/`, `indexer/`, `data/`), the OpenSpec specs (`oracle-print`, `perp-market`, `trading-page`), and the React trading UI (`frontend/src/trade/`) backed by a local vAMM simulation (`engine.ts`).

The Solana on-chain programs will be implemented by a colleague in a separate Rust/Anchor workspace. To allow parallel development without locking the frontend or core perpetual accounting to vAMM mechanics, this document defines the complete handoff contract between the frontend/client SDK and the on-chain programs, keeping the execution venue abstract (`vAMM`, `CLOB`, `LP pool`, etc.).

## Goals / Non-Goals

**Goals:**
- Freeze a clean, minimal, venue-agnostic contract between the trading interface and two Solana programs (`oracle-print` and `perp-market`).
- Ensure the frontend needs zero knowledge of execution-venue pricing math by providing on-chain read-only view instructions (`quote_order`, `get_depth`).
- Keep core perpetual invariants (isolated USDC margin, OI caps, price band, TWAP funding, index-based liquidations, insurance fund, stale print guard, pause/close-only) owned exclusively by `perp-market` core.
- Define canonical on-chain events and error codes so historical UI panels (`Trades`, `Trade History`, `Funding History`, mark chart) and inline error states work identically regardless of the underlying venue.
- Prepare a clean `TradeClient` boundary in `frontend/src/trade/` so swapping the local mock engine for the Anchor SDK is a single adapter replacement.

**Non-Goals:**
- Implementing the Rust/Anchor programs in this repository (handled externally by the colleague).
- Supporting resting limit orders (`OpenOrders`, `cancel_order`, margin reservation for open orders) in v1.
- Specifying the internal math of any concrete execution venue (vAMM curves, CLOB matching engine, LP vault accounting).
- Building a production off-chain indexer service (devnet MVP can parse Anchor events via RPC logs or a thin reader).

---

## Architecture Overview

```text
+-----------------------------------------------------------------------------+
|                        FRONTEND (/trade, /)                                 |
|  MarketTicker | TradeChart | DepthPanel | OrderTicket | PortfolioPanel      |
+-------------------------------------+---------------------------------------+
                                      |
                                  TradeClient
                                      |
             +------------------------+------------------------+
             | Write / View (RPC)                              | History
             v                                                 v
+--------------------------------------------+    +---------------------------+
|         CLIENT SDK (Thin Anchor)           |    |   EVENT READER / INDEXER  |
|  * tx builders -> perp-market instructions |    |  * Parses canonical       |
|  * simulateTx  -> quote_order / get_depth  |    |    Anchor events from     |
|  * fetch PDAs  -> Oracle, Market, Trader   |    |    tx logs / indexer      |
|  (ZERO Venue math in TypeScript!)          |    |  * Feeds: recentTrades,   |
+---------------------+----------------------+    |    userFills, fundingHist,|
                      |                           |    markPriceHistory       |
                      | RPC                       +-------------+-------------+
                      v                                         ^
+=============================================================================+
|                           SOLANA ON-CHAIN                                   |
|                                                                             |
|  +-----------------------------------+   +-------------------------------+  |
|  |  PROGRAM 1: oracle-print          |   |  PROGRAM 2: perp-market       |  |
|  |-----------------------------------|   |  (Single Entrypoint / Router) |  |
|  |  Accounts:                        |   |-------------------------------|  |
|  |   * OracleConfig PDA (admin,      |<--|  Core Layer (Venue-Agnostic): |  |
|  |     publisher, guarded_mask,      |   |   * ProtocolConfig PDA        |  |
|  |     latest_day, latest_ts,        |   |   * Market PDA (+ TWAP state) |  |
|  |     latest_indexes[32], root)     |   |   * TraderAccount PDA         |  |
|  |   * DailyPrint(day) [immutable]   |   |   * USDC & Insurance Vaults   |  |
|  |                                   |   |   * Margin, OI, Band, Stale,  |  |
|  |  Emits:                           |   |     Funding, Liquidation      |  |
|  |   * PrintPublished                |   |                               |  |
|  +-----------------------------------+   |         | Rust trait          |  |
|                                          |         v (in-process, 0 CPI) |  |
|                                          |  +-------------------------+  |  |
|                                          |  | trait ExecutionVenue    |  |  |
|                                          |  |  - init(...)            |  |  |
|                                          |  |  - mark_price(...)      |  |  |
|                                          |  |  - quote(...)           |  |  |
|                                          |  |  - fill(...)            |  |  |
|                                          |  |  - depth(...)           |  |  |
|                                          |  | Owns: VenueState PDA    |  |  |
|                                          |  | [vAMM | CLOB | LP-pool] |  |  |
|                                          |  +-------------------------+  |  |
|                                          +-------------------------------+  |
+=============================================================================+
```

---

## Core Flows

### Flow A: Quote and Order Execution (IOC)

```text
Trader UI           Client SDK            Perp Core (Router)       Oracle        Venue [Abstract]
   |                    |                         |                   |                 |
   |-- input order ---->|                         |                   |                 |
   |  (debounced)       |-- simulateTx ---------->|                   |                 |
   |                    |   quote_order(...)      |-- read index ---->|                 |
   |                    |                         |-- Venue::quote() ------------------>|
   |<-- OrderQuote -----|<-- return_data ---------|<-- FillPreview ---------------------|
   |                    |                         |                   |                 |
   |-- Submit Order --->|                         |                   |                 |
   |                    |-- place_order(...) ---->|                   |                 |
   |                    |                         |-- read index & -->|                 |
   |                    |                         |   published_at    |                 |
   |                    |                         |<-- idx, ts -------|                 |
   |                    |                         |                                     |
   |                    |                         | [1] Settle pending trader funding   |
   |                    |                         | [2] Pre-fill guards:                |
   |                    |                         |     - paused / close_only (open)    |
   |                    |                         |     - stale print (open/increase)   |
   |                    |                         |     - size >= 0.01, no side-flip    |
   |                    |                         |                                     |
   |                    |                         |-- Venue::fill(side, size) --------->|
   |                    |                         |<-- (fill_price, post_mark_price) ---|
   |                    |                         |                                     |
   |                    |                         | [3] Post-fill guards:               |
   |                    |                         |     - fill_price respects limit     |
   |                    |                         |     - post_mark respects price_band |
   |                    |                         |     - OI <= oi_cap                  |
   |                    |                         |     - collateral - fee >= init_mgn  |
   |                    |                         |                                     |
   |                    |                         | [4] Update Position, OI, TWAP,      |
   |                    |                         |     InsuranceVault (+taker fee)     |
   |                    |                         | [5] emit! TradeFilled               |
   |<-- confirmed ------|<-- tx sig + event ------|                                     |
```

### Flow B: Daily Print -> Funding -> Liquidation

```text
Publisher        Oracle Program         Crank / Anyone       Perp Core (Router)       Venue [Abstract]
   |                   |                      |                      |                       |
   |-- publish_print ->|                      |                      |                       |
   |  (day, shares[32],| [sum==1_000_000,     |                      |                       |
   |   merkle_root)    |  guarded <=30% move, |                      |                       |
   |                   |  day > latest_day]   |                      |                       |
   |                   | [emit PrintPublished]|                      |                       |
   |                   |                      |                      |                       |
   |                   |                      |-- settle_funding --->|                       |
   |                   |                      |                      |-- read OracleConfig ->| (Oracle)
   |                   |                      |                      | [compute TWAP from    |
   |                   |                      |                      |  Market accumulators, |
   |                   |                      |                      |  cap rate at +/-2%,   |
   |                   |                      |                      |  update cum_funding,  |
   |                   |                      |                      |  surplus -> InsVault] |
   |                   |                      |                      | [emit FundingSettled] |
   |                   |                      |                      |                       |
   |                   |                      |-- liquidate(trader)->|                       |
   |                   |                      |                      | [check equity at      |
   |                   |                      |                      |  ORACLE INDEX < MMR]  |
   |                   |                      |                      |-- Venue::fill(close)->|
   |                   |                      |                      |<-- (exit, post_mark)--|
   |                   |                      |                      | [price_band bypassed; |
   |                   |                      |                      |  1% reward to liq;    |
   |                   |                      |                      |  surplus -> InsVault; |
   |                   |                      |                      |  shortfall <- InsVault|
   |                   |                      |                      |  if empty: close_only]|
   |                   |                      |                      | [emit PositionLiq]    |
```

### Flow C: Isolated USDC Collateral (Deposit / Withdraw)

```text
Trader UI                  Perp Core (Router)                 Oracle
   |                               |                            |
   |-- deposit_collateral(mkt, $)->|                            |
   |                               | [SPL transfer USDC ->      |
   |                               |  Market usdc_vault]        |
   |                               | [TraderAccount.col += $]   |
   |                               | [emit CollateralChanged]   |
   |                               |                            |
   |-- withdraw_collateral(mkt,$)->|                            |
   |                               |-- read OracleConfig ------>|
   |                               |<-- idx, published_at ------|
   |                               | [reject if stale print]    |
   |                               | [settle pending funding]   |
   |                               | [max = col + min(0, uPnL   |
   |                               |   at index) - init_margin] |
   |                               | [SPL transfer Vault -> usr]|
   |                               | [emit CollateralChanged]   |
```

---

## Program Interface Contract

### 1. Fixed-Point Units & Math

| Quantity | Type | Scale | Example / Rule |
|---|---|---|---|
| Index / Price (`pp`) | `u64` (`u32` in print) | `1e4` (`1 pp = 10_000`) | `31.35 pp = 313_500`; 32 sectors sum to `1_000_000` |
| Contract Size | `u64` | `1e6` (`1.00 = 1_000_000`) | Min lot `0.01 = 10_000` |
| USDC / Margin / Fee | `u64` (`i128` signed PnL) | `1e6` (SPL USDC) | `$1,000 = 1_000_000_000` |
| Ratios / Rates | `u16` (`i32` signed) | `1e4` (bps, `100% = 10_000`) | `0.10% = 10`, `5% = 500`, `10% = 1_000`, `2% = 200` |
| Notional (`USDC 1e6`) | `u128 -> u64` | `(size as u128 * price as u128) / 10` | `10 * 1.85 pp -> 10_000_000 * 18_500 / 10 = $18,500` |
| `cum_funding` precision | `i128` | `1e12` (USDC `1e6` per contract scaled by `1e6`) | Avoids rounding dust on fractional positions |

### 2. Accounts (PDAs)

**Program 1: `oracle-print`**
- `OracleConfig` (seeds: `["oracle_config"]`):
  - `admin: Pubkey`, `publisher: Pubkey` (`admin != publisher`)
  - `guarded_mask: u32` (bit `i` = sector `i` guarded)
  - `latest_day: u32` (`YYYYMMDD` or monotonic epoch day; `0` before first print)
  - `latest_published_at: i64` (Unix seconds)
  - `latest_indexes: [u32; 32]`
  - `latest_merkle_root: [u8; 32]`
- `DailyPrint` (seeds: `["print", data_day.to_le_bytes()]`, immutable once initialized):
  - `data_day: u32`, `published_at: i64`, `indexes: [u32; 32]`, `merkle_root: [u8; 32]`, `is_override: bool`

**Program 2: `perp-market`**
- `ProtocolConfig` (seeds: `["config"]`):
  - `admin: Pubkey`, `oracle_program: Pubkey`, `oracle_config: Pubkey`, `usdc_mint: Pubkey`
- `Market` (seeds: `["market", market_id.to_le_bytes()]`):
  - Immutable: `market_id: u16`, `sector_count: u8`, `sectors: [u8; 8]` (indices in `0..32`)
  - Admin config: `max_leverage: u8`, `maint_margin_bps: u16`, `oi_cap_usdc: u64`, `price_band_bps: u16`, `taker_fee_bps: u16`, `funding_cap_bps: u16`, `max_print_age_secs: i64`, `paused: bool`
  - Live accounting: `close_only: bool`, `long_oi: u64`, `short_oi: u64`, `usdc_vault: Pubkey`, `insurance_vault: Pubkey`, `insurance_balance: u64`, `venue_state: Pubkey`
  - Mark & funding: `mark_price: u64`, `twap_price_cum: u128`, `twap_time_cum: u64`, `last_mark_ts: i64`, `last_funding_day: u32`, `cum_funding_long: i128`, `cum_funding_short: i128`
- `TraderAccount` (seeds: `["trader", market.key(), owner.key()]`):
  - `owner: Pubkey`, `market: Pubkey`, `collateral_usdc: u64`, `side: Side` (`Flat | Long | Short`), `size: u64`, `entry_price: u64`, `last_cum_funding: i128`, `opened_at: i64`
- `VenueState` (seeds: `["venue", market.key()]`):
  - Opaque account owned by `perp-market`; layout belongs solely to the compiled `ExecutionVenue` implementation.

### 3. Instructions

**`oracle-print`**
- `init_oracle(publisher: Pubkey)` — admin signer
- `set_guarded(sector_idx: u8, guarded: bool)` — admin signer
- `publish_print(data_day: u32, indexes: [u32; 32], merkle_root: [u8; 32])` — publisher signer
- `publish_print_override(data_day: u32, indexes: [u32; 32], merkle_root: [u8; 32])` — admin signer

**`perp-market` (Write)**
- `init_protocol(oracle_program, oracle_config, usdc_mint)` — admin signer
- `create_market(market_id, sectors, risk_params, venue_init_data: Vec<u8>)` — admin signer
- `update_market_params(risk_params)` — admin signer (cannot change `sectors`)
- `set_paused(paused: bool)` — admin signer
- `fund_insurance(amount: u64)` — admin signer
- `deposit_collateral(amount: u64)` — trader signer (initializes `TraderAccount` if needed)
- `withdraw_collateral(amount: u64)` — trader signer
- `place_order(side: OrderSide, size: u64, limit_price: u64, reduce_only: bool)` — trader signer (IOC)
- `settle_funding()` — permissionless
- `liquidate()` — permissionless (targets `trader_account`, pays liquidator reward to signer's USDC ATA)

**`perp-market` (Read-Only Views via `simulateTransaction`)**
- `quote_order(side: OrderSide, size: u64, limit_price: u64, reduce_only: bool)` -> return data `OrderQuote`
  - Fields: `valid: bool`, `error_code: u16`, `action: TradeAction`, `fill_price: u64`, `post_mark_price: u64`, `impact_bps: i32`, `notional: u64`, `fee: u64`, `required_margin: u64`, `realized_pnl: i64`, `est_liq_index: u64` (`0` = none), `resulting_size: u64`, `resulting_entry: u64`
- `get_depth(sizes: Vec<u64>)` -> return data `DepthSnapshot`
  - Fields: `mark_price: u64`, `index_price: u64`, `asks: Vec<DepthLevel>`, `bids: Vec<DepthLevel>`
  - `DepthLevel`: `size: u64`, `fill_price: u64`, `post_price: u64`, `notional: u64`, `impact_bps: i32`, `outside_band: bool`

### 4. Internal Rust `ExecutionVenue` Trait

```text
pub struct FillResult {
    pub fill_price: u64,       // 1e-4 pp
    pub post_mark_price: u64,  // 1e-4 pp
}

pub trait ExecutionVenue {
    fn init(state: &mut VenueState, init_price: u64, init_data: &[u8]) -> Result<()>;
    fn mark_price(state: &VenueState) -> u64;
    fn quote(state: &VenueState, side: OrderSide, size: u64) -> Result<FillResult>;
    fn fill(state: &mut VenueState, side: OrderSide, size: u64) -> Result<FillResult>;
    fn depth(state: &VenueState, sizes: &[u64]) -> Result<VenueDepth>;
}
```

### 5. Canonical Events & Error Codes

**Events:**
- `PrintPublished { data_day, published_at, indexes, merkle_root, is_override }`
- `TradeFilled { market_id, trader, side, action, size, fill_price, post_mark_price, notional, fee, realized_pnl, ts }`
- `FundingSettled { market_id, data_day, twap_mark, index_price, long_rate_bps, short_rate_bps, insurance_delta, ts }`
- `PositionLiquidated { market_id, trader, liquidator, side, size, index_price, exit_price, reward, shortfall, close_only_triggered, ts }`
- `CollateralChanged { market_id, trader, is_deposit, amount, new_collateral, ts }`

**Canonical Error Codes:**
- Oracle: `Unauthorized`, `SameAdminAndPublisher`, `InvalidIndexSum`, `NonIncreasingDay`, `DailyMoveGuardExceeded`, `InvalidSectorIndex`
- Perp: `SectorNotGuarded`, `BelowMinLot`, `PositionFlipRejected`, `ReduceOnlyViolation`, `SlippageExceeded`, `PriceBandExceeded`, `OiCapExceeded`, `InsufficientCollateral`, `WithdrawalLimitExceeded`, `MarketPaused`, `MarketCloseOnly`, `StaleOraclePrint`, `NotLiquidatable`, `FundingAlreadySettled`, `VenueLiquidityExhausted`

---

## Decisions

### Decision 1: Immediate-fill (IOC / taker) order model in v1
- **Choice:** `place_order` executes atomically against the venue with `limit_price` as slippage protection; no resting limit orders.
- **Alternative considered:** Full CLOB lifecycle (`place_limit_order`, `cancel_order`, `OpenOrders` PDA, collateral locking for open bids/asks).
- **Rationale:** Matches current `perp-market` rules and keeps isolated margin, liquidation, and UI panels identical whether the underlying venue is a vAMM, LP pool, or maker-quoted CLOB.

### Decision 2: Two programs with internal `ExecutionVenue` Rust trait (Option A)
- **Choice:** `oracle-print` + `perp-market`, with `ExecutionVenue` as an internal Rust trait owning a dedicated `VenueState` PDA inside `perp-market`.
- **Alternative considered:** Third separate Venue program invoked via CPI with dynamic `remaining_accounts`.
- **Rationale:** Eliminates CPI authority-surface risks, Compute Unit overhead, and dynamic account-passing complexity in the frontend while keeping the exact same code-level abstraction to swap venue implementations cleanly.

### Decision 3: On-chain read-only `quote_order` and `get_depth` views via `simulateTransaction` (Q1)
- **Choice:** Expose Anchor view instructions returning `OrderQuote` and `DepthSnapshot` via Solana return data.
- **Alternative considered:** Client-side TypeScript `VenueQuoteAdapter` duplicating venue math.
- **Rationale:** Guarantees single source of truth (zero Rust/TS rounding divergence) and ensures swapping the on-chain venue requires zero frontend changes. UI debounces input (~150-250ms) before simulating.

### Decision 4: Canonical Anchor events for history (H1)
- **Choice:** Emit structured Anchor events and reconstruct historical feeds (`recentTrades`, `userFills`, `fundingHistory`, mark-price history) off-chain via RPC log parsing or a lightweight indexer.
- **Alternative considered:** Storing bounded ring buffers on-chain in a `MarketHistory` PDA.
- **Rationale:** Keeps on-chain state minimal and rent low, avoids fixed history truncation, and follows standard Solana architecture.

### Decision 5: TWAP accumulator owned by `Market` (Core) and latest snapshot cached on `OracleConfig`
- **Choice:** `Market` updates its own time-weighted average mark price using `post_mark_price` returned by `Venue::fill`; `OracleConfig` caches the latest print alongside immutable `DailyPrint(day)` PDAs.
- **Rationale:** Removes TWAP bookkeeping from `ExecutionVenue` implementations and lets consuming programs read the latest index, age, and guarded mask from one static account.

---

## Risks / Trade-offs

- **RPC latency on live quotes (Q1)** -> Mitigate on the frontend with input debouncing (150-250ms), stale-response cancellation, and keeping the previous valid quote dimmed while a new simulation is in flight.
- **Event history availability on devnet (H1)** -> Public devnet RPC nodes prune old transaction logs and rate-limit `getSignaturesForAddress`. Mitigate by designing the frontend `EventReader` behind an interface that can start with RPC log fetch on devnet and switch to a dedicated Helius/indexer endpoint without changing UI components.
- **`Pool Curve` tab in `/trade` is vAMM-specific** -> Treat `Pool Curve` as an optional capability on `TradeClient` (`getPoolCurve?()`): render it when the active provider supplies curve data (such as the current local vAMM mock), and gracefully hide it when connected to a generic venue.
- **Leverage slider vs on-chain initial margin check** -> On-chain `perp-market` enforces `max_leverage` per market (not per-order target leverage); the frontend's leverage slider acts as a position-sizing / preview helper, while the program validates against `Market.max_leverage`. Both sides must document this so `quote_order` matches `place_order`.
