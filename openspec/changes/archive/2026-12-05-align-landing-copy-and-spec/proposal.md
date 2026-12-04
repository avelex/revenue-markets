# Proposal

## Why

An interface review of the landing page found text that states things the product does not have, and the `landing-page` spec no longer describes the page: the page was redesigned after the spec was written. Both have to be settled before the page is shown to judges, because a reader now meets a claim in the hero that the next block contradicts.

## What Changes

A block is removed:

- **BREAKING**: the index examples block (the launch example and the predict and perps example) leaves the page. The page goes from six blocks to five, and the "Examples" link leaves the header, the mobile menu and the footer. The block's heading claimed that revenue moved ahead of the market in two cases, and its second example charts no market at all; the owner decided to drop the block instead of rewording it.
- Its data and generator go with it: `data/examples.json`, `indexer/examples.py` and the "Example data" section of `README.md` have no other reader.

Page text that is wrong or unclear:

- The trading placeholder says the markets are not open, while the landing page says the market is open on devnet. The placeholder now says that the trading page is not open yet.
- The index unit is written "pp" in the hero and "points" elsewhere. It becomes "pp" everywhere.

Page behavior:

- The calculation diagram animates without end and cannot be stopped. It gets a control that pauses and resumes it.
- The lines of the other sectors in the markets chart are 1.52:1 against their background and cannot be seen. They are raised to 3:1.

Spec brought in line with the redesigned page (the page does not change for these):

- The hero offers one action, not two. The secondary action to the verify block is dropped from the spec.
- The hero sentence stays "Access 10+ sector revenue markets with zero trading fees and on-chain settlement." The spec no longer requires it to say what the index counts; it requires it to say what a visitor can trade.
- The actions say "Start Trading". The rule that the primary action names the market and devnet is dropped; the page still has to say that the market runs on devnet.
- Blocks have a heading and no short label above it.
- The hero says "Solana sector perps", not "Built on Solana".

Out of scope:

- The one-pager and licence links. They point at the repository on GitHub and work once the repository is public, which has to happen before the page is published.
- Making the hero sentence true. It names more than ten markets and zero trading fees, while one market is planned for devnet and `perp-market` defines a taker fee on every fill. The owner keeps the sentence; the product has to match it, or `perp-market` has to change, before the page is published.
- The remaining lower-severity review findings (about 24). They do not change what the page says.
- The trading interface.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `landing-page`: the page has five blocks and no index examples block, so the four requirements about examples are removed; the hero offers one action and its sentence says what can be traded; the primary action no longer has to name the market and devnet; blocks need no label above the heading; the hero names Solana without fixed wording; new requirements for the index unit and for motion that can be paused.
- `web-app`: the trading placeholder says that the trading page is not open yet, not that trading or the market is not open.

## Impact

- Changed: `frontend/src/landing/` (`Landing.tsx`, `Calc.tsx`, `Markets.tsx`), `frontend/src/components/` (`Header.tsx`, `Footer.tsx`, `LineChart.tsx`), `frontend/src/lib/data.ts`, `frontend/src/trade/Trade.tsx`, `frontend/src/styles.css`, `README.md`.
- Deleted: `frontend/src/landing/Examples.tsx`, `data/examples.json`, `indexer/examples.py`.
- `openspec/specs/landing-page/spec.md` (requirements and the Purpose sentence, which names the two cases) and `openspec/specs/web-app/spec.md`.
- No new dependency. The daily run (`indexer/` other than `examples.py`), `registry/` and the per-day files under `data/` do not change.
