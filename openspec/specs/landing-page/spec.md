# landing-page Specification

## Purpose

The public page of the project and the first part of its demo, for hackathon judges and crypto traders. It shows that the revenue of major Solana protocols is a market signal that social noise is not: how the sector index is calculated, which sector is winning, and the path from a sector index down to the transactions behind a revenue record.

## Requirements

### Requirement: Page structure
The page SHALL have six blocks in order: hero, products, how the index is calculated, markets, verify, final call to action. The header and footer SHALL link to the products, markets, and verify blocks and to the trading page; the header SHALL also link to the public repository, and the page SHALL link to the one-pager. The footer summary SHALL describe the three revenue market instruments. The page SHALL NOT contain a waitlist, a form, a wallet connection, or an order entry.

#### Scenario: Judge scrolls the page
- **WHEN** a visitor scrolls from top to bottom
- **THEN** the blocks appear in the order hero, products, how the index is calculated, markets, verify, final call to action

#### Scenario: Visitor jumps from the header
- **WHEN** a visitor activates "Products", "Markets", or "Verify" in the header
- **THEN** the page moves to that block

#### Scenario: Long form
- **WHEN** a visitor wants the limitations, the landscape or the roadmap
- **THEN** the page offers a link to the one-pager and does not list them itself

#### Scenario: No examples link
- **WHEN** the header, the mobile menu and the footer are searched for a link named "Examples"
- **THEN** none is found

### Requirement: Hero shows the latest print
The hero SHALL show a tagline that names Solana revenue and says it is unlocked for trading, one sentence describing the three revenue instruments (daily sector indexes, perpetual markets, and an on-chain revenue oracle), the `APPS` index of the latest print in percentage points with two decimals, and the data day of that print. Its tape header SHALL label the tape as Solana revenue markets. It SHALL NOT claim zero trading fees and SHALL offer one action opening the trading page.

#### Scenario: Print for 2026-11-30
- **WHEN** the latest print has data day 2026-11-30 and an `APPS` value of 313508
- **THEN** the hero shows `APPS 31.35` and the day 2026-11-30, and does not print the root

#### Scenario: Tagline of the hero
- **WHEN** a visitor reads the headline of the hero
- **THEN** it reads "Solana revenue, unlocked for trading"

#### Scenario: Sentence of the hero
- **WHEN** a visitor reads the sentence under the tagline
- **THEN** it reads "Protocol cash flows become daily sector indexes, perpetual markets, and an on-chain revenue oracle." and makes no zero-fee claim

#### Scenario: Tape origin label
- **WHEN** a visitor reads the header above the sector tape
- **THEN** it shows the Solana logo alongside "revenue markets"

#### Scenario: Root leads to the drill-down
- **WHEN** a visitor looks at the hero
- **THEN** the hero shows no link or hash next to the index, and the verify block is reached from the header

#### Scenario: Primary action
- **WHEN** a visitor activates the action of the hero
- **THEN** the trading page opens

### Requirement: Products block presents the three instruments
The products block SHALL appear right after the hero and present three instruments in order: Revenue Index, Perpetual Markets, and Revenue Oracle. Each SHALL state its role, describe what it enables, and link to its target (`#markets`, `/trade`, `#verify`). Revenue Index counts SHALL come from published files and be omitted on load or failure without fallback numbers. The block SHALL NOT show status badges, leverage tiers, margin figures, or raw hashes or Merkle roots.

#### Scenario: Three instruments in order
- **WHEN** a visitor reads the products block from start to end
- **THEN** the block presents Revenue Index, Perpetual Markets, and Revenue Oracle in that order, each with a role label and plain description

#### Scenario: Revenue Index counts come from published files
- **WHEN** the latest print covers 59 registered protocols in eleven sectors with $32.6M of 14-day window revenue
- **THEN** the Revenue Index card displays 11 sectors, 59 protocols, and $32.6M over 14 days read from the published files

#### Scenario: Published files unavailable
- **WHEN** the daily index or registry file cannot be loaded
- **THEN** the Revenue Index card renders without hardcoded counts or revenue figures and the three instrument cards remain readable and navigable

#### Scenario: Links connect to proof and trading
- **WHEN** a visitor inspects the actions inside the products block
- **THEN** Revenue Index links to the markets block, Perpetual Markets links to the trading page, and Revenue Oracle links to the verify block

#### Scenario: No status badges or forbidden details
- **WHEN** a visitor inspects the products block
- **THEN** no card displays a status badge (such as "Live", "Devnet", or "Coming soon"), a leverage tier, a margin figure, a raw hash, or a Merkle root

### Requirement: Values come from the published files
The page SHALL show the daily index of the data day that the published pointer file names, and SHALL NOT hold a data day of its own. Every value it shows for a print SHALL be read from the files published for that print and from the registry. When a file or the pointer cannot be loaded, or the index file states another data day than the pointer, the affected block SHALL say so and SHALL NOT show a stored or example value or a date.

#### Scenario: Print file unavailable
- **WHEN** the file of the latest print cannot be loaded
- **THEN** the hero and the board state that the print could not be loaded and show no index values

#### Scenario: New print
- **WHEN** the pointer file names a later data day and the page is loaded again
- **THEN** the hero, the board and the drill-down show the values of that print without any change to the page

#### Scenario: Pointer unavailable
- **WHEN** the pointer file cannot be loaded
- **THEN** the hero and the board state that the daily index could not be loaded, and show no index value and no data day

