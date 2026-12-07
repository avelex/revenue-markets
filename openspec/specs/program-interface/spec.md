# program-interface Specification

## Purpose

Defines the stable, venue-agnostic contract between the REM trading interface/client SDK and the Solana on-chain programs (`oracle-print` and `perp-market`), decoupling UI quoting, execution, accounting, and history ingestion from concrete execution-venue mechanics such as vAMM, CLOB, or LP pools.

## Requirements

### Requirement: Two-program Solana topology with single trading entrypoint
The on-chain trading architecture SHALL consist of two Solana programs: `oracle-print` for daily sector index prints and `perp-market` as the single trading entrypoint and clearinghouse. Clients SHALL submit all trading, margin, funding, and liquidation transactions to `perp-market` and SHALL NOT submit orders directly to an execution venue. A third program, `test-faucet`, SHALL only hand out test USDC: it SHALL NOT call either trading program, and neither SHALL call it or read its state.

#### Scenario: Trader places an order through the entrypoint
- **WHEN** a client submits a perpetual order for an active market
- **THEN** the transaction invokes `perp-market::place_order` and never calls a venue-specific instruction directly

#### Scenario: Oracle is shared across consumers
- **WHEN** `perp-market` or another downstream program needs the latest sector index and print age
- **THEN** it reads the canonical state exposed by `oracle-print` without copying oracle logic into the consuming program

#### Scenario: Faucet stays outside trading
- **WHEN** the accounts and program calls of `perp-market` and `oracle-print` are searched for `test-faucet`
- **THEN** none is found, and a deposit of claimed test USDC is an ordinary `perp-market::deposit_collateral`

### Requirement: Venue-agnostic execution boundary inside perp-market
`perp-market` SHALL isolate quote storage and the choice of counterparty behind an internal execution-venue boundary backed by a dedicated per-market `VenueState` account. The boundary SHALL return the fill price, the mark price after the fill and the counterparty. Replacing how the venue chooses a counterparty SHALL NOT change the taker instruction signatures, core account schemas, event schemas, or error codes of `perp-market`.

#### Scenario: Underlying venue implementation changes
- **WHEN** the venue module inside `perp-market` is replaced by another immediate-fill venue that names one counterparty per fill
- **THEN** existing clients can execute `place_order`, `deposit_collateral`, `withdraw_collateral`, `settle_funding`, `liquidate`, `quote_order`, and `get_depth` without changing their instruction or event decoders

### Requirement: Immediate-fill taker order model in v1
In v1, a taker order SHALL be immediate-fill only, via `place_order(side, size, limit_price, reduce_only)`, with the counterparty's trader account passed as an account. Liquidity SHALL come from maker quotes: at most one quote per trader and market, with a bid and an ask. Per-order open-order accounts, partial fills and fills against more than one counterparty SHALL NOT be part of the v1 contract.

#### Scenario: Order fills atomically or reverts
- **WHEN** a trader submits `place_order` with a `limit_price`
- **THEN** the order either fills for the full requested `size` within `limit_price` in the same transaction or reverts with no state change

#### Scenario: Wrong counterparty account
- **WHEN** a trader submits `place_order` with a trader account that does not belong to the owner of the best quote covering the order
- **THEN** the transaction reverts with no state change

### Requirement: On-chain read-only quote and depth views
`perp-market` SHALL expose read-only view instructions `quote_order` and `get_depth`, executable via RPC `simulateTransaction` and returning structured return data (`OrderQuote` and `DepthSnapshot`). The trading interface SHALL obtain pre-trade quotes, the counterparty to pass to `place_order`, and execution depth from these view responses without duplicating execution-venue math in client code.

#### Scenario: Client previews an order without venue math
- **WHEN** a trader enters an order size in the UI and the client simulates `perp-market::quote_order`
- **THEN** the view returns `valid`, `error_code`, `action`, `maker`, `fill_price`, `post_mark_price`, `impact_bps`, `notional`, `fee`, `required_margin`, `realized_pnl`, `est_liq_index`, `resulting_size`, and `resulting_entry`

