# Spec Delta

## ADDED Requirements

### Requirement: Execution modes
The trading page SHALL run in one of two execution modes: `Devnet`, where market state and execution come from the on-chain programs on Solana devnet, and `Simulation`, where they come from the local simulation. `Devnet` SHALL be the default. The header SHALL offer a control that switches the mode, and the `mode` query parameter SHALL select it. Requirements of this spec that describe a virtual pool, mock fills or simulated balances apply to `Simulation` mode.

#### Scenario: Default mode
- **WHEN** a visitor opens `/trade`
- **THEN** the page runs in `Devnet` mode

#### Scenario: Visitor switches to Simulation
- **WHEN** a visitor activates `Simulation` in the mode control
- **THEN** the address carries `mode=simulation`, every panel shows the simulated market, and the connected wallet stays connected

#### Scenario: Deep link to Simulation
- **WHEN** a visitor opens `/trade?mode=simulation&market=LAUNCH`
- **THEN** the page opens the simulated `LAUNCH` market and sends no request to a Solana RPC endpoint

#### Scenario: Unknown mode value
- **WHEN** a visitor opens `/trade?mode=mainnet`
- **THEN** the page runs in `Devnet` mode

### Requirement: Mode disclosure
The page SHALL state the active mode next to the wallet control at all times. In `Devnet` mode it SHALL say that trading runs on Solana devnet with test USDC that has no value. In `Simulation` mode it SHALL label execution as a simulation with no on-chain transaction, and connecting a wallet or trading SHALL NOT trigger a transaction, a message signature or an RPC call. The wallet dialog SHALL say whether the active mode asks the wallet to sign.

#### Scenario: Visitor reads the mode in Devnet
- **WHEN** a visitor opens `/trade` in `Devnet` mode
- **THEN** the header names Solana devnet and states that test USDC has no value

#### Scenario: Simulation asks the wallet for nothing but the account
- **WHEN** a visitor in `Simulation` mode connects a wallet and places an order
- **THEN** the wallet shows only its connection request, and no signature or transaction request ever appears

#### Scenario: Wallet dialog in Devnet
- **WHEN** a visitor in `Devnet` mode opens the wallet dialog
- **THEN** the dialog says that orders and collateral transfers will ask the wallet to sign a devnet transaction

### Requirement: Balance label follows the mode
The USDC balance shown next to the wallet address and in the collateral dialog SHALL be labelled "Simulated USDC" in `Simulation` mode and "Test USDC" in `Devnet` mode. In `Devnet` mode it SHALL be the connected wallet's balance of the devnet test USDC token.

#### Scenario: Connected visitor in Simulation
- **WHEN** a visitor has connected a wallet in `Simulation` mode
- **THEN** the header shows the balance as "Simulated USDC" next to the wallet address, and the collateral dialog names its source as simulated USDC

#### Scenario: Connected visitor in Devnet
- **WHEN** a visitor has connected a wallet in `Devnet` mode
- **THEN** the header shows the wallet's test USDC balance labelled "Test USDC"

### Requirement: Devnet market data
In `Devnet` mode the daily index and its data day, the mark price, open interest, insurance fund, pause state, depth tiers and the trader's collateral and position SHALL come from the on-chain programs. The page SHALL refresh them at least every 10 seconds while the tab is visible. Index history older than the on-chain data day SHALL still come from the published files.

#### Scenario: Ticker in Devnet
- **WHEN** a visitor views the `APPS` ticker strip in `Devnet` mode and the market has two-sided quotes
- **THEN** the mark price, the daily index, the basis between them, open interest against the cap, the insurance fund and the on-chain data day are shown

#### Scenario: Another trader fills an order
- **WHEN** another wallet fills an order on the active market
- **THEN** within 10 seconds the mark price, open interest and depth tiers on the page reflect it without a reload

#### Scenario: Hidden tab
- **WHEN** the browser tab is hidden
- **THEN** the page stops refreshing and refreshes again when the tab becomes visible

### Requirement: Devnet market without quotes
When a `Devnet` market has no mark price, the page SHALL show the daily index, SHALL show "No quotes" in place of the mark price, basis and depth tiers, and SHALL NOT show zero or a stale number for them. The order ticket SHALL explain that no order can fill until a quote is posted, and its submit control SHALL be disabled. Collateral deposits and withdrawals SHALL stay available.

#### Scenario: Empty book
- **WHEN** a visitor opens a `Devnet` market in which no maker has a live quote
- **THEN** the ticker shows the daily index and "No quotes" for the mark price, the depth panel shows an empty state, and the order ticket is disabled with the explanation

#### Scenario: Quote appears
- **WHEN** a maker posts a two-sided quote on that market
- **THEN** within 10 seconds the mark price and depth tiers appear and the order ticket becomes usable

### Requirement: Devnet network failure
When the devnet state cannot be loaded, the page SHALL say that Solana devnet could not be reached, SHALL offer `Retry` and a switch to `Simulation`, and SHALL NOT show fabricated market values or trading forms. When a refresh fails after a successful load, the page SHALL keep the last values, SHALL mark them as possibly out of date, and SHALL disable order and collateral submission until a refresh succeeds.

