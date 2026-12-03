# Proposal

## Why

A hackathon judge has about a minute per submission and today can only read `One-Pager.md` and the raw files in `data/`. The project's strongest asset, a real print that anyone can trace down to transactions, is invisible unless the judge opens JSON files. A single page that shows the live index and lets the judge walk from a sector down to a transaction makes the claim "every number recomputes from chain data" checkable in the browser.

## What Changes

- Add a single public landing page that is also the first part of the demo. The primary reader is a hackathon judge.
- The page has six blocks in this order: hero, sector board, how the perp works, recompute drill-down, landscape, status.
- Hero: tagline, the `APPS` index of the latest print, its data day and Merkle root, and three actions (see the index, recompute a row, GitHub).
- Sector board: the eleven sector indexes of the latest print, the largest protocol of each sector, the leverage tier, and a one-year chart that separates values computed from own rows from the provisional external series.
- How the perp works: "the index is the fact; the perp price is the expectation", three steps, and a static worked example on `APPS` with its loss case. It is replaced by a trade widget once the devnet program exists; that widget is not part of this change.
- Recompute drill-down: sector, protocol, day, row, public Dune query, transaction list.
- Landscape: three lines against attention markets, revenue credit and the Colosseum search.
- Status: what runs today, what is built during the hackathon week, prediction markets as "next".
- The page has no "what we don't promise" block. It links to `One-Pager.md`, which keeps the full list.

Out of scope:

- Trading from the page, wallet connection, any call to the devnet program.
- Checking transactions against an RPC node in the browser.
- The script that re-adds fees from an RPC node (demo part 3 of the one-pager). It does not exist yet; the page does not show a command for it until it does.
- A waitlist or any form.
- The project name. The page uses the same `[NAME]` placeholder as the one-pager until a name is chosen.

## Capabilities

### New Capabilities

- `landing-page`: the public page that presents the latest print, the sector board with history, the perp explanation and the drill-down from a sector index to the transactions behind a revenue row.

### Modified Capabilities

None. The page only reads what `oracle-print`, `sector-index`, `revenue-indexer` and `protocol-registry` already publish.

## Impact

- New: one static page in the repository root, served by any static host that serves the repository as is.
- Reads, does not change: `data/<day>/index.json`, `data/<day>/rows.jsonl`, `data/<day>/tx/<id>.jsonl`, `registry/protocols.json`.
- No new dependencies, no build step, no change to the indexer, the registry or the existing specs.
- `One-Pager.md` stays the long form; the page links to it.
