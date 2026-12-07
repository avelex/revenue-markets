# Tasks

## 1. Index file check

- [x] 1.1 Add `--check <day>` to `indexer/index.py`: recompute `index`, `window_revenue` and `root` from the records without calling `external()`, compare with `data/<day>/index.json`, print what differs and exit non-zero on a mismatch or a missing file; verify `python3 indexer/index.py --check 2026-11-30` exits 0 and leaves `git status` clean
- [x] 1.2 Cover the check in `demo()` with a temporary data directory: equal file passes, one changed record byte fails on the root, missing file fails; verify `python3 indexer/index.py --test` passes

## 2. Print publication

- [x] 2.1 Create `frontend/src/trade/chain/operate.ts` with `publishPrint`: read `oracle_config`, return `skipped` for the latest day, fail for an earlier day, fail with the list of guarded sectors over the limit, fail when the publisher's balance does not cover one print, otherwise send `publish_print` and return signature and print address; `dryRun` returns what would be sent; verify with unit tests in `operate.test.ts` for the guard inequality at 30% exactly, above it, from zero, for an unguarded sector, and for the first print
- [x] 2.2 Add the gated runner to `operate.test.ts` (`REM_OPS=publish`, `REM_DAY`, `REM_RPC`, `REM_KEYS`, `REM_DRY_RUN`) that loads `publisher.json` without creating it and prints the report; add `ops:publish` to `frontend/package.json`; verify `pnpm --dir frontend test` still makes no network request and that the runner with an empty key directory fails naming `publisher.json`

## 3. Keeper

- [x] 3.1 Split `postQuotes` in `bootstrap.ts` so that one market can be posted on its own, keeping the seed's behavior; verify `pnpm --dir frontend typecheck` and the existing tests pass
- [x] 3.2 Add `keep` to `operate.ts`: per market, `settle_funding` with `FundingAlreadySettled` counted as done, then both makers' quotes, each failure caught and recorded; `dryRun` lists the markets and quotes without sending; verify with a unit test that a failure injected in one market leaves the others attempted and the report failed
- [x] 3.3 Add `REM_OPS=keep` to the runner, loading `maker-a.json` and `maker-b.json` without creating them, and `ops:keep` to `frontend/package.json`; verify the runner with a missing maker key fails naming the file

## 4. Local-validator scenario

- [x] 4.1 Extend `localnet.test.ts` as design decision 6 describes: guard refusal, dry run, publication, repeated publication, no live quote before the keeper, settlement and quotes after it, repeated keeper, and funding received by the long equal to what the makers paid; verify on a fresh `anchor localnet --skip-build` that `REM_LOCALNET=1 pnpm --dir frontend exec vitest run src/trade/chain/localnet.test.ts` passes
- [x] 4.2 Check the spec scenarios of `daily-operations` one by one against the scenario and the unit tests; verify each scenario is asserted somewhere and note any that is not in the change before archiving

## 5. Documentation

- [x] 5.1 Document the three commands and their order in `README.md` (Run it, and replace the sentence that funding has no automated test) and in `CLAUDE.md` (Commands); verify the offline commands run as written
- [x] 5.2 Run `openspec validate add-print-publisher`, `pnpm --dir frontend test`, `pnpm --dir frontend typecheck`, `python3 indexer/index.py --test`; verify all pass

## Workflow follow-up

- First devnet run, by the owner after review: `--check`, `ops:publish` in dry-run mode, `ops:publish`, `ops:keep` for the next complete data day; it publishes the second devnet print and spends devnet SOL of the publisher and the makers.
- Add the resulting `settle_funding` and second `publish_print` transactions to the README's on-chain proof.
- Archive the change after review.