#### Scenario: Index file of another day
- **WHEN** the pointer names 2026-12-01 and the index file stored for that day states 2026-11-30
- **THEN** the hero and the board state that the daily index could not be loaded and show no index values

#### Scenario: While the pointer loads
- **WHEN** the page is rendered before the pointer file has arrived
- **THEN** the hero shows a placeholder in place of the data day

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
The page SHALL describe the perp market as live on devnet and SHALL name devnet in its text. The page SHALL be published only when the devnet program and the trading page exist. It SHALL NOT state a trading volume, a user count or a mainnet deployment that does not exist. It SHALL describe its coverage as major Solana protocols and SHALL NOT say that it counts all Solana protocols.

#### Scenario: Invitation to trade
- **WHEN** a visitor reads the action of the hero or of the final call to action
- **THEN** its label invites the visitor to trade and names no market or network that does not exist

#### Scenario: Devnet is named
- **WHEN** a visitor reads the markets block and the footer
- **THEN** each says that the market runs on devnet

#### Scenario: Trading page missing
- **WHEN** the trading page does not exist
- **THEN** the page is not published

#### Scenario: Coverage wording
- **WHEN** the page text is searched for a statement of what revenue is counted
- **THEN** every such statement says "major Solana protocols" or gives the registered count, and none says "all"

### Requirement: Headings carry the pitch
Every block after the hero SHALL have a heading that states a claim about the product. A heading SHALL NOT claim more than its block shows.

#### Scenario: Visitor reads only the headings
- **WHEN** a visitor reads the headings from top to bottom without the body text
- **THEN** the headings say that one revenue layer powers three instruments, that the index is a sector's share of revenue, which sector is winning, that the numbers can be checked, and what a visitor can trade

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

### Requirement: Hero names Solana
The hero SHALL say on the first screen of the page that the markets are on Solana.

#### Scenario: First screen
- **WHEN** a visitor opens the page without scrolling
- **THEN** the hero shows the word "Solana" in a line that says what the product is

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

### Requirement: Verify block offers only published days
Wherever the page says that values trace down to transactions, it SHALL limit the statement to the daily index or name the days covered. The verify block SHALL offer only days for which revenue records are published.

#### Scenario: Verify block for the index of 2026-11-30
- **WHEN** revenue records are published for 2026-11-17 to 2026-11-30
- **THEN** the day choice of the verify block offers 2026-11-17 to 2026-11-30 and no other day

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

### Requirement: One name for the index unit
Text shown to a visitor SHALL write the unit of an index value as "pp" wherever it gives a unit.

#### Scenario: Unit in the markets heading
- **WHEN** the markets heading gives the index of the leading sector
- **THEN** the value is followed by "pp"

#### Scenario: Unit across the page
- **WHEN** the page text is searched for "points" next to an index value
- **THEN** none is found

### Requirement: Motion can be paused
Motion that starts by itself and lasts longer than five seconds SHALL have a visible control next to it that pauses and resumes it. The control SHALL be reachable by keyboard and SHALL say which of the two it will do. When the visitor's system asks for reduced motion, that motion SHALL NOT run and the control SHALL NOT be shown. In the calculation diagram only the pulses SHALL move, and only while the diagram is in view.

#### Scenario: Visitor pauses the diagram
- **WHEN** a visitor activates the pause control of the calculation diagram
- **THEN** the pulses of the diagram stop where they are and the control offers to play them

#### Scenario: Visitor resumes the diagram
- **WHEN** a visitor activates the control of a paused diagram
- **THEN** the motion continues and the control offers to pause it

#### Scenario: Keyboard
- **WHEN** a visitor moves through the page with the Tab key
- **THEN** the control receives focus and the Enter and Space keys activate it

#### Scenario: Reduced motion
- **WHEN** the visitor's system asks for reduced motion
- **THEN** the diagram does not move and no pause control is shown

#### Scenario: Transaction dots are still
- **WHEN** the diagram plays
- **THEN** the dots of the transactions stage do not move, and only the pulses along the flows do

#### Scenario: Diagram out of view
- **WHEN** the visitor scrolls the diagram out of view and back
- **THEN** the pulses stop while it is out of view and continue when it returns, unless the visitor paused them

### Requirement: Instrument cards show the instrument
Each instrument card SHALL show a still visual drawn from the published files of the latest daily index, never a generic pictogram. The visuals SHALL NOT move, and while the files load or when they fail the visual's space SHALL stay empty at its size.

#### Scenario: Revenue Index visual
- **WHEN** the latest daily index is loaded
- **THEN** the Revenue Index card shows one bar of every sector's share, with `APPS` set apart and labelled with its value in percentage points

#### Scenario: Perpetual Markets visual
- **WHEN** the latest daily index is loaded
- **THEN** the Perpetual Markets card shows a ticket of the `APPS` market with its daily index over the 14-day window and a Long / Short pair, and no leverage or margin figure

#### Scenario: Revenue Oracle visual
- **WHEN** the latest daily index and the registry are loaded
- **THEN** the Revenue Oracle card shows the three protocols with the most window revenue feeding the index, and the index feeding perps, prediction markets and vaults

#### Scenario: Files unavailable
- **WHEN** the daily index or registry file cannot be loaded
- **THEN** the cards show no visual and no stored value, and their text and links keep their place
