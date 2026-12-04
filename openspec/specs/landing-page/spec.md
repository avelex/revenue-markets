# landing-page Specification

## Purpose

The public page of the project and the first part of its demo, for hackathon judges and crypto traders. It shows that the revenue of major Solana protocols is a market signal that social noise is not: how the sector index is calculated, which sector is winning, two cases where revenue moved with the market, and the path from a sector index down to the transactions behind a revenue record.

## Requirements

### Requirement: Page structure
The page SHALL be a single page with six blocks in this order: hero, how the index is calculated, markets, index examples, verify, final call to action. The header SHALL link to the markets, examples and verify blocks, to the public repository and to the trading page. The page SHALL link to the one-pager. The page SHALL NOT contain a waitlist, a form, a wallet connection or an order entry; those belong to the trading page.

#### Scenario: Judge scrolls the page
- **WHEN** a visitor scrolls from top to bottom
- **THEN** the blocks appear in the order hero, how the index is calculated, markets, index examples, verify, final call to action

#### Scenario: Visitor jumps from the header
- **WHEN** a visitor activates "Markets", "Examples" or "Verify" in the header
- **THEN** the page moves to that block

#### Scenario: Long form
- **WHEN** a visitor wants the limitations, the landscape or the roadmap
- **THEN** the page offers a link to the one-pager and does not list them itself

### Requirement: Hero shows the latest print
The hero SHALL show a tagline that sets revenue against social noise, one sentence that says what the index counts and what a visitor can trade, the `APPS` index of the latest print in percentage points with two decimals, and the data day of that print. It SHALL offer two actions: a primary action that opens the trading page and a secondary action that goes to the verify block.

#### Scenario: Print for 2026-11-30
- **WHEN** the latest print has data day 2026-11-30 and an `APPS` value of 313508
- **THEN** the hero shows `APPS 31.35` and the day 2026-11-30, and does not print the root

#### Scenario: Sentence of the hero
- **WHEN** a visitor reads the sentence under the tagline
- **THEN** it says the index counts the revenue of major Solana protocols and that a sector's share of it can be traded

#### Scenario: Root leads to the drill-down
- **WHEN** a visitor activates the secondary action of the hero
- **THEN** the page moves to the verify block, and the hero shows no link or hash next to the index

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
The board SHALL list every sector of the latest print with its index in percentage points and its largest protocol by window revenue with that protocol's share of the sector. The board SHALL state the total window revenue of all registered protocols and the number of protocols and sectors. The board SHALL NOT show a leverage tier.

#### Scenario: Sector dominated by one protocol
- **WHEN** pump.fun earned 94% of the `LAUNCH` window revenue
- **THEN** the `LAUNCH` line names pump.fun with 94%

#### Scenario: Board total
- **WHEN** the window revenues of the 59 registered protocols sum to $32.6M
- **THEN** the board states $32.6M over 14 days for 59 protocols in eleven sectors

#### Scenario: Sector that fails the listing rule
- **WHEN** the statistic of `PERPS` has no maximum leverage
- **THEN** the `PERPS` line shows its index and largest protocol like every other sector, with no listing label

#### Scenario: No leverage on the board
- **WHEN** a visitor reads the `APPS` line
- **THEN** it shows the index and the largest protocol and no leverage figure

### Requirement: Drill-down from a sector to a revenue row
The drill-down SHALL let a visitor choose a sector, then one of its protocols, then one of the 14 days of the window, and SHALL then show that revenue row: revenue in USD and transaction count. Protocols SHALL be listed by window revenue, largest first. A missing row SHALL be shown as missing, not as zero.

#### Scenario: Row with a complete list
- **WHEN** a visitor chooses a protocol and a day whose row has 640 transactions and a complete list
- **THEN** the page shows the revenue and 640 transactions, and no rule hash, query link, list status or count of assets without a price

#### Scenario: Row with a sampled list
- **WHEN** the chosen row has 13,856 transactions and an incomplete list
- **THEN** the page shows the revenue, 13,856 transactions and the published entries, without a list status

#### Scenario: Protocol order
- **WHEN** a visitor chooses `APPS` and Axiom has the largest window revenue of the sector
- **THEN** Axiom is the first protocol offered

#### Scenario: Missing row
- **WHEN** the chosen row is marked missing
- **THEN** the page shows "missing" and no revenue figure

### Requirement: Transaction list of a row
For a row that is not missing the drill-down SHALL show the published transaction list: for each entry the signature as a link to a public Solana explorer, the asset and the native amount.

#### Scenario: Visitor opens a transaction
- **WHEN** a visitor activates a signature in the list
- **THEN** a public explorer opens that transaction

### Requirement: No private endpoints
The page SHALL read only files published in the public repository and SHALL link only to public services. It SHALL NOT call an RPC node, SHALL NOT call a data provider's API and SHALL NOT contain any key or credential.