#### Scenario: Client fetches venue-agnostic depth
- **WHEN** the client simulates `perp-market::get_depth` with target contract sizes
- **THEN** the view returns `mark_price`, `index_price`, and discrete `asks` and `bids` tiers (`size`, `fill_price`, `post_price`, `notional`, `impact_bps`, `outside_band`), one tier for each requested size that a single live quote covers

### Requirement: Fixed-point numerical contract
All accounts, instructions, views, and events SHALL use integer fixed-point scales: prices and sector indexes in `1e-4 pp` (sector sum `1_000_000`), contract sizes in `1e-6` contracts (min lot `10_000`), USDC amounts and signed PnL in `1e-6` USDC, and ratios or rates in basis points (`100% = 10_000`).

#### Scenario: Exact notional calculation across Rust and TypeScript
- **WHEN** a 10-contract order (`size = 10_000_000`) fills at `1.85 pp` (`price = 18_500`)
- **THEN** both the program and the client compute `notional = size * price / 10 = 18_500_000_000` (`$18,500.000000` USDC) with no floating-point drift

### Requirement: Canonical on-chain events for historical UI views
Because Solana accounts hold current state rather than unbounded history, `oracle-print` and `perp-market` SHALL emit structured, versioned canonical events for every state transition needed by historical UI panels: `PrintPublished`, `TradeFilled`, `FundingSettled`, `PositionLiquidated`, and `CollateralChanged`. Historical feeds (`Trades`, `Trade History`, `Funding History`, and mark-price series) SHALL be reconstructed from these events rather than from on-chain history ring buffers.

#### Scenario: Trade execution feeds tape and trade history
- **WHEN** `perp-market::place_order` succeeds
- **THEN** the program emits a `TradeFilled` event containing `market_id`, `trader`, `side`, `action`, `size`, `fill_price`, `post_mark_price`, `notional`, `fee`, `realized_pnl`, and `ts`

#### Scenario: Funding settlement feeds funding history
- **WHEN** `perp-market::settle_funding` settles a new print
- **THEN** the program emits a `FundingSettled` event containing `market_id`, `data_day`, `twap_mark`, `index_price`, `long_rate_bps`, `short_rate_bps`, `insurance_delta`, and `ts`

### Requirement: Canonical error codes mapped to user feedback
`oracle-print` and `perp-market` SHALL expose deterministic named error codes for every rejected rule (such as lot size, flip, reduce-only, slippage, price band, OI cap, collateral, withdrawal limit, pause, close-only, stale print, unguarded sector, liquidation, funding, and liquidity). Both `quote_order` and transaction execution SHALL return the same canonical error code for a given violation.

#### Scenario: Quote and execution return matching error code
- **WHEN** an order violates the market price band
- **THEN** both `quote_order` and `place_order` report `PriceBandExceeded`, allowing the UI to render the corresponding inline message

### Requirement: Frontend client adapter boundary
The trading frontend SHALL access market state, trader state, quotes, depth, order execution, collateral transfers, and historical events exclusively through a venue-agnostic `TradeClient` interface, with any venue-specific chart (such as a constant-product curve) treated as an optional capability. The wallet connection SHALL stay outside `TradeClient`: the client SHALL receive the connected trader address, or no address, from the frontend and SHALL NOT connect or disconnect a wallet itself.

#### Scenario: Swapping mock engine for on-chain SDK
- **WHEN** the local mock simulation behind `TradeClient` is replaced with an Anchor SDK implementation targeting devnet
- **THEN** the trading UI components render market data, depth tiers, order quotes, positions, and history without venue-specific branching

#### Scenario: Wallet connection does not depend on the client
- **WHEN** a visitor connects, switches or disconnects a wallet account
- **THEN** the frontend passes the new trader address, or no address, to `TradeClient`, and the same wallet connection code serves the mock client and an on-chain client

