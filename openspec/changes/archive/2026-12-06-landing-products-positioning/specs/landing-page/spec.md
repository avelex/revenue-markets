# Delta for landing-page

## ADDED Requirements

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

## MODIFIED Requirements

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
The hero SHALL show a tagline about unlocking Solana sector revenue as a new market, one sentence describing the three revenue instruments (daily sector indexes, perpetual markets, and an on-chain revenue oracle), the `APPS` index of the latest print in percentage points with two decimals, and the data day of that print. Its tape header SHALL label the tape as Solana revenue markets. It SHALL NOT claim zero trading fees and SHALL offer one action opening the trading page.

#### Scenario: Print for 2026-11-30
- **WHEN** the latest print has data day 2026-11-30 and an `APPS` value of 313508
- **THEN** the hero shows `APPS 31.35` and the day 2026-11-30, and does not print the root

#### Scenario: Sentence of the hero
- **WHEN** a visitor reads the sentence under the tagline
- **THEN** it states that protocol cash flows become daily sector indexes, perpetual markets, and an on-chain revenue oracle, and makes no zero-fee claim

#### Scenario: Tape origin label
- **WHEN** a visitor reads the header above the sector tape
- **THEN** it shows the Solana logo alongside "revenue markets"

#### Scenario: Root leads to the drill-down
- **WHEN** a visitor looks at the hero
- **THEN** the hero shows no link or hash next to the index, and the verify block is reached from the header

#### Scenario: Primary action
- **WHEN** a visitor activates the action of the hero
- **THEN** the trading page opens

### Requirement: Headings carry the pitch
Every block after the hero SHALL have a heading that states a claim about the product. A heading SHALL NOT claim more than its block shows.

#### Scenario: Visitor reads only the headings
- **WHEN** a visitor reads the headings from top to bottom without the body text
- **THEN** the headings say that one revenue layer powers three instruments, that the index is a sector's share of revenue, which sector is winning, that the numbers can be checked, and what a visitor can trade
