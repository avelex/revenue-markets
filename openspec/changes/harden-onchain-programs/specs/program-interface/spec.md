# Spec Delta

## ADDED Requirements

### Requirement: Exact preview with the counterparty account
`quote_order` SHALL take the counterparty's trader account as an optional account. Without it the view SHALL check the taker's side of the order and name the counterparty. With it the view SHALL run the order the way `place_order` runs it, on copies of the accounts, and report the error `place_order` would report.

#### Scenario: Preview without the counterparty account
- **WHEN** the client simulates `quote_order` without a maker account for an order whose taker side is sound and whose fill would exceed the open interest cap
- **THEN** the view returns `valid` true and the `maker` whose trader account the order needs

#### Scenario: Preview with the counterparty account
- **WHEN** the client simulates the same `quote_order` with the trader account of that maker
- **THEN** the view returns `valid` false and the error code of `OiCapExceeded`, the error `place_order` returns for the same arguments

### Requirement: Account settlement by anyone
`perp-market` SHALL expose `settle_trader()` that names a trader account and needs no signature from its owner. It SHALL settle funding for that account, collect the unrealized loss of its position into the settlement pool and release what the pool can pay of its pending balance. `TraderAccount` SHALL carry `pending_usdc` and `Market` SHALL carry `pnl_pool`. A client SHALL show `collateral_usdc + pending_usdc` as the trader's balance.

#### Scenario: Winner collects from the losing side
- **WHEN** a trader whose gain is pending sends `settle_trader` for a trader with an unrealized loss and then `withdraw_collateral`
- **THEN** the withdrawal can include the part of the gain that the loss covered

#### Scenario: Balance shown to a trader
- **WHEN** a trader's account holds `collateral_usdc` of $976.98 and `pending_usdc` of $20
- **THEN** the client shows a balance of $996.98 and, as withdrawable, what the withdrawal limit gives
