# trading-page Specification

## Purpose

The perpetual trading interface at `/trade` for REM sector revenue markets. It runs in two execution modes. In `Devnet` mode it reads the daily index, maker quotes, depth, collateral and positions from the `oracle-print` and `perp-market` programs on Solana devnet, and every order or collateral transfer is a devnet transaction the connected wallet signs, paid in test USDC that has no value. In `Simulation` mode it trades against constant-product virtual pools in the browser, with simulated USDC and no on-chain transaction, under the rules defined in `perp-market`. In both modes visitors compare each sector's daily index with the market price, connect a Solana wallet, manage isolated USDC collateral per market, and open, reduce and close long and short positions.

## Requirements

### Requirement: Daily index values come from published files
The trading page SHALL load each market's daily index, historical series, and constituent protocols from the published daily index file of the data day that the published pointer file names, and from the protocol registry. It SHALL NOT hold a data day of its own. When those files or the pointer cannot be loaded, or the index file states a data day other than the one the pointer names, the page SHALL display an error state with a reload instruction and SHALL NOT fabricate fallback index values.

#### Scenario: Published data loads normally
- **WHEN** a visitor opens `/trade` and the daily index and registry files load
- **THEN** the default market (`APPS`) displays its daily index in `pp`, its 365-day index history, and its registered sector protocols from the published files

#### Scenario: Daily index file unavailable
- **WHEN** the daily index file fails to load on `/trade`
- **THEN** the page states that the daily index could not be loaded and displays no fabricated index values or trading forms

#### Scenario: Pointer unavailable
- **WHEN** the pointer file fails to load on `/trade`
- **THEN** the page states that the daily index could not be loaded, offers a reload, and displays no index values or trading forms

#### Scenario: Later data day
- **WHEN** the pointer file names a later data day and `/trade` is loaded again
- **THEN** the page shows the daily index and history of that day without any change to the page

### Requirement: Eligible perpetual markets and market switcher
The trading page SHALL offer the seven perpetual-eligible sector markets (`APPS`, `LAUNCH`, `DEX`, `MINING` at up to 2x leverage; `CARDS`, `YIELD`, `MEV` at 1x leverage), defaulting to `APPS`. A visitor SHALL be able to switch markets via a market selector or the `market` query parameter on `/trade`, updating every panel to the selected market.

#### Scenario: Visitor switches from APPS to CARDS
- **WHEN** a visitor selects `CARDS` from the market selector
- **THEN** the active market updates to `CARDS`, maximum leverage changes to 1x, and the chart, pool ladder, ticker metrics, and isolated collateral panel reflect `CARDS`

#### Scenario: Deep link to a specific market
- **WHEN** a visitor opens `/trade?market=LAUNCH`
- **THEN** the trading page opens directly on the `LAUNCH` market

#### Scenario: Unknown market query parameter
- **WHEN** a visitor opens `/trade?market=UNKNOWN`
- **THEN** the trading page falls back to the default `APPS` market

### Requirement: Market ticker strip
The trading page SHALL display a market summary strip for the selected market showing the market name and sector icon, maximum leverage badge, current virtual pool price in `pp`, daily index in `pp`, pool-versus-index basis, estimated daily funding rate, open interest versus cap, insurance fund balance, and active data day.

#### Scenario: Ticker distinguishes pool price from daily index
- **WHEN** a visitor views the `APPS` ticker strip
- **THEN** both the virtual pool price and the daily index are shown separately in `pp`, together with the basis between them and the active data day

### Requirement: Price chart with pool and daily index
The trading page SHALL render a responsive interactive `Price` chart showing the published daily index history alongside the simulated virtual pool price and ±10% price band reference. It SHALL support `14D`, `30D`, `90D`, and `1Y` visible-range presets, pan and zoom with a `Reset` control, pointer, touch, and keyboard arrow crosshair inspection, and overlays for an open position's entry and liquidation levels plus user fill markers.

#### Scenario: Visitor switches timeframes and scrubs the chart
- **WHEN** a visitor selects `90D` on the `Price` view and moves the pointer or presses ArrowLeft or ArrowRight across the chart
- **THEN** the chart rescales to the last 90 data days and the readout updates with the hovered day, daily index in `pp`, and pool price

