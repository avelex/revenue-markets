# Proposal

## Why

`README.md` is 24 lines and only says how to start the page. A reader cannot learn from it how the daily index is calculated, where the programs are deployed, or how to check that the deployment did what the project claims. The caption of its trading screenshot also describes a simulated balance, while `/trade` now runs on devnet by default.

## What Changes

`README.md` is rewritten as the full description of the project. No code, data file or spec changes.

- **Overview and repository map**: what REM is, the directories, links to the nine specs and the one-pager.
- **Architecture**: one Mermaid flowchart of the registry, the rules on Dune, the indexer, the data files, the two programs and the web application.
- **How the daily index is calculated**: the steps of `indexer/index.py` in order: revenue per protocol from a hash-pinned rule, the 14-day window, a negative window counted as zero, the 1% tolerance for missing revenue records, sector shares in units of 0.0001 percentage point, largest-remainder rounding to exactly 1,000,000 with ties in `SECTORS` order, the Merkle root, the weekly-move statistic and the leverage it allows. A table of the 11 sectors with protocol count, current index, market id and highest leverage.
- **Flows**: two Mermaid sequence diagrams, the daily publication (rule, revenue record, index, `publish_print`, funding) and one trade (deposit, quote, order, close, withdraw).
- **Market mechanics**: maker quotes, funding toward the index, liquidation on the index, insurance fund, and the risk parameters of each market as a table.
- **Devnet deployment**: program ids, the test USDC mint, deployer and publisher, the PDA seeds and the derived addresses of `oracle_config`, the print, and each market with its venue and vault.
- **On-chain proof**: explorer links to the transactions that deployed and initialised the oracle, published the print, created the markets, and carried out maker deposits and quotes and a trader's orders and withdrawal. A table comparing the print account (data day, 11 values, root) with `data/<day>/index.json`, with the command that repeats the comparison. A statement of which instructions have no devnet transaction yet.
- **Verify it yourself**: recompute one revenue record, check its `tx_list_sha256`, rebuild the Merkle root.
- **Run it**: the page, a devnet quickstart with test USDC, the pipeline commands with their Dune cost, the on-chain build and the localnet scenario.
- **Trust assumptions and limits**: single publisher, admin pause, devnet only, history before the project's own records taken from DefiLlama and marked provisional.
- **Glossary**: daily index, revenue record, window, print.
- The trading screenshot is retaken in Devnet mode and its caption corrected.

Out of scope: a roadmap, a hosted documentation site, splitting the text into `docs/`, and new devnet transactions made only to fill the proof table.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. This is documentation of behavior the specs already fix; `.openspec.yaml` sets `skip_specs: true`.

## Impact

- `README.md` and `assets/readme-trade.webp`.
- GitHub renders Mermaid; no build step or dependency is added.
- Addresses and signatures in the text go stale when devnet is reset or the programs are redeployed, and the sector table when `DAY` moves. Each such section names the date it was read.
