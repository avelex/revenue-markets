# Spec Delta

## ADDED Requirements

### Requirement: Maker quote instructions
`perp-market` SHALL expose `post_quote(bid_price, bid_size, ask_price, ask_size)` signed by the quoting trader and `cancel_quote()` that names the quote's owner by account. `cancel_quote` SHALL succeed for the owner, and for any signer when the quote is no longer live or no longer backed by its owner's collateral. Quotes SHALL be stored in the market's `VenueState` account; there SHALL be no per-order accounts.

#### Scenario: Maker posts and cancels
- **WHEN** a trader sends `post_quote` and later `cancel_quote` for their own quote
- **THEN** the quote appears in `VenueState` after the first transaction and is gone after the second

#### Scenario: Third party removes a healthy quote
- **WHEN** a signer other than the owner sends `cancel_quote` for a live quote that is backed by its owner's collateral
- **THEN** the transaction is rejected

## MODIFIED Requirements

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