#### Scenario: Visitor pans or zooms the chart and resets the view
- **WHEN** a visitor zooms or pans the `Price` chart into earlier history and activates `Reset`
- **THEN** the chart restores the visible time range and automatic price scale for the selected timeframe

#### Scenario: Open position and trade fills appear on the chart
- **WHEN** a connected trader opens a position on the active market
- **THEN** the `Price` chart updates the virtual pool series immediately, displays horizontal reference lines for the position entry price and estimated liquidation index, and marks the fill on the active data day

### Requirement: Pool curve and funding chart views
The chart panel SHALL offer `Pool Curve` and `Funding` views alongside `Price`. `Pool Curve` SHALL plot the constant-product virtual pool execution curve with current pool price, daily index, ±10% band bounds, and live impact for the entered order size. `Funding` SHALL plot recent daily funding rates with ±2% cap context and non-color direction cues.

#### Scenario: Visitor inspects the virtual pool curve
- **WHEN** a visitor enters a buy size in the order ticket and switches the chart to `Pool Curve`
- **THEN** the curve highlights the estimated post-trade pool price relative to the current pool price, daily index, and ±10% price band

#### Scenario: Visitor views funding history chart
- **WHEN** a visitor switches the chart to `Funding`
- **THEN** the chart displays recent daily funding rates and states whether longs pay shorts or shorts pay longs

### Requirement: Virtual pool liquidity ladder
The trading page SHALL display a `Pool Ladder` tab showing buy (above pool price) and sell (below pool price) execution tiers computed from the constant-product virtual pool, with price in `pp`, contract size, USD notional, and ±10% band markers. Activating an available tier SHALL prefill the order side and size in the order ticket, and the size field SHALL briefly change colour to show where the size went.

#### Scenario: Clicking a liquidity tier prefills the order ticket
- **WHEN** a visitor activates an available buy tier in `Pool Ladder`
- **THEN** the order ticket switches to `Long` and populates the corresponding contract size

#### Scenario: Prefilled size field highlights
- **WHEN** a visitor activates an available tier, and then another one
- **THEN** the size field of the order ticket takes the accent surface colour and fades back to its resting colour within 300ms, each time

#### Scenario: Highlight under reduced motion
- **WHEN** the visitor's system asks for reduced motion and the visitor activates an available tier
- **THEN** the size field still highlights, because the highlight changes colour and moves nothing

### Requirement: Recent pool trades tape
The trading page SHALL provide a `Trades` tab listing recent mock pool fills for the active market with time, side, fill price in `pp`, contract size, and USD notional. Executing a mock order SHALL prepend the fill to the tape and update the pool price across the terminal.

#### Scenario: Trade execution updates the pool tape
- **WHEN** a connected trader executes a 0.50-contract long on `APPS`
- **THEN** the new fill appears at the top of `Trades` and the virtual pool price moves higher in the ticker, chart, and pool ladder

### Requirement: Isolated USDC collateral management
Collateral SHALL be isolated per market in USDC. For the active market, the page SHALL display isolated collateral, market equity, unrealized PnL, and withdrawable collateral per the `perp-market` withdrawal limit rule. A connected trader SHALL be able to deposit or withdraw USDC through an accessible dialog.

#### Scenario: Trader deposits collateral into active market
- **WHEN** a connected trader deposits $2,000 USDC into `LAUNCH`
- **THEN** the simulated USDC balance decreases by $2,000 and `LAUNCH` isolated collateral increases by $2,000 without affecting `APPS` collateral

#### Scenario: Trader attempts to withdraw unrealized profit
- **WHEN** a connected trader has an open position with unrealized profit and requests a withdrawal exceeding collateral minus initial margin
- **THEN** the dialog rejects the withdrawal with an inline explanation stating the maximum withdrawable amount

### Requirement: Order entry and live quote preview
The trading page SHALL provide an order ticket with `Long`/`Short` side selection, leverage control up to the market maximum, synced contract size (`$1,000` per `1 pp`, minimum `0.01`) and USD notional inputs, percentage quick-picks, `Reduce-only` toggle, and `Max slippage` limit price. It SHALL show a live preview of fill price, impact, limit price, notional, initial margin, 0.10% taker fee, and estimated liquidation index.

