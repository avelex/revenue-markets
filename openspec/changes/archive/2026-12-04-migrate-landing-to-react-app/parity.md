# Parity record

The 22 requirements of `openspec/specs/landing-page/spec.md`, checked against the ported page at `/` (dev server) and the current page (root `index.html`, served with `python3 -m http.server`).

Evidence for "same as the current page": per-block DOM dumps, accessibility snapshots and rendered text of both pages match, apart from the trading links (`trade.html` became `/trade`) and the data paths (`data/…` became `/data/…`). This holds at rest and after the same interactions (sector choice, pointer and keyboard on charts, the verify selects, a missing record, blocked `index.json`, `examples.json`, `rows.jsonl` and transaction list requests).

| # | Requirement | New page | Note |
|---|---|---|---|
| 1 | Page structure | met | Six blocks in order, header links, one-pager link, no form or wallet. |
| 2 | Hero shows the latest print | not met, as today | One action only; no secondary action to the verify block. The lead sentence does not say what the index counts. |
| 3 | Values come from the published files | met | Blocked `index.json` gives the same message in hero, calculation block and board. |
| 4 | Sector board | met | |
| 5 | Drill-down from a sector to a revenue row | met | |
| 6 | Transaction list of a row | met | |
| 7 | No private endpoints | met | |
| 8 | Claims match the published state | not met, as today | The actions say "Start Trading" without naming devnet; the trading page is a placeholder. |
| 9 | Headings carry the pitch | not met, as today | Headings state claims, but no block has a short label above its heading. |
| 10 | Reader-facing text uses plain terms | met | No "print", "provisional" or vendor name in the rendered text. |
| 11 | One-pager link opens a rendered document | not met, as today | The link points at a private repository. |
| 12 | Hero carries a Built on Solana mark | not met, as today | The hero says "Solana sector perps", not "Built on Solana". |
| 13 | Index calculation block | met | |
| 14 | Transaction total in the calculation diagram | met | The diagram renders while the rows are held back; the count follows. |
| 15 | One-year chart | met | |
| 16 | Index examples block | not met, as today | Each example has a verdict line plus two sentences: three, not at most two. |
| 17 | Launch example | met | |
| 18 | Predict and perps example | met | |
| 19 | Example data is a published frozen file | met | |
| 20 | Traceability claim names its days | met | The day choice offers 2026-11-17 to 2026-11-30. |
| 21 | Perp explanation is one line | met | |
| 22 | Hashes are shown in short form | met | |

No requirement is met by the current page and not by the new one.

## Notes for later changes

- Task 3.7 asks to verify that no `rows.jsonl` request is made before the verify block nears the viewport. Neither page meets that: the calculation diagram loads the 14 `rows.jsonl` files at start to count transactions. Both pages make the same requests before any scrolling, and the transaction lists, which only the verify block uses, load only when it nears the viewport.
- An HTTP error message names the requested path, which now starts with `/` (`/data/2026-11-30/index.json: HTTP 404`). A blocked request gives the same text on both pages.