#### Scenario: Page source inspected
- **WHEN** the page and its scripts are read in full
- **THEN** they contain no API key, no RPC endpoint and no request to a non-public service

### Requirement: Claims match the published state
The page SHALL describe the perp market as live on devnet and SHALL name devnet in the primary action of the hero and of the final call to action. The page SHALL be published only when the devnet program and the trading page exist. It SHALL NOT state a trading volume, a user count or a mainnet deployment that does not exist. It SHALL describe its coverage as major Solana protocols and SHALL NOT say that it counts all Solana protocols.

#### Scenario: Invitation to trade
- **WHEN** a visitor reads the primary action of the hero or of the final call to action
- **THEN** its label names the market and devnet

#### Scenario: Trading page missing
- **WHEN** the trading page does not exist
- **THEN** the page is not published

#### Scenario: Coverage wording
- **WHEN** the page text is searched for a statement of what revenue is counted
- **THEN** every such statement says "major Solana protocols" or gives the registered count, and none says "all"

### Requirement: Headings carry the pitch
Every block after the hero SHALL have a heading that states a claim about the product, with a short label above it that names the block.

#### Scenario: Visitor reads only the headings
- **WHEN** a visitor reads the headings from top to bottom without the body text
- **THEN** the headings say that the index is a sector's share of revenue, which sector is winning, that revenue moved before or with the market in two cases, that the numbers can be checked, and what a visitor can trade

### Requirement: Reader-facing text uses plain terms
Text shown to a visitor, including loading and error messages, SHALL say "daily index" where the system says "print" and "revenue record" where the system says "row". The words "print" and "provisional" SHALL NOT appear in text shown to a visitor. Text shown to a visitor SHALL NOT name the query engine or the data vendor behind the numbers.

#### Scenario: Index file unavailable
- **WHEN** the file of the latest print cannot be loaded
- **THEN** the message in the hero says the daily index could not be loaded and does not use the word "print"

#### Scenario: Verify block
- **WHEN** a visitor reads the introduction of the verify block
- **THEN** it says the visitor gets one protocol's revenue record for one day and the transactions behind it

#### Scenario: No vendor names
- **WHEN** the text shown to a visitor is searched for the names of the query engine and the data vendor
- **THEN** neither name is found

### Requirement: One-pager link opens a rendered document
Every link from the page to the one-pager SHALL open a rendered document, not a raw Markdown file and not a missing page.

#### Scenario: Visitor opens the one-pager
- **WHEN** a visitor activates a one-pager link on the page
- **THEN** the one-pager opens with its headings and tables rendered

### Requirement: Hero carries a Built on Solana mark
The hero SHALL show the words "Built on Solana" on the first screen of the page.

#### Scenario: First screen
- **WHEN** a visitor opens the page without scrolling
- **THEN** the words "Built on Solana" are visible in the hero

### Requirement: Index calculation block
The block SHALL explain the index with one diagram of four stages from left to right: transactions, protocols, sectors, index. The three transitions SHALL be labelled count, sum and share. The diagram SHALL highlight `APPS` among the protocols and sectors and SHALL end in the `APPS` index. It SHALL show one worked line for `APPS` with values read from the latest print.

#### Scenario: Worked line for 2026-11-30
- **WHEN** the `APPS` window revenue is 31.35% of a $32.6M total
- **THEN** the block shows the `APPS` revenue divided by $32.6M giving 31.35

#### Scenario: Three steps
- **WHEN** a visitor reads the block
- **THEN** the diagram holds exactly three labelled transitions, count, sum and share, and the block holds no formula beyond the worked line

#### Scenario: Stages for 2026-11-30
- **WHEN** the latest print holds 826 revenue records of 59 protocols in eleven sectors with $32.6M of window revenue
- **THEN** the diagram shows 59 protocol marks with 826 revenue records, eleven sectors sized by their index with $32.6M, and `APPS 31.35`

#### Scenario: Step text for a screen reader
- **WHEN** the diagram is read by a screen reader
- **THEN** its description says that a public rule counts each protocol's revenue per day from its transactions, that revenue is summed per sector over 14 days, and that the index is the sector's share of the total

### Requirement: Transaction total in the calculation diagram
The diagram SHALL state the number of transactions behind the 14 days of the window, summed from the published revenue records. The diagram SHALL be shown before that number is known. When the revenue records cannot be loaded, the transactions stage SHALL show its label without a number.

#### Scenario: Records loaded
- **WHEN** the revenue records of the 14 days hold 193,742,267 transactions
- **THEN** the transactions stage shows 193.7M transactions in 14 days

#### Scenario: Records unavailable
- **WHEN** a revenue record file of the window cannot be loaded
- **THEN** the diagram still shows protocols, sectors and the index, and the transactions stage shows no number

