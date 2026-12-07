# Spec Delta

## ADDED Requirements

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
The client SHALL have a reader-facing message for every error name in the interface definitions of `oracle-print` and `perp-market`, and for the client-side outcomes that have no program error: an invalid amount, an insufficient wallet balance, a request declined in the wallet, a network failure and an unknown transaction outcome. The client SHALL decode a program error number to its canonical name.

#### Scenario: Every program error has a message
- **WHEN** the error names in the interface definitions of `oracle-print` and `perp-market` are compared with the client's messages
- **THEN** every name has a message, and the comparison fails when a program adds an error the client does not know

#### Scenario: Error number is decoded to its name
- **WHEN** a quote view or a rejected transaction returns a program error number
- **THEN** the client reports the canonical name of that number, and an unknown number as a generic failure, never as a wrong name
