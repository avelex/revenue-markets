# landing-page Specification

## Purpose

The public page of the project and the first part of its demo: it shows a hackathon judge the latest print, the sector indexes with their history, how the perp works, and the path from a sector index down to the transactions behind a revenue row.

## Requirements

### Requirement: Page structure
The page SHALL be a single page with nine blocks in this order: hero, why revenue, how it works, markets, verify, how it differs, roadmap, FAQ, final call to action. The header SHALL link to the markets, how-it-works and verify blocks, to the public repository and to the trading page. The page SHALL link to the one-pager. The page SHALL NOT contain a waitlist, a form, a wallet connection or an order entry; those belong to the trading page.

#### Scenario: Judge scrolls the page
- **WHEN** a visitor scrolls from top to bottom
- **THEN** the blocks appear in the order hero, why revenue, how it works, markets, verify, how it differs, roadmap, FAQ, final call to action

#### Scenario: Visitor jumps from the header
- **WHEN** a visitor activates "Markets", "How it works" or "Verify" in the header
- **THEN** the page moves to that block

#### Scenario: Long form
- **WHEN** a visitor wants the full list of limitations
- **THEN** the page offers a link to the one-pager, and its FAQ answers single questions without listing limitations

### Requirement: Hero shows the latest print
The hero SHALL show the tagline, one sentence that says what a visitor can trade and that every number traces down to transactions, the `APPS` index of the latest print in percentage points with two decimals, and the data day of that print. It SHALL offer two actions: a primary action that opens the trading page and a secondary action that goes to the verify block. It SHALL offer a link from the index to the verify block in place of the printed Merkle root.

#### Scenario: Print for 2026-11-30
- **WHEN** the latest print has data day 2026-11-30 and an `APPS` value of 313508
- **THEN** the hero shows `APPS 31.35` and the day 2026-11-30, and does not print the root

#### Scenario: Root leads to the drill-down
- **WHEN** a visitor activates the "verified" link next to the index in the hero
- **THEN** the page moves to the verify block

#### Scenario: Primary action
- **WHEN** a visitor activates the primary action of the hero
- **THEN** the trading page opens

### Requirement: Values come from the published files
Every index value, root, revenue figure, count and statistic that the page shows for a print SHALL be read from the files published for that print and from the registry. When those files cannot be loaded, the page SHALL say so in the affected block and SHALL NOT show a stored or example value in its place.

#### Scenario: Print file unavailable
- **WHEN** the file of the latest print cannot be loaded
- **THEN** the hero and the board state that the print could not be loaded and show no index values

#### Scenario: New print
- **WHEN** the page is pointed at a later data day
- **THEN** the hero, the board and the drill-down show the values of that print without any other edit

### Requirement: Sector board
The board SHALL list every sector of the latest print with its index in percentage points, its largest protocol by window revenue with that protocol's share of the sector, and its leverage tier. A sector without a maximum leverage SHALL be shown as "prediction markets only". The board SHALL state the total window revenue of all registered protocols and the number of protocols and sectors.

#### Scenario: Sector dominated by one protocol
- **WHEN** pump.fun earned 94% of the `LAUNCH` window revenue
- **THEN** the `LAUNCH` line names pump.fun with 94%

#### Scenario: Sector that fails the listing rule
- **WHEN** the statistic of `PERPS` has no maximum leverage
- **THEN** the `PERPS` line shows "prediction markets only"

#### Scenario: Board total
- **WHEN** the window revenues of the 59 registered protocols sum to $32.6M
- **THEN** the board states $32.6M over 14 days for 59 protocols in eleven sectors

### Requirement: One-year chart separates own and external values
The board SHALL include a chart of the sector indexes over the 365 data days of the print's history. Values computed from the system's own rows and values from the external series SHALL be visually distinct, and the external part SHALL be labelled as an external series and provisional. For the data day of the print the chart SHALL show both the own value and the external value.

#### Scenario: One own print
- **WHEN** the history holds 364 days from the external series and one day from own rows
- **THEN** the chart draws the 364 days in the provisional style with its label and marks the last day as an own value

#### Scenario: Own and external disagree
- **WHEN** the own `APPS` value for the print day is 31.35 and the external value is 29.11
- **THEN** the chart shows both values for that day

### Requirement: Provisional statistics are marked
Every statistic that the published print marks as provisional SHALL be marked provisional wherever the page shows it or a value derived from it, including the leverage tier and any one-year range.