### Requirement: One-year chart
The markets block SHALL include a chart of the sector indexes over the data days of the print's history, drawn as one continuous series per sector without a mark that separates sources.

#### Scenario: History of 365 days
- **WHEN** the history of the print holds 365 data days
- **THEN** the chart draws each sector as one line over those 365 days in one style

#### Scenario: Day without a value
- **WHEN** a sector has no index on a data day
- **THEN** the chart shows a gap for that day and not a zero

### Requirement: Index examples block
The block SHALL show two examples in this order: the launch example, then the predict and perps example. Each example SHALL have a heading that states its claim, the first and last day of its window, a revenue chart in US dollars, and at most two sentences that say what the move means.

#### Scenario: Visitor reads the block
- **WHEN** a visitor reads the index examples block
- **THEN** the launch example comes first, and each example shows its window dates, a dollar revenue chart and at most two sentences

### Requirement: Launch example
The launch example SHALL show the 14-day revenue of `LAUNCH` in US dollars over its window above a chart of BTC and SOL prices over the same days on a shared time axis. Its text SHALL give the change of `LAUNCH` revenue and the change of the SOL price between the first and last day of the window, both computed from the example data, and SHALL call the fall a bear-market signal only when both changes are negative.

#### Scenario: Revenue and price both fell
- **WHEN** `LAUNCH` revenue fell 30% and SOL fell 20% over the window
- **THEN** the example states both changes and reads the revenue fall as a bear-market signal

#### Scenario: Price did not fall
- **WHEN** `LAUNCH` revenue fell and the SOL price rose over the window
- **THEN** the example states both changes and does not call the fall a bear-market signal

### Requirement: Predict and perps example
The predict and perps example SHALL show the 14-day revenue of `PREDICT` and of `PERPS` in US dollars over its window, and SHALL mark on the time axis the start day of each of the two Solana hackathons on these themes, with a link to each hackathon page. Its text SHALL say that revenue in both sectors rose in the same months and SHALL NOT say that the hackathons caused the rise.

#### Scenario: Hackathon marks
- **WHEN** both hackathon start days lie inside the window
- **THEN** the chart shows two marks, each labelled with the hackathon name and linked to its page

#### Scenario: Hackathon outside the window
- **WHEN** a hackathon start day lies outside the window
- **THEN** the chart shows no mark for it and the text still links to its page

### Requirement: Example data is a published frozen file
The values of both examples SHALL be read from one file published in the repository that holds the daily sector revenue, the daily BTC and SOL prices and the hackathon days. The page SHALL NOT fetch example values from another service. When the file cannot be loaded, the block SHALL say so and SHALL show no chart.

#### Scenario: Example file unavailable
- **WHEN** the example file cannot be loaded
- **THEN** the index examples block states that the examples could not be loaded and shows no chart and no figures

#### Scenario: New daily index
- **WHEN** the page is pointed at a later data day
- **THEN** the examples show the same values as before

### Requirement: Traceability claim names its days
Wherever the page says that values trace down to transactions, it SHALL limit the statement to the daily index or name the days covered. The verify block SHALL offer only days for which revenue records are published.

#### Scenario: Verify block for the index of 2026-11-30
- **WHEN** revenue records are published for 2026-11-17 to 2026-11-30
- **THEN** the day choice of the verify block offers 2026-11-17 to 2026-11-30 and no other day

#### Scenario: Example charts
- **WHEN** a visitor reads the index examples block
- **THEN** it does not say that its values trace down to transactions

### Requirement: Perp explanation is one line
The final call to action SHALL state in one sentence that the index is the measured fact and the perp price is the bet on it, and SHALL offer the action that opens the trading page. The page SHALL NOT show a worked trade, a margin figure or a liquidation case.

#### Scenario: Visitor reaches the end of the page
- **WHEN** a visitor reads the final call to action
- **THEN** it holds one sentence on fact and bet and one action that opens the trading page

### Requirement: Hashes are shown in short form
Every transaction signature and asset address that the page shows SHALL appear as its first four and last four characters joined by an ellipsis. The full value SHALL be available as the hover title, and for a signature also in the link target. The page SHALL NOT show a rule hash or a Merkle root.

#### Scenario: Signature in the transaction list
- **WHEN** the list holds the signature `3ezm2SWBEn76AF6MKii9rZGw1UigcXSEjG2yX8bxWFr19U4Yddoz3U1hWWNvPqLqEGQEgSn6yN2rpp9G1vCTko5k`
- **THEN** the page shows `3ezm…ko5k`, and the link opens the full signature in the explorer

#### Scenario: Revenue record
- **WHEN** a visitor opens a revenue record in the verify block
- **THEN** the page shows no rule hash and no Merkle root
