# Proposal

## Why

The daily index reaches the chain only through the one-time devnet seed: `publish_print` is called from `bootstrap`, inside a test file, and nothing else can publish a later day. After a print, every maker quote stops being live and no market has its funding settled until somebody sends a transaction. A daily run of the project is therefore impossible to automate today, and the on-chain funding path has never been executed, on devnet or in a test.

## What Changes

- **Print publication command.** A command publishes the daily index of one data day from `data/<day>/index.json` with the publisher key. It does nothing when that day is already on-chain, refuses a day that is not later than the latest print, and refuses before sending when a guarded sector moved more than the oracle allows, naming the sectors. A dry run reports what would be sent without sending it.
- **Index file check.** `indexer/index.py --check <day>` recomputes the index values, the window revenue and the Merkle root from the revenue records and compares them with the file, without any network request. It is the step that runs before a print is published.
- **Keeper command.** After a print, a command settles funding in every market and posts the two-sided quotes of the project's makers again. A market that fails does not stop the others; the command reports each failure and exits non-zero.
- **Keys.** The commands read the publisher and maker keys from a directory outside version control. Neither command takes or needs the admin key, so the override of the daily move guard stays a manual act.
- **Local-validator scenario.** The scenario gains a second print: a position is held across it, funding is settled and the makers' quotes are restored. This is the first executed test of funding in the programs.

Out of scope, each a later change: the scheduled workflow, the Dune retry policy, hosting of the page, and reading the data day from a pointer file instead of `DAY`. No program changes: both programs stay as deployed.

## Capabilities

### New Capabilities

- `daily-operations`: what the operator's commands do on each data day: check the index file, publish the print, settle funding and restore maker quotes, and with which keys.

### Modified Capabilities

None. The requirements of `oracle-print` and `perp-market` already describe what the programs accept; this change adds the off-chain caller.

## Impact

- New: `frontend/src/trade/chain/operate.ts` (publication and keeper logic) and its runner; a `--check` mode in `indexer/index.py`; scripts in `frontend/package.json`.
- Changed: `frontend/src/trade/chain/localnet.test.ts` (second print, funding, quotes), `README.md` and `CLAUDE.md` (the commands).
- Reuses `bootstrap.ts` (`send`, `postQuotes`, key loading) and the generated program clients. No new dependency.
- Devnet: the first real run publishes the second print and spends a little devnet SOL of the publisher and the makers. It is done by the owner after review, not as part of the implementation.
