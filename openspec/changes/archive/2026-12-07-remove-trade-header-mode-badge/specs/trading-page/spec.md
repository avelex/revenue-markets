# Spec Delta

## MODIFIED Requirements

### Requirement: Mode disclosure
The page SHALL state the active mode in its status bar at all times. In `Devnet` mode it SHALL say that trading runs on Solana devnet with test USDC that has no value. In `Simulation` mode it SHALL label execution as a simulation with no on-chain transaction, and connecting a wallet or trading SHALL NOT trigger a transaction, a message signature or an RPC call. The wallet dialog SHALL say whether the active mode asks the wallet to sign.

#### Scenario: Visitor reads the mode in Devnet
- **WHEN** a visitor opens `/trade` in `Devnet` mode
- **THEN** the status bar names Solana devnet and states that test USDC has no value

#### Scenario: Simulation asks the wallet for nothing but the account
- **WHEN** a visitor in `Simulation` mode connects a wallet and places an order
- **THEN** the wallet shows only its connection request, and no signature or transaction request ever appears

#### Scenario: Wallet dialog in Devnet
- **WHEN** a visitor in `Devnet` mode opens the wallet dialog
- **THEN** the dialog says that orders and collateral transfers will ask the wallet to sign a devnet transaction