#### Scenario: Leverage from a provisional statistic
- **WHEN** the weekly move statistic of `APPS` is marked provisional and gives a maximum leverage of 2
- **THEN** the board shows "up to 2x" for `APPS` with a provisional mark

#### Scenario: Sector without a statistic
- **WHEN** the print holds no statistic for `PREDICT`
- **THEN** the board shows no weekly move for `PREDICT` and shows it as "prediction markets only"

### Requirement: Perp explanation with a static example
The page SHALL state that the index is the measured fact and the perp price is the expectation, and SHALL describe trading against the virtual pool, funding toward the index once per print, and liquidation on the index. It SHALL show one worked long on `APPS` with its profit and one loss case for a 2x long. The example SHALL be labelled as an example and SHALL carry the dates of the data it uses.

#### Scenario: Worked example
- **WHEN** a visitor reads the how-it-works block
- **THEN** it shows a long of 1 `APPS` contract from 31.35 to 34.00 with a result of $2,650 before fees and funding, and the fall from 40.43 to 27.12 that costs a 2x long about two thirds of its margin

#### Scenario: No live market yet
- **WHEN** a visitor reads the how-it-works block
- **THEN** the block contains no control that opens, closes or simulates a position, and trading happens on the trading page

### Requirement: Drill-down from a sector to a revenue row
The drill-down SHALL let a visitor choose a sector, then one of its protocols, then one of the 14 days of the window, and SHALL then show that revenue row: revenue in USD, transaction count, whether the transaction list is complete, the number of assets without a price, the rule hash, and a link to the public Dune query of the rule. Protocols whose transaction lists are complete SHALL be offered first. A missing row SHALL be shown as missing, not as zero.

#### Scenario: Row with a complete list
- **WHEN** a visitor chooses a protocol and a day whose row has 640 transactions and a complete list
- **THEN** the page shows the revenue, 640 transactions, "complete", the assets without a price, the rule hash and the query link

#### Scenario: Row with a sampled list
- **WHEN** the chosen row has 13,856 transactions and an incomplete list
- **THEN** the page shows that the list is a sample and how many of the 13,856 transactions it holds

#### Scenario: Missing row
- **WHEN** the chosen row is marked missing
- **THEN** the page shows "missing" and no revenue figure

### Requirement: Rule hash check
For the chosen row the drill-down SHALL state whether the row's rule hash equals the hash of a rule recorded in the registry for that protocol.

#### Scenario: Hash matches
- **WHEN** the row's rule hash equals the hash of the protocol's rule in the registry
- **THEN** the page states that the row was produced by the registered rule

#### Scenario: Hash does not match
- **WHEN** the row's rule hash equals no rule recorded for the protocol
- **THEN** the page states the mismatch and still shows the row

### Requirement: Transaction list of a row
For a row that is not missing the drill-down SHALL show the published transaction list: for each entry the signature as a link to a public Solana explorer, the asset and the native amount.

#### Scenario: Visitor opens a transaction
- **WHEN** a visitor activates a signature in the list
- **THEN** a public explorer opens that transaction

### Requirement: No private endpoints
The page SHALL read only files published in the public repository and SHALL link only to public services. It SHALL NOT call an RPC node, SHALL NOT call the Dune API and SHALL NOT contain any key or credential.

#### Scenario: Page source inspected
- **WHEN** the page and its scripts are read in full
- **THEN** they contain no API key, no RPC endpoint and no request to a non-public service

### Requirement: Landscape
The how-it-differs block SHALL state in two items how the project differs from attention markets and from revenue-backed credit, with a link for each named project. It SHALL NOT report the similarity search over hackathon submissions.

#### Scenario: Judge asks how it differs from attention markets
- **WHEN** a visitor reads the how-it-differs block
- **THEN** it says that attention markets settle on an index without an external fact and that this index is computed from payments

#### Scenario: Judge asks how it differs from revenue credit
- **WHEN** a visitor reads the how-it-differs block
- **THEN** it says that revenue credit advances cash against one app's revenue and that this market lets anyone go long or short a whole sector

### Requirement: Example leads with the profit and shows the minimum lot
In the worked example the profit case SHALL come first, the loss case SHALL take one line, and the same trade SHALL be shown at the minimum lot.