### Requirement: Maker quote instructions
`perp-market` SHALL expose `post_quote(bid_price, bid_size, ask_price, ask_size)` signed by the quoting trader and `cancel_quote()` that names the quote's owner by account. `cancel_quote` SHALL succeed for the owner, and for any signer when the quote is no longer live or no longer backed by its owner's collateral. Quotes SHALL be stored in the market's `VenueState` account; there SHALL be no per-order accounts.

#### Scenario: Maker posts and cancels
- **WHEN** a trader sends `post_quote` and later `cancel_quote` for their own quote
- **THEN** the quote appears in `VenueState` after the first transaction and is gone after the second

#### Scenario: Third party removes a healthy quote
- **WHEN** a signer other than the owner sends `cancel_quote` for a live quote that is backed by its owner's collateral
- **THEN** the transaction is rejected

### Requirement: Client reads are a snapshot and writes are asynchronous
A `TradeClient` SHALL answer every read (markets, trader accounts, depth, quotes, history) immediately from its latest snapshot and SHALL notify its subscribers when the snapshot changes. A read whose answer is not known yet SHALL say so instead of returning a made-up value: a mark price can be absent, and a quote can be pending. Order placement and collateral transfers SHALL return their outcome asynchronously, as success or as a canonical error code.

#### Scenario: Quote not yet known
- **WHEN** the interface asks an on-chain client for a quote with new parameters
- **THEN** the client answers at once with a pending quote, and notifies subscribers when the program's answer arrives

#### Scenario: Same client code path for both implementations
- **WHEN** the interface awaits an order placed through the mock client and one placed through the on-chain client
- **THEN** both resolve to the same result shape, and the interface has no branch on the implementation

#### Scenario: Market without a mark price
- **WHEN** a market has no live two-sided quote
- **THEN** the client reports the mark price as absent, not as zero

### Requirement: Transaction signing is supplied by the frontend
A `TradeClient` that sends transactions SHALL receive the ability to sign and send them from the frontend together with the trader address, and SHALL NOT hold a private key or talk to a wallet itself. Without that ability the client SHALL still serve every read.

#### Scenario: Read-only visitor
- **WHEN** no wallet is connected
- **THEN** the on-chain client serves markets, depth and quotes, and reports the trader as absent

#### Scenario: Test signer
- **WHEN** a test supplies a signer backed by a local keypair instead of a wallet
- **THEN** the on-chain client places orders with it without any change to the client

### Requirement: Client messages for every error
The client SHALL have a reader-facing message for every error name in the interface definitions of `oracle-print`, `perp-market` and `test-faucet`, and for the client-side outcomes that have no program error: an invalid amount, an insufficient wallet balance, a wallet without SOL for fees, a request declined in the wallet, a network failure and an unknown transaction outcome. The client SHALL decode a program error number to its canonical name.

#### Scenario: Every program error has a message
- **WHEN** the error names in the interface definitions of `oracle-print`, `perp-market` and `test-faucet` are compared with the client's messages
- **THEN** every name has a message, and the comparison fails when a program adds an error the client does not know

#### Scenario: Error number is decoded to its name
- **WHEN** a quote view or a rejected transaction returns a program error number
- **THEN** the client reports the canonical name of that number, and an unknown number as a generic failure, never as a wrong name

### Requirement: Test USDC claim is an optional client capability
`TradeClient` SHALL treat the test USDC claim as an optional capability: the on-chain client SHALL offer it and SHALL return its outcome asynchronously, as success or as a canonical error code, like a collateral transfer; the mock client SHALL NOT offer it. The interface SHALL show the claim control from the presence of the capability and SHALL NOT branch on the implementation.

#### Scenario: On-chain client
- **WHEN** the interface asks the on-chain client to claim test USDC for a wallet below the cap
- **THEN** the client sends one `test-faucet::claim` signed through the frontend's signer and resolves to the same result shape as a deposit

#### Scenario: Mock client
- **WHEN** the interface runs on the mock client
- **THEN** the capability is absent and no claim control is rendered
