# [NAME] — sector revenue perps on Solana

Pitch for the Solana Foundation hackathon "Perps and Prediction Markets"

> **Trade the narrative. Settle on revenue.**
> *Attention markets trade what people watch. [NAME] trades what they pay for.*

## What it is

Everyone in crypto has a view on which sector is winning. The only way to express it is to buy a token, and a token prices unlocks, emissions and market beta, not whether the sector earns.

[NAME] is a perpetual revenue market: you go long or short a Solana sector's share of protocol revenue. One data source feeds three products.

| Product | What it is | At the hackathon |
|---|---|---|
| **Sector index perps** | Perpetual contracts on a sector's share of protocol revenue | One market on devnet; every other market is a config line in the same program |
| **Prediction markets** | Sector tokens and duels, settled weekly | One market on the same print, if time allows |
| **Oracle** | On-chain print: sector shares and a root over the per-protocol revenue rows | Built either way, the first two need it |

## Why revenue

Solana protocols earned **$80.8M** in the four weeks from November 3 to 30, 2026, across 233 protocols. That is 4.6x what the network itself made (REV of $17.7M at SOL $70.96). The money sits at the application layer, so the index is built there.

| Sector | Revenue share | 1-year range | Largest protocol |
|---|---:|---|---|
| `LAUNCH` — token launches | 32.7% | 22–33% | pump.fun — 93% of sector |
| `APPS` — trading apps, bots, wallets | 27.0% | 26–36% | Axiom — 27% |
| `DEX` — exchanges and aggregators | 14.6% | 14–23% | PumpSwap — 57% |
| `PERPS` — perps | 7.1% | 2–7% | Jupiter Perps — 54% |
| `CARDS` — collectible cards | 7.1% | 3–17% | Collector Crypt — 97% |
| `MINING` — mining games | 3.9% | 3–9% | ORE — 91% |
| `STAKING` — liquid and native staking | 1.8% | 1.3–2.9% | Binance Staked SOL — 25% |
| `LENDING` — lending | 1.3% | 0.7–1.4% | Kamino Lend — 43% |
| Other | 4.5% | — | — |

The same cut by validator fees (15,829 mainnet blocks over a year, 74 programs identified by bytecode) looks different: staking is 1.8% of protocol revenue but 0.08% of network fees. Market regime shows up in protocol revenue and does not show up in network fees.

## Product 1. Sector index perps

Each sector is an index you can open a perp on. There is one engine, and a market is three parameters: sector, window, leverage.

| Market | Index now | 1-year range | Worst week | Leverage |
|---|---:|---|---|---|
| `LAUNCH` | 34.5 | 20.1–34.5 | +19% / −17% | up to 2x |
| `APPS` | 26.6 | 21.6–39.2 | +29% / −11% | up to 2x |
| `DEX` | 14.1 | 12.3–26.6 | +32% / −12% | up to 2x |
| `STAKING` | 1.84 | 1.19–3.48 | +35% / −39% | up to 2x |
| `MINING` | 3.5 | 2.1–14.8 | +43% / −43% | 1x |
| `LENDING` | 1.36 | 0.68–1.91 | +62% / −40% | 1x |
| `CARDS` | 7.4 | 1.9–23.7 | +82% / −39% | 1x |
| `PERPS` | 6.9 | 1.7–8.9 | +101% / −60% | prediction markets only |

Every index is the sector's share of revenue in percentage points, over a 14-day window, on data with a 2-day lag. Leverage is set so that a position survives the worst week of the year.

**The index is the fact; the perp price is the expectation.** Traders set the pool price, funding pulls it toward the measured index, and liquidations run on the index.

| Parameter | Value |
|---|---|
| Contract | $1,000 per 1 pp of index; minimum lot 0.01 |
| Leverage | Up to 2x: 50% initial margin, 5% maintenance |
| Trade price | Virtual pool: trades fill instantly, no external LPs needed. An order cannot push the price more than 10% away from the index |
| Funding | Once per print, `average pool price − index`, capped at ±2% of notional. One side pays the other |
| Liquidations | On the index, not on the pool price |
| Print | Daily, on data with a 2-day lag |
| Margin | USDC |

**Indexes add up.** A composite index is the sum of several sector shares. `STAKING` plus `LENDING` gives a "calm money" index: 3.19 now, worst week 32% against 39% and 62% for the parts. No composite markets at the hackathon; the program takes a list of sectors, so this is configuration, not new code.

**Example: `STAKING` as a regime trade.** Staking revenue follows the amount of staked SOL and moves slowly; trading revenue swings with the market. When the market heats up, staking's share falls; when it cools, the share rises. Over the past year the index bottomed at 1.19 on October 8, 2026, at the peak of protocol revenue, and topped at 3.48 on March 30, 2026, at the trough. Correlation with protocol revenue is −0.50 over 52 weekly points.

