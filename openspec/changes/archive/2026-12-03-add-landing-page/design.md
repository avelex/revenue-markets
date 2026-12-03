# Design

## Context

See `proposal.md` for motivation. Facts about the current state that shape the approach:

- The repository already publishes everything the page shows. `data/2026-11-30/index.json` holds the index, the root, `window_revenue` per protocol, `statistic` (weekly move, provisional flag, maximum leverage), `external_index` for the print day and `history` for 365 data days. `data/<day>/rows.jsonl` holds 59 rows per day; `data/<day>/tx/<id>.jsonl` holds the transaction lists. `registry/protocols.json` holds names, sectors, query ids and rule hashes.
- There is exactly one print of own data (2026-11-30). In `history`, 364 days come from the external series and the last day is the own value. For that day own and external differ by several points (`APPS` 31.35 against 29.11, `LAUNCH` 35.40 against 38.58).
- The repository has no front-end code, no package manager and no build step. The indexer is stdlib Python.
- No script reads transactions from an RPC node. `indexer/verify.py` is a development check against DefiLlama and needs a Dune key; it is not something a judge can run.

## Goals / Non-Goals

**Goals:**

- A judge sees real numbers within the first screen and can reach a transaction in four clicks.
- Nothing on the page can drift from the published print.
- The page costs one file to maintain.

**Non-Goals:**

- A component framework, a design system, a build pipeline.
- Mobile-first polish beyond a layout that does not break on a narrow screen.
- Recomputing the index or the Merkle root in the browser.

## Decisions

**One static `index.html` in the repository root, no build step, no dependencies.** Markup, styles and script live in that file. It fetches the published files by relative path (`data/<day>/index.json`, `registry/protocols.json`, and so on), so any static host that serves the repository as is can serve the page. Alternative considered: a build script that emits a `site/data.json`. Rejected: it creates a second copy of the numbers that can go stale, and the raw files are small enough (`index.json` 87 KB, a day's `rows.jsonl` 162 KB).

**The data day is one constant at the top of the script.** Pointing the page at a new print is a one-line edit. Alternative considered: a `data/latest.json` pointer written by the indexer. Rejected for now: it changes the indexer and the publication layout for a page that has one print to show. Add the pointer when prints become daily.

**Lazy loading in the drill-down.** On load the page fetches the print and the registry only. A day's `rows.jsonl` is fetched when a day is chosen, and a `tx/<id>.jsonl` when a row is opened. The largest transaction list is under 1,000 lines.

**Complete-list protocols first, derived from the rows.** The order comes from `tx_list_complete` of the print day's rows, not from a hand-written list, so it stays right when the data changes. This needs the print day's `rows.jsonl` when the drill-down is first opened.

**The chart is hand-drawn inline SVG.** Eleven series over 365 points need no chart library. The external part is drawn dashed and labelled "external series, provisional"; the own value of the print day is a solid marker, with the external value of the same day drawn as a hollow marker. Because there is only one own point, the page does not draw an own line; it will when more prints exist. A sector selector highlights one series; `APPS` is highlighted by default because the worked example uses it.

**Largest protocol and board total are computed in the page** from `window_revenue` and the registry's sector assignment. These are sums and one division; the published index values themselves are never recomputed.

**The worked example is static dated text.** Its numbers (31.35 to 34.00, the fall from 40.43 to 27.12) are copied from the one-pager and carry their dates. Alternative considered: a replay tool on the history chart. Rejected for now: it is a second implementation of the margin and liquidation rules outside the program. It becomes worth building only if the devnet program misses the deadline.

**External links.** A rule links to `https://dune.com/queries/<query_id>`; a transaction links to a public Solana explorer by signature.

**Recompute block shows no command.** The script that re-adds fees from an RPC node does not exist. The block ends at the Dune query and the transaction list. When that script exists, a command line is added to the block.

## Risks / Trade-offs

- [The own value jumps away from the external line on the last day] → Show both markers and label them; hiding the gap would undercut the "own rows versus provisional" claim.
- [Static example goes stale after the next print] → The example is labelled as an example with its dates; the live numbers are in the hero and the board.
- [Without the limitations block a judge may think weaknesses are hidden] → The drill-down shows sampled lists and unpriced asset counts as data, provisional values are marked, and the one-pager link is in the footer.
- [Fetching by relative path fails when the page is opened from the file system] → Document one command to serve the repository locally.
- [A static host that does not serve `data/` breaks the page] → The page states a load failure instead of showing stored values (see the spec).
- [`[NAME]` placeholder on a public page] → The name is one string in the file; replace it when chosen.

## Open Questions

- The project name.
- The host (GitHub Pages from the repository root needs the repository to be public; any static host works).
