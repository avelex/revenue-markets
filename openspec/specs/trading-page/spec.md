# trading-page Specification

## Purpose

The client-side perpetual trading interface at `/trade` for REM sector revenue markets. It lets visitors inspect sector indexes alongside simulated virtual pool prices, connect a real Solana wallet while trading stays simulated, manage isolated simulated USDC collateral per market, and simulate long and short perpetual orders against constant-product virtual pools using the rules defined in `perp-market`.

## Requirements

### Requirement: Daily index values come from published files
The trading page SHALL load each market's daily index, historical series, and constituent protocols from the published daily index file and protocol registry. When those files cannot be loaded, the page SHALL display an error state with a reload instruction and SHALL NOT fabricate fallback index values.

#### Scenario: Published data loads normally
- **WHEN** a visitor opens `/trade` and the daily index and registry files load
- **THEN** the default market (`APPS`) displays its daily index in `pp`, its 365-day index history, and its registered sector protocols from the published files

#### Scenario: Daily index file unavailable
- **WHEN** the daily index file fails to load on `/trade`
- **THEN** the page states that the daily index could not be loaded and displays no fabricated index values or trading forms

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
