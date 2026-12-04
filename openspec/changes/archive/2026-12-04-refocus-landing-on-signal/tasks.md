# Tasks

## 1. Example data

- [x] 1.1 Read the two hackathon pages and record each name, start day and URL; verify both days are written into the `events` list of `indexer/examples.py`
- [x] 1.2 Write `indexer/examples.py`: 14-day window revenue in dollars for `LAUNCH` (2026-03-01 to 2026-08-31) and for `PREDICT` and `PERPS` (2026-09-01 to 2026-11-30), reusing `external()` and the window helper of `indexer/index.py`; verify with an assert-based self-check that a window value equals the sum of its 14 daily values on a fixed sample
- [x] 1.3 Add daily BTC and SOL prices for the launch window from DefiLlama's coins endpoint (CoinGecko's public endpoint if it does not serve the range); verify every day of the window has both prices
- [x] 1.4 Run the script and commit `data/examples.json`; verify it parses, holds the keys of `design.md`, and has no day without a value inside either window
- [x] 1.5 Check the examples against the data: `LAUNCH` revenue change and SOL price change over the launch window, `PREDICT` and `PERPS` change over the trend window; report the four numbers to the owner and move a window before freezing if an example has no point
- [x] 1.6 Describe the file and the script in `README.md` next to the other data files; verify the documented command runs as written

## 2. Remove blocks

- [x] 2.1 Delete the `why`, `how`, `differs`, `roadmap` and `faq` sections with their script and styles from `index.html`; verify the page loads with no console error and no unused selector for those blocks remains
- [x] 2.2 Delete `FIRST_OWN_DAY`, the provisional styles, the legend and the leverage tier from the board and the board chart; verify the words "provisional", "prov." and "print" do not appear in the rendered text
- [x] 2.3 Confirm `One-Pager.md` covers limitations, landscape and next steps, and add a short roadmap section if it is missing; verify the one-pager link on the page opens a rendered document

## 3. Hero, calculation, board

- [x] 3.1 Rewrite the hero: signal-against-noise tagline, one sentence with "major Solana protocols", "Built on Solana" mark, `APPS` index and data day, two actions; verify `APPS 31.35` and 2026-11-30 show for the current index and the primary action opens the trading page
- [x] 3.2 Add the "how the index is calculated" block with three steps and the worked `APPS` line read from the index file; verify the worked line gives 31.35 for the index of 2026-11-30
- [x] 3.3 Extract one line-drawing helper from `chart()` and draw the board chart as one series per sector; verify a sector with a missing day shows a gap
- [x] 3.4 Update the header links to Markets, Examples and Verify, and rewrite the block headings so they carry the pitch; verify each header link moves to its block

## 4. Index examples

- [x] 4.1 Add the launch example: revenue panel above a BTC and SOL panel rebased to 100, shared time axis, window dates; verify the first and last plotted values equal those in `data/examples.json`
- [x] 4.2 Compute the launch text from the file and render "bear-market signal" only when revenue and SOL both fell; verify by loading the page with a copy of the file where SOL rises that the wording disappears
- [x] 4.3 Add the predict and perps example: one panel per sector, hackathon marks with links, text without a causal claim; verify a mark is omitted when its day is moved outside the window in a copy of the file
- [x] 4.4 Show a plain message and no chart when `data/examples.json` cannot be loaded; verify by renaming the file locally

## 5. Verify block and call to action

- [x] 5.1 Add one short-hash helper and use it for signatures and asset addresses, with the full value in `title`; verify no string of more than 12 hash characters is visible in the verify block and a signature link opens the full transaction in the explorer
- [x] 5.2 Reduce the revenue record to revenue and transaction count, delete the rule hash, query link, list status, assets without a price, the root paragraph and the transaction source line, and list protocols by window revenue; verify the `APPS` list starts with Axiom and the day choice offers 2026-11-17 to 2026-11-30 only
- [x] 5.3 Reduce the final call to action to one sentence on fact and bet plus the devnet trade action; verify the page holds no worked trade, margin figure or liquidation case
- [x] 5.4 Delete the hero's "verified" link and the vendor note of the examples block; verify the rendered text names neither the query engine nor the data vendor

## 6. Integration check

- [x] 6.1 Serve the repository locally and walk the page top to bottom on a desktop and a phone width; verify the six blocks appear in the specified order and nothing overflows
- [x] 6.2 Search the page source for "all Solana", API keys, RPC endpoints and requests to hosts other than the repository; verify none is found
- [x] 6.3 Run `openspec validate refocus-landing-on-signal --strict`; verify it passes

## Workflow follow-up

- Rewrite the `## Purpose` of `openspec/specs/landing-page/spec.md` for two audiences and the signal idea when the change is archived; a delta cannot carry it.
- Archive the change after the page is reviewed.
