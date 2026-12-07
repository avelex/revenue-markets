# Spec Delta

## ADDED Requirements

### Requirement: Devnet test USDC from the faucet
In `Devnet` mode, while the connected wallet holds less than 10,000 test USDC, the deposit dialog SHALL offer a `Get test USDC` control that sends one `test-faucet` claim signed by the wallet. The claim SHALL follow the pending, declined, rejected and unknown-outcome behavior of the other devnet transactions. On confirmation the dialog SHALL show the new balance and SHALL accept a deposit without being reopened. `Simulation` mode SHALL NOT show the control.

#### Scenario: Visitor claims test USDC
- **WHEN** a connected visitor whose wallet holds no test USDC activates `Get test USDC` and approves in the wallet
- **THEN** the control shows pending, then the dialog shows 10,000 available test USDC, announces the result with a link to the transaction, and the deposit control is enabled

#### Scenario: Wallet at the cap
- **WHEN** a connected visitor whose wallet holds 10,000 test USDC or more opens the deposit dialog
- **THEN** the dialog shows no `Get test USDC` control

#### Scenario: Wallet without devnet SOL
- **WHEN** a connected visitor whose wallet cannot pay the transaction activates `Get test USDC`
- **THEN** no request reaches the wallet, and the dialog says that the wallet needs devnet SOL for fees and links to the Solana devnet faucet

#### Scenario: Visitor declines the claim
- **WHEN** the visitor rejects the claim in the wallet
- **THEN** the dialog says that the request was declined, the balance is unchanged, and the control is usable again

#### Scenario: Double activation
- **WHEN** the visitor activates `Get test USDC` twice while the first claim is pending
- **THEN** one transaction is sent

#### Scenario: Simulation mode
- **WHEN** a connected visitor opens the deposit dialog in `Simulation` mode
- **THEN** the dialog shows no `Get test USDC` control and asks the wallet for nothing

#### Scenario: Keyboard
- **WHEN** a visitor moves through the deposit dialog with the keyboard
- **THEN** `Get test USDC` receives focus, the Enter and Space keys activate it, and its pending state and outcome are announced

## MODIFIED Requirements

### Requirement: Devnet collateral needs test USDC
In `Devnet` mode a deposit SHALL be limited to the wallet's test USDC balance. When the wallet holds no test USDC, the collateral dialog SHALL say that trading on devnet needs test USDC, SHALL disable the deposit control, SHALL offer `Get test USDC`, and SHALL point to `Simulation` mode.

#### Scenario: Wallet without test USDC
- **WHEN** a connected visitor whose wallet holds no test USDC opens the deposit dialog in `Devnet` mode
- **THEN** the dialog explains that test USDC is needed, the deposit control is disabled, `Get test USDC` is offered, and a control switches to `Simulation`

#### Scenario: First deposit
- **WHEN** a trader who never deposited into `LAUNCH` deposits 2,000 test USDC and approves in the wallet
- **THEN** the wallet's test USDC balance decreases by 2,000 and `LAUNCH` isolated collateral shows 2,000 without affecting other markets
