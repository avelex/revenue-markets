# Spec Delta

## MODIFIED Requirements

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

### Requirement: Client messages for every error
The client SHALL have a reader-facing message for every error name in the interface definitions of `oracle-print`, `perp-market` and `test-faucet`, and for the client-side outcomes that have no program error: an invalid amount, an insufficient wallet balance, a wallet without SOL for fees, a request declined in the wallet, a network failure and an unknown transaction outcome. The client SHALL decode a program error number to its canonical name.

#### Scenario: Every program error has a message
- **WHEN** the error names in the interface definitions of `oracle-print`, `perp-market` and `test-faucet` are compared with the client's messages
- **THEN** every name has a message, and the comparison fails when a program adds an error the client does not know

#### Scenario: Error number is decoded to its name
- **WHEN** a quote view or a rejected transaction returns a program error number
- **THEN** the client reports the canonical name of that number, and an unknown number as a generic failure, never as a wrong name

## ADDED Requirements

### Requirement: Test USDC claim is an optional client capability
`TradeClient` SHALL treat the test USDC claim as an optional capability: the on-chain client SHALL offer it and SHALL return its outcome asynchronously, as success or as a canonical error code, like a collateral transfer; the mock client SHALL NOT offer it. The interface SHALL show the claim control from the presence of the capability and SHALL NOT branch on the implementation.

#### Scenario: On-chain client
- **WHEN** the interface asks the on-chain client to claim test USDC for a wallet below the cap
- **THEN** the client sends one `test-faucet::claim` signed through the frontend's signer and resolves to the same result shape as a deposit

#### Scenario: Mock client
- **WHEN** the interface runs on the mock client
- **THEN** the capability is absent and no claim control is rendered
