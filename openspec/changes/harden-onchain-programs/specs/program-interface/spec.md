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