#### Scenario: Minimum lot of 0.01
- **WHEN** the worked example runs from 31.35 to 34.00 at $1,000 per percentage point and 2x leverage
- **THEN** it shows $156.75 of margin and a result of $26.50 for a lot of 0.01

#### Scenario: Order of the cases
- **WHEN** a visitor reads the example
- **THEN** the $2,650 profit case comes before the loss case, and the loss case is one line

### Requirement: Claims match the published state
The page SHALL describe the perp market as live on devnet and SHALL name devnet in the primary action of the hero and of the final call to action. The page SHALL be published only when the devnet program and the trading page exist. It SHALL NOT state a trading volume, a user count or a mainnet deployment that does not exist.

#### Scenario: Invitation to trade
- **WHEN** a visitor reads the primary action of the hero or of the final call to action
- **THEN** its label names the market and devnet

#### Scenario: Trading page missing
- **WHEN** the trading page does not exist
- **THEN** the page is not published

### Requirement: Why revenue block
The why-revenue block SHALL state that a token prices unlocks, emissions and market beta rather than what a sector earns, SHALL give a dated figure with its source for what Solana protocols earned against what the network earned, and SHALL state the tracked revenue with the number of protocols and sectors read from the published files.

#### Scenario: Three figures
- **WHEN** a visitor reads the why-revenue block for the print of 2026-11-30
- **THEN** it shows $80.8M for the four weeks to 2026-11-30 as 4.6x the network's own revenue with DefiLlama as source, and $32.6M over 14 days for 59 protocols in eleven sectors

### Requirement: Roadmap
The roadmap block SHALL list three steps in order: the `APPS` perp on devnet as live, a second market `LAUNCH` as next, and prediction markets on the same print as later. It SHALL NOT present the second market or prediction markets as live before they are.

#### Scenario: Before the second market exists
- **WHEN** only the `APPS` market is deployed
- **THEN** the roadmap shows `APPS` as live and `LAUNCH` and prediction markets as upcoming

### Requirement: FAQ answers the first objections
The FAQ block SHALL answer, in at most two sentences each, whether the index is real-time, what happens when one protocol is most of a sector, who takes the other side of a trade, whether a price spike can liquidate a position, and where the data comes from.

#### Scenario: Data lag
- **WHEN** a visitor opens the question about real-time data
- **THEN** the answer says the index is published once a day on data with a 2-day lag

#### Scenario: Sector that is one protocol
- **WHEN** a visitor opens the question about one protocol dominating a sector
- **THEN** the answer says such an index follows that protocol and that the demo market `APPS` has no dominant protocol

#### Scenario: Liquidation
- **WHEN** a visitor opens the question about price spikes
- **THEN** the answer says liquidations run on the index, so a spike in the pool price cannot liquidate a position

### Requirement: Headings carry the pitch
Every block after the hero SHALL have a heading that states a claim about the product, with a short label above it that names the block.

#### Scenario: Visitor reads only the headings
- **WHEN** a visitor reads the headings from top to bottom without the body text
- **THEN** the headings say what is traded, why revenue, that the index is the fact and the price is the bet, that every number can be checked, and how the product differs from attention markets

### Requirement: Reader-facing text uses plain terms
Text shown to a visitor, including loading and error messages, SHALL say "daily index" where the system says "print" and "revenue record" where the system says "row". The word "print" SHALL appear at most once, in the FAQ, where it is defined.

#### Scenario: Index file unavailable
- **WHEN** the file of the latest print cannot be loaded
- **THEN** the message in the hero says the daily index could not be loaded and does not use the word "print"

#### Scenario: Verify block
- **WHEN** a visitor reads the introduction of the verify block
- **THEN** it says the visitor gets one protocol's revenue record for one day, with the query that produced it and the transactions behind it

### Requirement: Provisional mark is explained once
The page SHALL explain the provisional mark in one legend next to the markets board, in terms of own data and the external series. Outside that legend the word SHALL appear only as the mark on a value or on a chart series.

#### Scenario: Prose without the hedge
- **WHEN** a visitor reads the hero, the why-revenue block, the roadmap and the FAQ
- **THEN** none of them uses the word "provisional" except the FAQ answer about where the data comes from

### Requirement: One-pager link opens a rendered document
Every link from the page to the one-pager SHALL open a rendered document, not a raw Markdown file and not a missing page.

#### Scenario: Visitor opens the one-pager
- **WHEN** a visitor activates a one-pager link on the page
- **THEN** the one-pager opens with its headings and tables rendered
