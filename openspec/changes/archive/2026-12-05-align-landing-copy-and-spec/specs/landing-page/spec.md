# Spec Delta

## MODIFIED Requirements

### Requirement: Page structure
The page SHALL be a single page with five blocks in this order: hero, how the index is calculated, markets, verify, final call to action. The header SHALL link to the markets and verify blocks, to the public repository and to the trading page. The page SHALL link to the one-pager. The page SHALL NOT contain a waitlist, a form, a wallet connection or an order entry; those belong to the trading page.

#### Scenario: Judge scrolls the page
- **WHEN** a visitor scrolls from top to bottom
- **THEN** the blocks appear in the order hero, how the index is calculated, markets, verify, final call to action

#### Scenario: Visitor jumps from the header
- **WHEN** a visitor activates "Markets" or "Verify" in the header
- **THEN** the page moves to that block

#### Scenario: Long form
- **WHEN** a visitor wants the limitations, the landscape or the roadmap
- **THEN** the page offers a link to the one-pager and does not list them itself

#### Scenario: No examples link
- **WHEN** the header, the mobile menu and the footer are searched for a link named "Examples"
- **THEN** none is found

### Requirement: Hero shows the latest print
The hero SHALL show a tagline that sets revenue against social noise, one sentence that says what a visitor can trade, the `APPS` index of the latest print in percentage points with two decimals, and the data day of that print. It SHALL offer one action, which opens the trading page.

#### Scenario: Print for 2026-11-30
- **WHEN** the latest print has data day 2026-11-30 and an `APPS` value of 313508
- **THEN** the hero shows `APPS 31.35` and the day 2026-11-30, and does not print the root

#### Scenario: Sentence of the hero
- **WHEN** a visitor reads the sentence under the tagline
- **THEN** it says that sector revenue markets can be traded

#### Scenario: Root leads to the drill-down
- **WHEN** a visitor looks at the hero
- **THEN** the hero shows no link or hash next to the index, and the verify block is reached from the header

#### Scenario: Primary action
- **WHEN** a visitor activates the action of the hero
- **THEN** the trading page opens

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
- **THEN** the headings say that the index is a sector's share of revenue, which sector is winning, that the numbers can be checked, and what a visitor can trade

## ADDED Requirements

### Requirement: Verify block offers only published days
Wherever the page says that values trace down to transactions, it SHALL limit the statement to the daily index or name the days covered. The verify block SHALL offer only days for which revenue records are published.

#### Scenario: Verify block for the index of 2026-11-30
- **WHEN** revenue records are published for 2026-11-17 to 2026-11-30
- **THEN** the day choice of the verify block offers 2026-11-17 to 2026-11-30 and no other day

### Requirement: Hero names Solana
The hero SHALL say on the first screen of the page that the markets are on Solana.

#### Scenario: First screen
- **WHEN** a visitor opens the page without scrolling
- **THEN** the hero shows the word "Solana" in a line that says what the product is

### Requirement: One name for the index unit
Text shown to a visitor SHALL write the unit of an index value as "pp" wherever it gives a unit.

#### Scenario: Unit in the markets heading
- **WHEN** the markets heading gives the index of the leading sector
- **THEN** the value is followed by "pp"

#### Scenario: Unit across the page
- **WHEN** the page text is searched for "points" next to an index value
- **THEN** none is found

### Requirement: Motion can be paused
Motion that starts by itself and lasts longer than five seconds SHALL have a visible control next to it that pauses and resumes it. The control SHALL be reachable by keyboard and SHALL say which of the two it will do. When the visitor's system asks for reduced motion, that motion SHALL NOT run and the control SHALL NOT be shown.

#### Scenario: Visitor pauses the diagram
- **WHEN** a visitor activates the pause control of the calculation diagram
- **THEN** the dots and pulses of the diagram stop where they are and the control offers to play them

#### Scenario: Visitor resumes the diagram
- **WHEN** a visitor activates the control of a paused diagram
- **THEN** the motion continues and the control offers to pause it

#### Scenario: Keyboard
- **WHEN** a visitor moves through the page with the Tab key
- **THEN** the control receives focus and the Enter and Space keys activate it

#### Scenario: Reduced motion
- **WHEN** the visitor's system asks for reduced motion
- **THEN** the diagram does not move and no pause control is shown

## REMOVED Requirements

### Requirement: Hero carries a Built on Solana mark
**Reason**: The redesigned hero says "Solana sector perps" next to the Solana logo. The exact words "Built on Solana" were a property of the earlier design.
**Migration**: Replaced by "Hero names Solana", which keeps the intent (Solana is named on the first screen) without fixing the wording.

### Requirement: Index examples block
**Reason**: The block is removed from the page. Its heading claimed more than its charts showed, and the owner chose to drop the block.
**Migration**: None. The markets block still shows each sector index over the history of the print.

### Requirement: Launch example
**Reason**: Part of the removed index examples block.
**Migration**: None.

### Requirement: Predict and perps example
**Reason**: Part of the removed index examples block.
**Migration**: None.

### Requirement: Example data is a published frozen file
**Reason**: The file had one reader, the removed block. The file and its generator are deleted.
**Migration**: None. The frozen values stay in the repository history.

### Requirement: Traceability claim names its days
**Reason**: One of its two scenarios was about the removed examples block.
**Migration**: Replaced by "Verify block offers only published days", which keeps the rule and the scenario about the verify block.