#### Scenario: Live quote updates with size
- **WHEN** a visitor enters 0.50 contracts on `APPS`
- **THEN** the preview displays estimated fill price in `pp`, price impact, notional, required initial margin, 0.10% taker fee, and estimated liquidation index in `pp`

### Requirement: Mock perpetual order execution and validation
Submitting an order SHALL enforce `perp-market` rules: rejecting orders below `0.01` contracts, exceeding collateral, pushing the pool price further outside the ±10% band, breaching slippage or open interest caps, increasing exposure under reduce-only, or flipping an open position side. Valid orders SHALL update pool price, insurance fund, open interest, net position, and trade history.

#### Scenario: Trader opens a leveraged long position
- **WHEN** a connected trader submits a valid 0.50-contract `Long` order on `APPS`
- **THEN** the order fills against the virtual pool, the pool price moves higher, the 0.10% taker fee moves from isolated collateral to the insurance fund, and a 0.50-contract long appears in `Positions`

#### Scenario: Order that would flip position side is rejected
- **WHEN** a connected trader holding a 0.50-contract `Long` on `APPS` submits a 0.75-contract `Short`
- **THEN** the order is rejected with an inline error instructing the trader to close the existing position before opening the opposite side

#### Scenario: Order pushing pool price outside ±10% band is rejected
- **WHEN** a connected trader submits an order large enough to move the pool price more than 10% away from the daily index
- **THEN** the order is rejected with an inline error citing the ±10% price band

### Requirement: Positions and close confirmation
The portfolio panel SHALL provide a `Positions` tab listing all open mock positions across markets with side, size, entry price, pool price, daily index, unrealized PnL, liquidation index, and margin. Closing a position from the table SHALL require confirmation in an accessible dialog before settling realized PnL net of taker fee into isolated collateral.

#### Scenario: Trader closes a position from the Positions tab
- **WHEN** a trader activates `Close` on an open `APPS` position and confirms in the confirmation dialog
- **THEN** the position closes against the virtual pool, realized PnL net of taker fee settles into `APPS` isolated collateral, and the fill appears in `Trade History`

### Requirement: History, collateral, and market specification tabs
Alongside `Positions`, the portfolio panel SHALL offer `Trade History`, `Funding History`, `Collateral` (per-market isolated balances with deposit/withdraw triggers), and `Market Specs` (contract parameters and the active sector's registered protocols ordered by 14-day revenue from the published files).

#### Scenario: Visitor inspects Market Specs
- **WHEN** a visitor selects the `Market Specs` tab on `APPS`
- **THEN** the panel shows the contract specification and the sector's registered protocols ordered by 14-day revenue with their share of the sector

### Requirement: Visual parity and plain vocabulary
The trading page SHALL match the landing page's obsidian charcoal tokens, `2px` radius, `Geist` and `Geist Mono` tabular numerals, and Signal Vermilion accent, pairing high-contrast long and short tokens with explicit text or sign cues. Reader-facing text SHALL use "daily index", "revenue record", and "pp", and SHALL NOT contain "print", "provisional", or data vendor names.

#### Scenario: Vocabulary check
- **WHEN** all reader-facing text on `/trade` is inspected
- **THEN** it uses "daily index" and "pp" and contains none of the words "print", "provisional", "Dune", or "DefiLlama"

### Requirement: Keyboard accessibility and responsive reflow
The trading page SHALL support full keyboard navigation with visible focus rings, honor `prefers-reduced-motion`, and reflow cleanly without horizontal page overflow at 1440px, 1024px, 390px, and 320px viewports.

#### Scenario: Mobile reflow at 320px width
- **WHEN** a visitor opens `/trade` at a 320px viewport width
- **THEN** the ticker, chart, order ticket, and portfolio panels stack cleanly with no horizontal page overflow and form controls remain legible and reachable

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
In `Devnet` mode a deposit SHALL be limited to the wallet's test USDC balance. When the wallet holds no test USDC, the collateral dialog SHALL say that trading on devnet needs test USDC, SHALL disable the deposit control, SHALL offer `Get test USDC`, and SHALL point to `Simulation` mode.

#### Scenario: Wallet without test USDC
- **WHEN** a connected visitor whose wallet holds no test USDC opens the deposit dialog in `Devnet` mode
- **THEN** the dialog explains that test USDC is needed, the deposit control is disabled, `Get test USDC` is offered, and a control switches to `Simulation`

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
