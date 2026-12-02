# Proposal

## Why

A review of the DefiLlama adapters behind the 100 largest Solana revenue protocols (`research/universe-top100.md`) showed three things. First, a DefiLlama figure carries no transactions and no query, so a row taken from it cannot be checked; 30 of the 100 protocols have nothing on-chain behind the number at all. Second, the 2% reconciliation gate compares our query with the same query run by an intermediary, or with a figure built on different prices and constants. Third, the sector set has two sectors too small to carry a market, one catch-all sector that means nothing to a trader, and several visible narratives hidden inside that catch-all. The registry, the rows, the index and the markets need a universe that can be checked and a sector set that can be read.

## What Changes

- **BREAKING** DefiLlama is removed as a data source. Every revenue row comes from the published Dune query of the protocol's rule. The `defillama` source tier, the reconciliation gate and the coverage-by-tier figure are removed.
- **BREAKING** Every registered protocol has a revenue rule. A rule's query reads only raw, decoded or Spellbook tables on Dune, so tables uploaded or maintained by a protocol are not a source.
- **BREAKING** The revenue universe is limited to protocols whose revenue is computed from public chain data. The initial universe is a fixed snapshot: the 100 largest protocols by revenue over 2026-11-16 to 2026-11-29, less the 30 with no on-chain source and the 4 that fit no sector, which leaves 66 protocols with 91.7% of the top-100 revenue. Seven of them have no transaction-backed measure of revenue and are removed (Fluid Lending, Jupiter Lend, Futarchy AMM, OnRe, BlackRock BUIDL, PancakeSwap AMM V3, HumidiFi), so the universe is 59 protocols. All 59 rules are written before launch.
- **BREAKING** The sector `OTHER` is removed. A protocol without a sector is not registered, so the published indexes still sum to 1,000,000.
- **BREAKING** `STAKING` and `LENDING` are merged into `YIELD`.
- New sectors `DEPIN`, `PREDICT`, `PRIVACY` and `MEV`. The sector set becomes `LAUNCH`, `APPS`, `DEX`, `PERPS`, `CARDS`, `MINING`, `YIELD`, `DEPIN`, `PREDICT`, `PRIVACY` and `MEV`. `RWA` was planned and is left out: both of its protocols measured revenue with a model.
- A protocol is identified by its DefiLlama id, not by its name.
- Being a sector in the print and having a perpetual market are separated. Every sector is published; a market is allowed only on sectors that pass a volatility listing rule.
- **BREAKING** The daily move guard of the oracle applies only to sectors marked as guarded. A market can be created only on guarded sectors.
- The print has room for 32 sector values, so that a sector can be added later without a change of layout. The process of adding a sector is not defined here.
- The Merkle tree over the revenue rows is defined: a flat tree, with the sector inside each leaf.
- When the print is stale, a market also blocks collateral withdrawal. Reducing and closing a position stay possible.
- An asset without a price in the Dune price tables counts as zero, except for staking tokens on a price list in the registry, which are priced at the day's SOL price times a fixed rate in SOL per token.
- **BREAKING** A row states the signed value its query yields. The floor at zero moves from the day to a protocol's sum over the 14-day window.
- A transaction list is complete up to 1,000 transactions instead of 50,000; above that the row publishes the 100 smallest signatures.
- The year of history behind the listing rule is taken from an external series for the same protocols and marked provisional, until the system has a year of its own rows.
- When a rule's query fails or its text does not match the rule's hash, the row is missing; the existing missing-row tolerance then decides whether a print is published.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `revenue-indexer`: one source for every row; source tiers and the reconciliation gate removed; asset price taken from Dune, with the SOL price times a listed rate for listed staking tokens; signed row values; complete transaction lists up to 1,000 transactions; a failed query yields a missing row.
- `protocol-registry`: new sector set without `OTHER`; admission limited to protocols with revenue computed from chain data; a rule for every protocol, over raw, decoded or Spellbook tables only; DefiLlama id as the protocol key; a price list of mints.
- `sector-index`: sector count and examples follow the new set; coverage by source tier removed; the floor at zero applies to a protocol's window sum; a weekly move statistic is computed per sector for the listing rule, provisional while it rests on an external series.
- `oracle-print`: the print drops the tier fractions and has room for 32 sectors; the Merkle tree construction is defined; the daily move guard applies to guarded sectors only.
- `perp-market`: a market can be created only on guarded sectors and only at a leverage that the listing rule allows; a stale print also blocks withdrawal.

## Impact

- `One-Pager.md`: the sector table, the index figures, the composite example, the "up to four protocols" statement, the source description and the devnet demo market (`STAKING` no longer exists; `YIELD` does not pass the 2x listing rule) need to be redone.
- 59 Dune queries make up the universe. 60 were written and published on 2026-12-02; the common part of every rule changes with the price list, so all of them are published again with new hashes.
- Dune credits bound the design: one day of rows with lists complete up to 50,000 transactions cost about 770 credits against 4,000 a month. With lists complete up to 1,000 transactions the estimate is 55 to 80 a day; this has not been run.
- The year of history needed by the listing rule is not computed from Dune (about 13,000 credits); it comes from an external series and is marked provisional.
- The on-chain print carries up to 32 sector values and no tier fractions; the oracle configuration gains a guarded flag per sector.
- The indexer scripts, the registry and one day of rows (2026-11-28) exist. That day was built under the earlier rules and is rebuilt; no print has been published, so nothing is migrated.
