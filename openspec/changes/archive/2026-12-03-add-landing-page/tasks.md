# Tasks

## 1. Page shell and hero

- [x] 1.1 Create `index.html` in the repository root with the six blocks in the specified order, footer links to `One-Pager.md` and the repository, and the data day as one constant; verify by serving the repository with `python3 -m http.server` and seeing the six block headings in order
- [x] 1.2 Load `data/<day>/index.json` and `registry/protocols.json` and render the hero (tagline, `APPS` index, data day, root, three actions); verify the hero shows `APPS 31.35`, 2026-11-30 and a root starting with `ec3ade5c`, and that the root and the two in-page actions scroll to their blocks
- [x] 1.3 Show a load failure in the hero and the board when the print cannot be loaded; verify by setting the constant to a day without a print and seeing the failure text and no index values
- [x] 1.4 Add a "Run the page locally" line to `README.md`; verify the documented command serves the page as written

## 2. Sector board and chart

- [x] 2.1 Render the board: eleven sectors with index, largest protocol and its share, leverage tier with provisional mark, "prediction markets only" where there is no maximum leverage, and the total line; verify every value against the sector tables in `One-Pager.md` for 2026-11-30 (for example `LAUNCH` 35.40 with pump.fun 94%, `APPS` Axiom 26%, total $32.6M, 59 protocols)
- [x] 2.2 Draw the 365-day chart as inline SVG with the external part dashed and labelled, a solid marker for the own value and a hollow marker for the external value of the print day, and a sector selector defaulting to `APPS`; verify the `APPS` series bottoms near 25.81 in June 2026 and that the print day shows 31.35 and 29.11

## 3. Static blocks

- [x] 3.1 Write the perp block: the fact-versus-expectation line, the three steps, the worked `APPS` example with its loss case and dates, and the parameter table collapsed under "details"; verify the numbers match `One-Pager.md` and that the block has no input controls
- [x] 3.2 Write the landscape block (three items with links and the search date) and the status block ("runs today", "hackathon week", "next"); verify every link opens and that nothing unbuilt is listed under "runs today"

## 4. Recompute drill-down

- [x] 4.1 Build the sector, protocol and day selectors, with complete-list protocols first, loading `rows.jsonl` of the chosen day on demand; verify Jupiter Perpetual Exchange and DEX Screener appear before protocols with sampled lists
- [x] 4.2 Render the chosen row: revenue, transaction count, complete or sampled with the number of listed entries, assets without a price, rule hash with the registry match result, and the Dune query link; verify one complete row and one sampled row against the same line of `rows.jsonl`, and that a missing row shows "missing" with no revenue figure
- [x] 4.3 Render the transaction list of the row from `tx/<id>.jsonl` with explorer links; verify the number of listed entries equals the line count of the file and that a signature opens in the explorer

## 5. Integration check

- [x] 5.1 Search `index.html` for keys and endpoints and watch the network panel during a full walk through the page; verify the only requests are to files of the repository and that the file contains no key, no RPC endpoint and no Dune API call
- [x] 5.2 Walk the judge path end to end at desktop width and at 390 px width: hero, board, chart, example, drill-down to a transaction; verify it completes without a console error and without horizontal scroll
