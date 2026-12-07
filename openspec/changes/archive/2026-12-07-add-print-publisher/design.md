# Design

## Context

- `publish_print` has one caller: `bootstrap()` in `frontend/src/trade/chain/bootstrap.ts`, which the devnet seed (`seed.test.ts`) and the local scenario (`localnet.test.ts`) run once per cluster. `postQuotes()` in the same file is the only code that posts maker quotes, reachable through `REM_SEED=quotes`.
- Every `perp-market` instruction calls `market.sync(oracle, now)` first, and `sync` rolls funding when the oracle's latest day differs from the market's `last_funding_day`. `settle_funding` is that call alone and fails with `FundingAlreadySettled` when nothing was rolled. A market rolls one period per sync whatever number of prints it missed, so a market that nobody touches between two prints loses a funding period.
- The chain client imports `config.ts`, which reads `import.meta.env`. It runs under Vite and Vitest but not under plain Node. The repository has no script runner for TypeScript other than Vitest; the seed is a test file gated by `REM_SEED` for that reason.
- The Merkle tree exists in one place, `indexer/merkle.py`. `indexer/index.py <day>` rebuilds the index file but also fetches the DefiLlama series for the provisional history, so it cannot serve as an offline check.
- Keys: `onchain/.keys/` (git-ignored) holds `publisher.json`, `mint.json`, `maker-a.json`, `maker-b.json`; `REM_KEYS` overrides the directory. The seed creates a key file that is missing.
- A print account is 181 bytes: about 0.0022 SOL of rent per day from the publisher, who was seeded with 0.05 SOL.

## Goals / Non-Goals

**Goals:**
- One command per operator action, each safe to run twice.
- A wrong or early print is stopped off-chain with a message a person can act on; the program's own checks stay the final authority.
- The first executed test of on-chain funding.

**Non-Goals:**
- Scheduling, retries across runs, alerts, hosting: the `add-daily-pipeline` change.
- Liquidations, repricing quotes between prints, or any process that stays running.
- Topping up maker collateral or minting test USDC: that needs the admin key.
- Changes to the programs or to the page.

## Decisions

### 1. Logic in `operate.ts`, run through Vitest like the seed

`frontend/src/trade/chain/operate.ts` exports `publishPrint(rpc, publisher, file, { dryRun })` and `keep(rpc, makers, { dryRun })`, both returning a report (`sent`, `skipped`, `failed`). A thin runner `operate.test.ts`, gated by `REM_OPS=publish|keep`, reads `REM_DAY`, `REM_RPC`, `REM_KEYS` and `REM_DRY_RUN`, prints the report and fails the test when the report has failures, which gives the non-zero exit status. `frontend/package.json` gets `ops:publish` and `ops:keep` scripts that set `REM_OPS`.

Alternative considered: a Node script with `tsx`. It needs a new dependency and `config.ts` made safe outside Vite. The gated test is the pattern the repository already uses, and the logic stays a plain module that the local scenario calls directly.

### 2. `publishPrint` reads the oracle configuration first

One `getAccountInfo` of `oracle_config` gives `latest_day`, `latest_indexes` and `guarded_mask`. From it:
- file day equal to `latest_day`: report `skipped`, no transaction;
- file day earlier: failure naming `latest_day`;
- otherwise compute, for every guarded sector, whether `|new - previous| * 10000 > previous * 3000` (the program's own inequality, so the two cannot disagree at the boundary) and fail with the list of sectors when any does. The first print is exempt, as in the program.

The limit is read from a constant next to the check, with the program's `GUARD_MOVE_BPS` named in a comment. The index values and the root are built by the existing `indexesOf` and `hex` helpers, which `bootstrap` already uses.

### 3. The keeper settles first, then quotes

For each market in `MARKET_CONFIGS`: send `settle_funding` signed by the first maker as fee payer, treating `FundingAlreadySettled` as done; then call the per-market part of `postQuotes` for both makers. `postQuotes` is split so that one market can be posted and its failure caught; its behavior for the seed does not change.

`post_quote` would roll funding by itself. The explicit settlement keeps "funding is settled" independent of whether a maker's quote is accepted, and it is one cheap transaction per market.

The keeper takes no index file: it quotes around the indexes of the latest print as `oracle_config` holds them, so a quote cannot be built from a day other than the one on-chain. Quotes use the same shape as the seed: maker A 0.5% either side of the index at the middle ladder size, maker B 1.0% at the largest.

### 4. The index file check is a mode of `indexer/index.py`

`python3 indexer/index.py --check <day>` calls `index_from_rows` and `root` on the records and compares `index`, `window_revenue` and `root` with the file. It does not call `external()`, so it is offline. The Merkle tree keeps a single implementation. The publication command does not run the check itself: the operator sequence is `--check`, then `ops:publish`, then `ops:keep`, and the pipeline change wires that order.

Alternative considered: recompute the root in TypeScript inside `publishPrint`. That is a second Merkle implementation to keep equal to the first.

### 5. Keys are loaded, never created

`operate.test.ts` loads `publisher.json` for `publish` and `maker-a.json`, `maker-b.json` for `keep` from `REM_KEYS` or `onchain/.keys/`, and throws with the file name when one is missing. It does not share the seed's `key()` helper, which generates a missing key: a generated publisher key would be rejected by the oracle only after the command looked ready to run.

### 6. Local scenario: a second print built from the first

`localnet.test.ts` continues after the existing steps. A second index file is derived in the test from the real one: the next day, with 10,000 units moved from `LAUNCH` to `APPS` (3.2% of `APPS`, inside the 30% guard and above the 2% funding cap). The trader opens a long of 0.1 in `APPS` before the print. The test then asserts:
- `publishPrint` with a third file that moves `APPS` by 40% fails, names `APPS`, and leaves the latest day unchanged;
- `publishPrint` in dry-run mode sends nothing;
- `publishPrint` publishes the second file; a second call reports `skipped`;
- before `keep`, the `APPS` market has no live quote;
- `keep` settles the seven markets and restores a bid and an ask in each; a second call reports all settled;
- after the trader's next instruction, the long's collateral rose by the capped funding (the average mark was the old index, below the new one, so shorts pay) and the makers' collateral fell by the same total.

## Risks / Trade-offs

- **A command that is a test file** reads oddly and reports through Vitest output → the package scripts hide the invocation, and the runner prints one line per transaction.
- **A maker's collateral stops covering its quote** when an index rises far above the seed day's value (collateral was sized at twice the initial margin plus 1,000) → the keeper reports the market and exits non-zero; topping up is a manual admin action, described in the README.
- **The publisher runs out of devnet SOL** after about 20 prints → `publishPrint` reports the balance and the cost of one print in its output, and fails before sending when the balance does not cover it.
- **A market misses a print** if the keeper does not run between two prints, and one funding period is lost → accepted for devnet; the pipeline change runs the keeper in the same job as the publication.
- **The guard check is duplicated off-chain** → it uses the program's inequality and the scenario asserts the refusal against a real validator; the program still rejects what the client lets through.