#### Scenario: Endpoint unreachable on load
- **WHEN** a visitor opens `/trade` and every request to the devnet endpoint fails
- **THEN** the page states that Solana devnet could not be reached and offers `Retry` and `Simulation`, with no market values shown

#### Scenario: Programs not found
- **WHEN** the endpoint answers but the market accounts do not exist
- **THEN** the page shows the same state as an unreachable endpoint

#### Scenario: Refresh fails later
- **WHEN** the page has loaded and a later refresh fails
- **THEN** the last values stay visible with an out-of-date notice and the submit controls are disabled until a refresh succeeds

### Requirement: Devnet quote preview
In `Devnet` mode the order preview SHALL come from the program's quote view for the entered side, size, slippage limit and reduce-only flag. While the answer is awaited the preview SHALL show a pending state and the submit control SHALL be disabled. A rejected quote SHALL show the message of the program error inline. The leverage control SHALL NOT be offered; the preview SHALL state the market's maximum leverage and the initial margin the program requires.

#### Scenario: Preview for a valid size
- **WHEN** a connected trader with collateral enters 0.50 contracts on a `Devnet` market with a covering quote
- **THEN** after a pending state the preview shows fill price in `pp`, impact, limit price, notional, initial margin, taker fee and estimated liquidation index as the program returned them

#### Scenario: Size no single quote covers
- **WHEN** the entered size is larger than every live quote on that side
- **THEN** the preview shows the liquidity message inline and the submit control is disabled

#### Scenario: Not enough collateral
- **WHEN** the entered size needs more initial margin than the trader's free collateral
- **THEN** the preview shows the collateral message inline and the submit control is disabled

### Requirement: Devnet transactions are signed by the wallet
In `Devnet` mode, placing or closing an order, depositing and withdrawing SHALL each send one transaction that the connected wallet signs. From submission until the outcome the control that started it SHALL show a pending state and SHALL NOT accept a second submission. On confirmation the page SHALL announce the result and show the new collateral and position. A transaction signature SHALL be shown as a link to a devnet explorer.

#### Scenario: Trader opens a position
- **WHEN** a connected trader with collateral submits a valid 0.50-contract `Long` and approves it in the wallet
- **THEN** the ticket shows pending, then the position appears in `Positions`, collateral reflects the fee, and the confirmation links to the transaction

#### Scenario: Trader declines in the wallet
- **WHEN** the trader rejects the request in the wallet
- **THEN** the page says that the request was declined, changes no balance or position, and the control is usable again

#### Scenario: Program rejects the transaction
- **WHEN** the book changes after the preview and the program rejects the order
- **THEN** the page shows the message of the program error inline and changes no balance or position

#### Scenario: Outcome unknown
- **WHEN** the transaction is sent and no confirmation arrives within 60 seconds
- **THEN** the page says that the outcome is unknown, links to the transaction, and refreshes the trader's state

#### Scenario: Double submission
- **WHEN** the trader activates the submit control twice while the first transaction is pending
- **THEN** one transaction is sent

### Requirement: Devnet collateral needs test USDC
In `Devnet` mode a deposit SHALL be limited to the wallet's test USDC balance. When the wallet holds no test USDC, the collateral dialog SHALL say that trading on devnet needs test USDC that this page does not hand out, SHALL disable the deposit control, and SHALL point to `Simulation` mode.

#### Scenario: Wallet without test USDC
- **WHEN** a connected visitor whose wallet holds no test USDC opens the deposit dialog in `Devnet` mode
- **THEN** the dialog explains that test USDC is needed and not handed out here, the deposit control is disabled, and a control switches to `Simulation`

#### Scenario: First deposit
- **WHEN** a trader who never deposited into `LAUNCH` deposits 2,000 test USDC and approves in the wallet
- **THEN** the wallet's test USDC balance decreases by 2,000 and `LAUNCH` isolated collateral shows 2,000 without affecting other markets

### Requirement: Devnet history scope
In `Devnet` mode `Trade History` and the `Trades` tape SHALL list the fills made from this page since it was loaded, and SHALL say so. `Funding History` SHALL show an empty state that says funding history is not available on devnet yet. The `Pool Curve` chart view SHALL NOT be offered.

#### Scenario: Fill made in this session
- **WHEN** a trader's order is confirmed in `Devnet` mode
- **THEN** the fill appears at the top of `Trades` and in `Trade History` with the size, price and fee the program reported

#### Scenario: Visitor reads the tape after a reload
- **WHEN** a visitor reloads `/trade` in `Devnet` mode
- **THEN** `Trades` and `Trade History` are empty and state that they list this session's fills only

#### Scenario: Chart views in Devnet
- **WHEN** a visitor opens the chart panel in `Devnet` mode
- **THEN** `Price` and `Funding` are offered and `Pool Curve` is not

## REMOVED Requirements

### Requirement: Simulation disclosure
**Reason**: The page is no longer simulation-only. Disclosure now depends on the execution mode.
**Migration**: Covered by `Mode disclosure` and `Balance label follows the mode`, which keep both former scenarios for `Simulation` mode.