You expect a cooldown and buy 10 `STAKING` contracts at 1.85: $18,500 notional, $9,250 margin. The index moves to 2.50, other traders bid the pool price up with it, and you close at 2.50: `10 × $1,000 × (2.50 − 1.85) = $6,500` before fees and funding. A similar move happened from March 2 to 30, 2026, when the index rose from 2.30 to 3.48. The reverse case: from July 17 to August 14, 2026 it fell from 2.83 to 1.23, and a 2x long would have been liquidated.

## Product 2. Prediction markets

For sectors that move too violently for leverage. The `PERPS` index rose 101% in a single week: that liquidates a short even at 1x.

- **Mechanics.** 1 USDC mints a set of tokens, one per sector. At the end of the week each token redeems at its sector's share, and the set is always worth $1. Positions are fully collateralized; there are no liquidations.
- **Duel.** Two sectors against each other. Cards versus mining games: 23% in December 2025, 80% in July 2026, 64% now.
- **Rotation.** Cards went from 2.7% to 17.0% to 7.1% of revenue within a year.

## Product 3. Oracle

The print that settles both markets is published on-chain and open to other programs.

- **What is in the print.** Sector shares and a tree root over the per-protocol rows.
- **What is verifiable.** Anyone can recompute the aggregate from the published rows. For the largest protocols a row comes from a public SQL query and carries a list of transactions that anyone can check against an RPC node. The other rows still come from a third-party source.
- **Who might use it.** Lending risk parameters, structured products, other markets on the same sectors. Demand is untested.

## Landscape

- **Attention markets settle on mindshare.** [Trendle](https://monad.xyz/blog/perpetual-attention-markets) and [Motion Markets](https://colosseum.com/projects/explore/motion-markets) run perps on an index built from posts, views and searches. Their index has no external fact behind it; ours is computed from payments.
- **Revenue has been financialized as credit, not as a market.** [attn.markets](https://colosseum.com/projects/explore/attn.markets), a Cypherpunk 2025 winner, advances cash against a single app's revenue. [NAME] lets anyone go long or short a whole sector.
- **We found no market on sector revenue** in a similarity search across 11,259 Colosseum hackathon submissions (December 1, 2026). That is "not found", not proof that nobody tried.

## What we don't promise

- **The source is third-party for now.** The index runs on DefiLlama data: each protocol has its own adapter, and part of the revenue is off-chain. At the hackathon, revenue of up to four protocols is computed by public SQL over decoded chain data (Dune), with transaction lists that anyone can check against an RPC node. That is not an indexer of our own: the decoded tables are Dune's, and a transaction list shows what was counted, not that nothing was left out.
- **A protocol can inflate its own revenue for free.** That pushes its sector's share up and everyone else's down. `STAKING` and `LENDING` are the hardest to move: only real collateral raises their revenue. For an outsider, moving a sector's share by 1 pp costs $0.2–0.3M in fees per week.
- **This is a slow market.** With a 14-day window, 93% of the next print is already known, and the data lags by 2 days. The source data for the next two prints is already public, so anyone can compute them ahead of time.
- **The open interest cap is not computed.** The rule from Light Paper V4 is a market no larger than a third of the cost of moving the index; there is no such model for protocol revenue yet.
- **Winners are paid by losers.** The virtual pool has no outside liquidity and is never re-pegged, and the insurance fund does not pay funding. If everyone is on one side, nothing pulls the pool price to the index, and a lone trader closes at the price they opened.
- **Losses are not socialized.** The insurance fund covers a position that loses more than its margin. If the fund runs out, the market becomes close-only and payouts are limited to what the market holds.
- **The link to the market is moderate.** `STAKING` correlates at −0.44 to −0.50 on one year of data: an indicator, not a precise gauge.
- **Demand is unproven.** Not a single conversation with a trader or a protocol.
- **Leverage, funding, window and lag are design values,** fitted to one year of history.

## Status and demo

Running on real data today: sector revenue indexes, a network fee index from blocks, one year of history. During the hackathon week: the perp and print program on devnet, and revenue of the largest protocols computed by public SQL with checkable transaction lists.

1. **Indexes over a year.** Sector shares next to protocol revenue and network REV; `STAKING` bottoms at the peak and tops at the trough.
2. **A trade on devnet.** A 2x long on `STAKING` against a scripted second trader, print, funding, close. A second market, `LAUNCH`, is switched on by a config line.
3. **"Recompute it yourself."** For ORE and PumpSwap first, a day's revenue comes from a public SQL query. A script takes the published transaction list, reads each transaction from an RPC node and re-adds the fees.

---

Sources: revenue and sector indexes — [DefiLlama, overview API](https://api.llama.fi/overview/fees/solana?dataType=dailyRevenue), network REV — [Solana Observer](https://solana-observer.com/metrics/rev)
