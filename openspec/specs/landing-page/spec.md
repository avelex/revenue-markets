# landing-page Specification

## Purpose

The public page of the project and the first part of its demo: it shows a hackathon judge the latest print, the sector indexes with their history, how the perp works, and the path from a sector index down to the transactions behind a revenue row.

## Requirements

### Requirement: Page structure
The page SHALL be a single page with six blocks in this order: hero, sector board, how the perp works, recompute drill-down, landscape, status. The page SHALL link to the one-pager and to the public repository. The page SHALL NOT contain a waitlist, a form, a wallet connection or an order entry.

#### Scenario: Judge scrolls the page
- **WHEN** a visitor scrolls from top to bottom
- **THEN** the blocks appear in the order hero, sector board, how the perp works, recompute drill-down, landscape, status

#### Scenario: Long form
- **WHEN** a visitor wants the full list of limitations
- **THEN** the page offers a link to the one-pager and has no limitations block of its own

### Requirement: Hero shows the latest print
The hero SHALL show the tagline, the `APPS` index of the latest print in percentage points with two decimals, the data day of that print and its Merkle root. It SHALL offer three actions: go to the sector board, go to the recompute drill-down, open the public repository.

#### Scenario: Print for 2026-11-30
- **WHEN** the latest print has data day 2026-11-30, an `APPS` value of 313508 and a root starting with `ec3ade5c`
- **THEN** the hero shows `APPS 31.35`, the day 2026-11-30 and the root

#### Scenario: Root leads to the drill-down
- **WHEN** a visitor activates the root in the hero
- **THEN** the page moves to the recompute drill-down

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
- **WHEN** a visitor reads the perp block
- **THEN** it shows a long of 1 `APPS` contract from 31.35 to 34.00 with a result of $2,650 before fees and funding, and the fall from 40.43 to 27.12 that costs a 2x long about two thirds of its margin

#### Scenario: No live market yet
- **WHEN** the devnet program does not exist
- **THEN** the block contains no control that opens, closes or simulates a position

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
The landscape block SHALL state in at most three items how the project differs from attention markets, from revenue-backed credit, and what the similarity search over hackathon submissions found, with the date of that search and a link for each named project.

#### Scenario: Judge asks how it differs from attention markets
- **WHEN** a visitor reads the landscape block
- **THEN** it says that attention markets settle on an index without an external fact and that this index is computed from payments

### Requirement: Status
The status block SHALL separate what runs today from what is built during the hackathon week, and SHALL list prediction markets only as a next step. It SHALL NOT present the devnet program, a second market or prediction markets as working before they are.

#### Scenario: Before the devnet program exists
- **WHEN** the perp and print program is not deployed
- **THEN** the status block lists the queries, rows, indexes and root under "runs today" and the program under "hackathon week"
