# Tasks

## 1. Collect and check the facts

- [x] 1.1 Derive the addresses of `oracle_config`, the print of the published data day, and each market's `market`, `venue` and `vault` from the seeds in the programs; verify each account exists on devnet with `getAccountInfo` and is owned by the expected program
- [x] 1.2 Decode the print account and compare data day, the 11 index values and the root with `data/<day>/index.json`; verify they are equal, and record the mismatch in the README if they are not
- [x] 1.3 List every devnet transaction of both programs with its instruction and signer, including the four the first read returned as null; verify the count of `CreateMarket` equals the number of markets in `MARKET_IDS`
- [x] 1.4 Read upgrade authority, oracle publisher and market admin from chain; verify each against the address the README will state
- [x] 1.5 Read the risk parameters of each market from chain; verify them against `frontend/src/trade/chain/bootstrap.ts`
- [x] 1.6 Build the sector table (protocol count from `registry/protocols.json`, index and highest leverage from `data/<DAY>/index.json`, market id from `MARKET_IDS`); verify the index column sums to 100%

## 2. Write the README

- [x] 2.1 Write overview, repository map and spec links; verify every relative link resolves to an existing path
- [x] 2.2 Add the architecture flowchart; verify it renders (GitHub preview or `mmdc`) and names only components that exist in the repository
- [x] 2.3 Write "How the daily index is calculated" with the sector table; verify each step against `indexer/index.py` and that `python3 indexer/index.py --test` passes
- [x] 2.4 Add the two sequence diagrams (daily publication, one trade); verify every instruction name in them exists in the programs
- [x] 2.5 Write market mechanics and the risk parameter table; verify each statement against `openspec/specs/perp-market/spec.md`
- [x] 2.6 Write the devnet deployment section from 1.1 and 1.4, dated; verify every address opens in the explorer on devnet
- [x] 2.7 Write the on-chain proof section from 1.2 and 1.3, dated, and state which instructions have no devnet transaction; verify every signature opens in the explorer and shows the instruction the table claims
- [x] 2.8 Write "Verify it yourself"; verify by running the commands as written against one revenue record and the window's root
- [x] 2.9 Write the run section (page, devnet quickstart, pipeline with Dune cost, on-chain build, localnet scenario); verify the offline commands run as written
- [x] 2.10 Write trust assumptions, limits and glossary; verify the vocabulary matches the `landing-page` spec ("daily index", "revenue record", "major Solana protocols")

## 3. Screenshot

- [x] 3.1 Retake `assets/readme-trade.webp` in Devnet mode at 1440px and correct its caption; verify the image shows the Devnet mode and the caption describes what is visible

## 4. Whole document

- [x] 4.1 Read the rendered README on GitHub (or a local Markdown preview with Mermaid); verify all three diagrams render, tables are not broken and no section contradicts `CLAUDE.md`
- [x] 4.2 Run `openspec validate expand-readme`; verify it passes

## Workflow follow-up

- Archive the change after review.
