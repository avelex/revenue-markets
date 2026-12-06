## ADDED Requirements

### Requirement: Simulation disclosure
The trading page SHALL label execution as a simulation with no on-chain transaction. Connecting a wallet SHALL NOT trigger a transaction, a message signature or an RPC call. The USDC balance used for trading SHALL be simulated and SHALL be labelled "Simulated USDC" wherever it is shown, so that it is never read as the balance of the connected wallet.

#### Scenario: Connected visitor reads the balance
- **WHEN** a visitor has connected a wallet
- **THEN** the header shows the balance as "Simulated USDC" next to the wallet address, and the collateral dialog names its source as simulated USDC

#### Scenario: Connecting asks the wallet for nothing but the account
- **WHEN** a visitor connects a wallet and places an order
- **THEN** the wallet shows only its connection request, and no signature or transaction request ever appears

### Requirement: Solana wallet connection
Visitors SHALL be able to inspect all market data without a wallet. `Connect Wallet` in the header, the order ticket and the portfolio panel SHALL open one dialog that lists every Solana wallet installed in the browser, with its name and icon. Choosing a wallet SHALL request the connection from it. Once connected, the page SHALL show the account address as `first4…last4` with the full address on hover, and SHALL offer `Disconnect` at any time.

#### Scenario: Visitor connects an installed wallet
- **WHEN** a visitor with Phantom installed activates `Connect Wallet` and chooses Phantom, and approves the request in Phantom
- **THEN** the dialog closes, the header shows the shortened Phantom account address with the full address as hover title, and order execution and collateral transfers unlock

#### Scenario: Several wallets installed
- **WHEN** a visitor with Phantom and Solflare installed activates `Connect Wallet`
- **THEN** the dialog lists both wallets, and the visitor reaches each one with the keyboard

#### Scenario: Visitor disconnects wallet
- **WHEN** a connected visitor activates `Disconnect`
- **THEN** the header and order ticket return to the disconnected state without losing market data

### Requirement: Wallet connection failures
When the browser has no Solana wallet, the dialog SHALL say so and SHALL link to the installation pages of Phantom, Solflare and Backpack. When a wallet declines or fails the connection request, the dialog SHALL stay open, SHALL say that the named wallet did not connect, and the page SHALL stay disconnected.

#### Scenario: No wallet installed
- **WHEN** a visitor whose browser has no Solana wallet activates `Connect Wallet`
- **THEN** the dialog states that no Solana wallet was found and offers links to install Phantom, Solflare and Backpack

#### Scenario: Visitor declines the request
- **WHEN** a visitor chooses Phantom in the dialog and rejects the request in Phantom
- **THEN** the dialog stays open with a message that Phantom did not connect, the wallet list stays usable, and the page stays disconnected

### Requirement: Wallet changes outside the page
The page SHALL follow the wallet. When the connected wallet disconnects or locks on its own side, the page SHALL return to the disconnected state. When the visitor switches the account inside the wallet, the page SHALL show the new address. A wallet that the visitor connected on an earlier visit and has not disconnected SHALL reconnect on page load without a prompt; if the wallet does not approve silently, the page SHALL stay disconnected without an error.

#### Scenario: Wallet disconnects on its own side
- **WHEN** a connected visitor disconnects the site from inside the wallet, or the wallet locks
- **THEN** the page returns to the disconnected state and announces that the wallet disconnected

#### Scenario: Visitor switches account in the wallet
- **WHEN** a connected visitor switches to another account inside the wallet
- **THEN** the header shows the new account address

#### Scenario: Returning visitor
- **WHEN** a visitor who connected Phantom and did not disconnect reloads `/trade`
- **THEN** the page reconnects to Phantom without a prompt and shows the account address

#### Scenario: Visitor disconnected before reload
- **WHEN** a visitor who activated `Disconnect` reloads `/trade`
- **THEN** the page stays disconnected and asks the wallet for nothing

### Requirement: Simulated trader per address
Connecting an address other than the last connected one SHALL start a fresh simulated trader: initial simulated USDC balance, initial isolated collateral, no positions, no trade history. The previous trader's state SHALL be discarded. Reconnecting the last connected address SHALL keep its state until the page reloads. Pool prices, the trade tape and the insurance fund SHALL be shared and keep their state.

#### Scenario: Account switch starts a fresh trader
- **WHEN** a trader holding a `Long` on `APPS` switches the wallet to another account
- **THEN** `Positions` and `Trade History` are empty for the new address, its simulated USDC balance is the initial amount, and the earlier fill stays in the `Trades` tape

#### Scenario: Switching back does not restore
- **WHEN** that trader switches the wallet back to the first account
- **THEN** the first account also starts fresh, with no position

#### Scenario: Reconnecting the same address
- **WHEN** a trader with an open position disconnects and connects the same address again without reloading
- **THEN** the position, collateral and trade history are shown as before

## MODIFIED Requirements

### Requirement: Isolated USDC collateral management
Collateral SHALL be isolated per market in USDC. For the active market, the page SHALL display isolated collateral, market equity, unrealized PnL, and withdrawable collateral per the `perp-market` withdrawal limit rule. A connected trader SHALL be able to deposit or withdraw USDC through an accessible dialog.

#### Scenario: Trader deposits collateral into active market
- **WHEN** a connected trader deposits $2,000 USDC into `LAUNCH`
- **THEN** the simulated USDC balance decreases by $2,000 and `LAUNCH` isolated collateral increases by $2,000 without affecting `APPS` collateral

#### Scenario: Trader attempts to withdraw unrealized profit
- **WHEN** a connected trader has an open position with unrealized profit and requests a withdrawal exceeding collateral minus initial margin
- **THEN** the dialog rejects the withdrawal with an inline explanation stating the maximum withdrawable amount

## REMOVED Requirements

### Requirement: Mock Solana wallet and simulation disclosure
**Reason**: The page connects a real Solana wallet instead of a mock one. Its disclosure, connection and disconnection behavior move to `Simulation disclosure`, `Solana wallet connection`, `Wallet connection failures`, `Wallet changes outside the page` and `Simulated trader per address`.
**Migration**: The "Visitor disconnects wallet" scenario is kept unchanged under `Solana wallet connection`. The "Disconnected visitor connects mock wallet" scenario is replaced by "Visitor connects an installed wallet".
