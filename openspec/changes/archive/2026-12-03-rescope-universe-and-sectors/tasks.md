# Tasks

## 1. Registry seed

- [x] 1.1 Write the registry seed file with the 66 protocols: DefiLlama id, name, sector, effective-from day and the adapter path and commit that show how revenue is computed; verify that it has 66 entries, every id is unique and every sector is one of the twelve
- [x] 1.2 Add a check that fails when an entry has no sector, a sector outside the set, or no revenue rule, and verify it rejects a test entry with sector `OTHER` and a test entry without a rule
- [x] 1.3 Record the 34 excluded snapshot protocols and the reason for each in `research/universe-top100.md`, and verify that included plus excluded equals 100
- [x] 1.4 Remove HumidiFi from the registry and `RWA` from the sector set in `registry/check.py`, record both with the reason in `research/universe-top100.md`, and verify that the check reports 59 entries, 0 errors and rejects a test entry with sector `RWA`
- [x] 1.5 Add the price list to the registry (mint, rate in SOL per token, effective-from day, deposit transaction, reason) with the staking tokens whose rows were zero on 2026-11-28, and a check that rejects a mint without an effective-from day; verify that each rate equals SOL received by the pool's reserve over tokens minted in the cited deposit

## 2. Dune access and the first five rules

- [x] 2.1 Obtain a Dune plan that executes queries through the API and verify that one query runs and returns rows from a script
- [x] 2.2 Fix the rule template: a query parameterized by day that returns native amounts per asset, the end-of-day price from the Dune price tables, the transaction count and the per-transaction rows; verify it on pump.fun for one day
- [x] 2.3 Write the rules for pump.fun, PumpSwap, Jupiter Perpetual Exchange, ORE Protocol and Axiom, and compare each with the DefiLlama figure for the same seven days, recording any difference with its cause or as unexplained
- [x] 2.4 Measure the Dune credits used per rule per day on these five and record the projected daily cost for 66 rules and the cost of a 365-day history
- [x] 2.5 Extend `rules/common.sql` so that a listed mint without a Dune price takes the day's SOL price times the listed rate and the result states which price was applied; verify that Binance Staked SOL for 2026-11-24 is within 5% of the $10,861 obtained with DefiLlama prices

## 3. Remaining rules

- [x] 3.1 Write the remaining `direct` rules of the 59 registered protocols in order of revenue, each adapted from the adapter's Dune SQL, and compare each as in 2.3
- [x] 3.2 Write the `rewrite` rules of the 59 registered protocols in order of revenue, each over raw, decoded or Spellbook tables, and compare each as in 2.3
- [x] 3.3 For fomo Wallet, the three Sanctum listings, Jupiter Lend and Fluid Lending, replace protocol-maintained tables with chain tables, or record the protocol as excluded with the reason; verify no accepted rule reads a table outside raw, decoded and Spellbook
- [x] 3.4 Add a check that hashes each published query text and compares it with the rule's hash, and verify it fails when one character of a query is changed
- [x] 3.5 Publish the changed text of all 59 rules to their Dune queries, write the new hashes into the registry, and verify that `python3 indexer/rows.py --check-texts` reports 0 mismatches

## 4. Rows and the Merkle tree

- [x] 4.1 Produce the daily row file from the rules, with the sector in each row and a missing mark when a query fails, and verify that a forced query failure gives a missing row and no value
- [x] 4.2 Publish the transaction list of each row with its SHA-256 hash, complete up to 1,000 transactions and the 100 smallest signatures above that, in both `rules/common.sql` and `indexer/rows.py`; verify that a complete list re-adds to the row's native amounts and that a row with 1,001 transactions publishes a sample
- [x] 4.3 Build the Merkle root over the window's rows as specified and verify it with a test of two rows, a test of three rows and a test in which changing a row's sector changes the root
- [x] 4.4 State the signed value in the row with no floor, and verify that the Collector Crypt row for 2026-11-28 states about -$31,943
- [x] 4.5 Make the download of a completed result survive a cut connection without a second paid export, and verify that 2026-11-28 builds with no missing row for Maestro, MetaMask Wallet and Phygitals
- [x] 4.6 Rebuild the rows of 2026-11-28 under the new rules, verify every list hash and every complete list, and record the credits the day cost against the 55 to 80 estimated

## 5. Index on the new universe

- [x] 5.1 Compute the sector indexes from the row files, with each protocol's 14-day sum floored at zero, and verify that the published values of the eleven sectors sum to exactly 1,000,000 for the latest data day and that a protocol with a negative window adds nothing
- [x] 5.2 Build the 14 days of rows that end on the latest data day from Dune, and compute 365 data days of provisional index history from the DefiLlama series for the 59 registered protocols; compare the latest own values with the table in `design.md` decision 3 and with the provisional series, recording the differences
- [x] 5.3 Compute the weekly move statistic per sector, marked provisional while any day comes from the external series, with no statistic for a sector that was zero or has under 365 days of history; verify `PREDICT` has none and every other statistic is marked provisional

## 6. Listing and guard

- [x] 6.1 Produce the listing table (sector, statistic, provisional mark, highest leverage that passes) from the statistic and compare it with `design.md` decision 3, recording any sector whose result changed on the 59-protocol universe
- [x] 6.2 Decide the devnet demo market from the listing table and record the choice in the one-pager

## 7. One-pager

- [x] 7.1 Replace the sector table, index figures, ranges and the composite example in `One-Pager.md` with the figures from group 5, and verify no mention of `STAKING`, `LENDING`, `OTHER` or `RWA` remains
- [x] 7.2 Restate the source as public Dune queries for every protocol, the index as a share of the revenue of tracked sectors, and the verifiable-universe rule in the risks section; verify no statement that the index runs on DefiLlama data remains

## Workflow follow-up

- The 32-position print, the guarded-sector flag, the guard change, the market creation check and the withdrawal block during a stale print are built with the oracle and perp programs, which do not exist yet; the delta specs carry those requirements until then.
- Archive the change after review.
