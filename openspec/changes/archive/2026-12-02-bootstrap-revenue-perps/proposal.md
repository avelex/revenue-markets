# Proposal

## Why

Crypto traders have views on which Solana sector is winning, but the only way to express them is to buy a token, which prices unlocks, emissions and market beta rather than earnings. Attention markets offer sector-style perps, but their index is built from posts and views and has no external fact behind it. This change bootstraps perpetual markets on a sector's share of Solana protocol revenue, with an index that anyone can recompute from public data, in time for the Solana Foundation "Perps and Prediction Markets" hackathon.

## What Changes

- Add a protocol registry: a public file that lists every Solana protocol in the revenue universe, maps each one to exactly one sector, and names the published SQL query that defines the protocol's revenue where one exists. The universe is generated once from the DefiLlama protocol list and then frozen. A later addition carries an effective-from day.
- Add daily per-protocol revenue rows with a declared source tier: `dune` (a published SQL query over decoded chain data) or `defillama` (the third-party series). A `dune` value is used only when it is within 2% of the DefiLlama value for the same day; otherwise the row falls back to `defillama`. A row is written once and never changed.
- Add a checkable transaction list behind every `dune` row: the full list when the day has at most 50,000 transactions, otherwise a fixed sample of 100. Anyone can read those transactions from a Solana RPC node and re-add the amounts. The list is evidence for the row. It does not prove that no transaction is missing.
- Add a sector index: a sector's share of total protocol revenue over a 14-day window on data with a 2-day lag, published in millionths so that all sectors sum exactly to the whole.
- Add an on-chain oracle print, published daily, with the sector indexes, a Merkle root over the revenue rows and the share of revenue behind each source tier. The rows and transaction lists are published in the project's public repository. A print that moves any sector by more than 30% in one step needs the admin.
- Add a perpetual market on devnet: isolated USDC margin, a constant-product virtual pool that is never re-pegged, funding once per print toward the index, and liquidations on the index. Funding is paid by one side to the other and never by the insurance fund. A price band keeps the pool price near the index. A market is configuration, not new code.
- Hackathon scope: two markets enabled by configuration (`STAKING` and `LAUNCH`, both up to 2x), and `dune` rows for ORE and PumpSwap first, then pump.fun and Axiom. The four protocols earn about 49.5% of all revenue; how much of that reaches the `dune` tier depends on reconciliation.

Out of scope for this change:

- Prediction markets (sector tokens and duels).
- An indexer of our own that reads Solana blocks. No row has an `onchain` tier in this change.
- Markets on the other sectors. The program accepts them as configuration, but only two are created. `PERPS` stays without a perp market because its index moves too violently for leverage.
- Composite markets in the demo. The market configuration accepts a list of sectors, but no composite market is launched.
- Disputing or correcting a published print.
- Auto-deleveraging and loss socialization. When the insurance fund is empty, the market becomes close-only.
- Mainnet deployment, an open interest cap model, and a trading front end.

## Capabilities

### New Capabilities

- `protocol-registry`: The set of protocols in the revenue universe, the sector of each, and the versioned published query that defines a protocol's revenue.
- `revenue-indexer`: Daily per-protocol revenue rows, their source tiers, the reconciliation gate, and the transaction lists that let a third party check a row.
- `sector-index`: The formula that turns revenue rows into sector indexes and composite indexes.
- `oracle-print`: The daily on-chain publication of sector indexes and the commitment to the rows behind them.
- `perp-market`: Perpetual contracts on a sector index: market configuration, margin, trading, funding, liquidation and the insurance fund.

### Modified Capabilities

None.

## Impact

- One new Solana program on devnet that holds both the oracle print and the perp markets.
- One off-chain publisher, written in TypeScript and run once a day at 12:00 UTC by a scheduled GitHub Actions workflow. It fetches the data, builds the rows and the print, commits the rows to the repository and submits the print. There is no server of our own.
- Demo scripts: a second trader, a liquidator, and a verifier that checks a transaction list against an RPC node.
- External dependencies: the Dune API (a paid plan is needed; the current account cannot execute queries), the DefiLlama fees API and price API, and a Solana RPC node.
- If Dune proves too expensive, every row stays on `defillama` and the `dune` tier has no rows. Nothing else changes.
- `One-Pager.md` is updated to match these decisions.
- The repository has no code yet, so nothing existing is affected.
