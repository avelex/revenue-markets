# Proposal

## Why

The landing page reads as a research note: it opens on a data table before saying what the product is for, hedges in its first lines, uses its own vocabulary ("print", "row") without defining it, and has no single next step. A judge or a trader should understand the product, the reason to care and the action to take from the hero and the headings alone.

The page is rewritten for the day the perp program and the trading panel run on devnet, and it is published on that day.

## What Changes

- **BREAKING** The page has nine blocks instead of six, in a new order: hero, why revenue, how it works, markets, verify, how it differs, roadmap, FAQ, final call to action.
- **BREAKING** The hero has two actions instead of three: a primary "Trade" action that leads to the trading page, and a secondary action that leads to the verify block. The Merkle root is no longer printed in the hero; a short "verified" link leads to the verify block.
- **BREAKING** The status block is removed. A roadmap block replaces it and no longer separates "runs today" from "hackathon week".
- **BREAKING** The landscape block compares the project with attention markets and with revenue-backed credit only. The similarity search over hackathon submissions leaves the page and stays in the one-pager.
- The page speaks in the present tense about a market that is live on devnet. It names devnet, and it states no volume, user count or mainnet claim that is not true.
- A new "why revenue" block carries the argument for trading revenue, with three figures.
- A new FAQ block answers five questions, including the 2-day data lag and sectors dominated by one protocol.
- The header becomes navigation: anchors to markets, how it works and verify, a repository link and a "Trade" button.
- Block headings state claims instead of naming the block.
- Reader-facing text says "daily index" and "revenue record" instead of "print" and "row".
- The provisional mark stays on the values that need it and is explained once; it leaves the prose.
- The worked example shows the profit first, the loss in one line, and the same trade at the minimum lot.
- Links to the one-pager open a rendered document.

Out of scope: the trading panel itself and the devnet program (a separate change; this page only links to `trade.html`), the project name (still `[NAME]`), a waitlist or contact form, and edits to `One-Pager.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `landing-page`: new block structure and header navigation; hero actions and contents; launch-state claims; why-revenue, roadmap and FAQ blocks; landscape reduced to two comparisons; status removed; plain reader terms; single provisional legend; example at the minimum lot; rendered one-pager link.

## Impact

- `index.html`: markup of every block, the block order, the header, a few CSS rules for the new blocks, and the parts of the script that render the hero and that produce reader-facing messages. The data loading, the board, the chart and the drill-down logic stay.
- `openspec/specs/landing-page/spec.md`: four modified requirements, one removed, nine added.
- `trade.html` does not exist yet. The page must not be published before it does.
- No dependencies, no data files, no build step.
