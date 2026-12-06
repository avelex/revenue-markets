## MODIFIED Requirements

### Requirement: Frontend client adapter boundary
The trading frontend SHALL access market state, trader state, quotes, depth, order execution, collateral transfers, and historical events exclusively through a venue-agnostic `TradeClient` interface, with any venue-specific chart (such as a constant-product curve) treated as an optional capability. The wallet connection SHALL stay outside `TradeClient`: the client SHALL receive the connected trader address, or no address, from the frontend and SHALL NOT connect or disconnect a wallet itself.

#### Scenario: Swapping mock engine for on-chain SDK
- **WHEN** the local mock simulation behind `TradeClient` is replaced with an Anchor SDK implementation targeting devnet
- **THEN** the trading UI components render market data, depth tiers, order quotes, positions, and history without venue-specific branching

#### Scenario: Wallet connection does not depend on the client
- **WHEN** a visitor connects, switches or disconnects a wallet account
- **THEN** the frontend passes the new trader address, or no address, to `TradeClient`, and the same wallet connection code serves the mock client and an on-chain client
