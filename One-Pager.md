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

Solana protocols earned **$80.8M** in the four weeks from November 3 to 30, 2026, across 233 protocols by DefiLlama's count. That is 4.6x what the network itself made (REV of $17.7M at SOL $70.96). The money sits at the application layer, so the index is built there.

The index covers 59 protocols in eleven sectors, the ones whose revenue can be computed from public chain data. They earned **$32.6M** over the 14 days from November 17 to 30, 2026. Every number below is a share of the revenue of these tracked sectors, not of all Solana revenue.

| Sector | Revenue share | 1-year range* | Largest protocol |
|---|---:|---|---|
| `LAUNCH` — token launches | 35.4% | 24–38% | pump.fun — 94% of sector |
| `APPS` — trading apps, bots, wallets | 31.4% | 26–46% | Axiom — 26% |
| `DEX` — exchanges and aggregators | 10.2% | 9–17% | PumpSwap — 88% |
| `CARDS` — collectible cards | 9.5% | 2–29% | Collector Crypt — 96% |
| `PERPS` — perps | 5.6% | 1–9% | Jupiter Perps — 87% |
| `MINING` — mining games | 3.9% | 2–16% | ORE — 92% |
| `DEPIN` — physical networks | 1.3% | 0.4–1.8% | Geodnet — 68% |
| `YIELD` — liquid staking, lending, yield | 1.2% | 0.7–3.3% | Binance Staked SOL — 40% |
| `PREDICT` — prediction markets | 0.6% | 0–0.6% | Closer — 100% |
| `MEV` — MEV | 0.5% | 0.5–1.0% | Jito DAO — 82% |
| `PRIVACY` — privacy | 0.5% | 0.1–0.7% | Nullmask — 85% |

*Provisional: the year of history comes from an external series (DefiLlama) for the same 59 protocols. The current shares come from our own rows.

## Product 1. Sector index perps

Each sector is an index you can open a perp on. There is one engine, and a market is three parameters: sector, window, leverage.

| Market | Index now | 1-year range* | Worst week* | Leverage |
|---|---:|---|---|---|
| `LAUNCH` | 35.40 | 23.75–38.38 | +15% / −12% | up to 2x |
| `APPS` | 31.35 | 25.81–45.92 | +25% / −10% | up to 2x |
| `DEX` | 10.20 | 9.39–17.25 | +17% / −12% | up to 2x |
| `MINING` | 3.95 | 1.98–16.41 | +36% / −44% | up to 2x |
| `CARDS` | 9.47 | 2.20–28.96 | +83% / −37% | 1x |
| `YIELD` | 1.17 | 0.67–3.34 | +65% / −48% | 1x |
| `MEV` | 0.54 | 0.46–0.99 | +58% / −33% | 1x |
| `PERPS` | 5.57 | 1.15–8.69 | +128% / −65% | prediction markets only |
| `DEPIN` | 1.30 | 0.40–1.79 | +104% / −45% | prediction markets only |
| `PRIVACY` | 0.46 | 0.05–0.73 | +369% / −32% | prediction markets only |
| `PREDICT` | 0.61 | 0.00–0.61 | no full year | prediction markets only |

Every index is the sector's share of the revenue of tracked sectors in percentage points, over a 14-day window, on data with a 2-day lag. Leverage is set so that a position survives the worst week of the year: the largest 7-day move times leverage stays below 95%. Columns marked * are provisional, as above.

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

**Indexes add up.** A composite index is the sum of several sector shares. `YIELD` plus `MEV` gives a "validator money" index: 1.71 now, worst week 44% against 65% and 58% for the parts, so it passes at 2x while each part passes only at 1x (provisional). No composite markets at the hackathon; the program takes a list of sectors, so this is configuration, not new code.

**Example: `APPS` as a rotation trade.** `APPS` is the one large sector that is not a single protocol: 17 protocols, the largest is 26%. When traders move from launchpads to terminals and bots, its share rises. Over the past year it bottomed at 25.81 on June 23, 2026 and reached 37.12 on July 13; it fell from 40.43 on September 21 to 27.12 on November 2 (external series).

You expect a rotation into apps and buy 1 `APPS` contract at 31.35: $31,350 notional, $15,675 margin. The index moves to 34.00, other traders bid the pool price up with it, and you close at 34.00: `1 × $1,000 × (34.00 − 31.35) = $2,650` before fees and funding. The reverse case: the fall from 40.43 to 27.12 is −33%, which costs a 2x long about two thirds of its margin.

## Product 2. Prediction markets

For sectors that move too violently for leverage. The `PERPS` index rose 128% in a single week (external series): that liquidates a short even at 1x.

- **Mechanics.** 1 USDC mints a set of tokens, one per sector. At the end of the week each token redeems at its sector's share, and the set is always worth $1. Positions are fully collateralized; there are no liquidations.
- **Duel.** Two sectors against each other. Cards versus mining games: 15% on December 6, 2025, 87% on June 23, 2026 (external series), 71% now.
- **Rotation.** Cards went from 2.2% to 29.0% to 9.5% of tracked revenue within a year.

## Product 3. Oracle

The print that settles both markets is published on-chain and open to other programs.

- **What is in the print.** Sector shares and a tree root over the per-protocol rows.
- **What is verifiable.** Anyone can recompute the aggregate from the published rows. Every row comes from a public Dune query whose text is fixed by a hash, and carries a list of transactions that anyone can check against an RPC node: complete up to 1,000 transactions, a sample of 100 above that.
- **Who might use it.** Lending risk parameters, structured products, other markets on the same sectors. Demand is untested.

## Landscape

- **Attention markets settle on mindshare.** [Trendle](https://monad.xyz/blog/perpetual-attention-markets) and [Motion Markets](https://colosseum.com/projects/explore/motion-markets) run perps on an index built from posts, views and searches. Their index has no external fact behind it; ours is computed from payments.
- **Revenue has been financialized as credit, not as a market.** [attn.markets](https://colosseum.com/projects/explore/attn.markets), a Cypherpunk 2025 winner, advances cash against a single app's revenue. [NAME] lets anyone go long or short a whole sector.
- **We found no market on sector revenue** in a similarity search across 11,259 Colosseum hackathon submissions (December 1, 2026). That is "not found", not proof that nobody tried.

## What we don't promise

- **The query engine is third-party.** Every row comes from a public Dune query over raw, decoded and Spellbook tables, for all 59 protocols. That is not an indexer of our own: the tables are Dune's, an outage of Dune stops the prints, and a transaction list shows what was counted, not that nothing was left out.
- **Only a verifiable universe.** A protocol is in the index only if its revenue can be computed from public chain data. Of the 100 largest protocols by revenue 41 are out: 30 have no on-chain source or need account state, 4 fit no sector, 7 have no transaction-backed measure. So the index is a share of the revenue of tracked sectors, not of all Solana revenue; Raydium, Orca, Kamino and Marinade are not in it.
- **A token without a price counts as zero.** Four staking tokens are priced from a public list; everything else that Dune does not price adds nothing. On November 18, 2026 a tokenized stock used as a quote token took $560k, about half of the day, off pump.fun's revenue.
- **Much of the revenue is one issuer.** pump.fun, PumpSwap and the pump.fun app give about 46% of tracked revenue, across three sectors.
- **Two kinds of data.** The current index comes from 14 days of our own rows. The year of history behind ranges and leverage comes from an external series and is provisional until a year of own rows exists.
- **A protocol can inflate its own revenue for free.** That pushes its sector's share up and everyone else's down. For an outsider, moving a sector's share by 1 pp takes at least $0.33M of extra revenue within the 14-day window.
- **This is a slow market.** With a 14-day window, 93% of the next print is already known, and the data lags by 2 days. The source data for the next two prints is already public, so anyone can compute them ahead of time.
- **The open interest cap is not computed.** The rule from Light Paper V4 is a market no larger than a third of the cost of moving the index; there is no such model for protocol revenue yet.
- **Winners are paid by losers.** The virtual pool has no outside liquidity and is never re-pegged, and the insurance fund does not pay funding. If everyone is on one side, nothing pulls the pool price to the index, and a lone trader closes at the price they opened.
- **Losses are not socialized.** The insurance fund covers a position that loses more than its margin. If the fund runs out, the market becomes close-only and payouts are limited to what the market holds.
- **The link to the market is weak.** `APPS` correlates at +0.31 with total tracked revenue on one year of weekly points (provisional): an indicator at best.
- **Demand is unproven.** Not a single conversation with a trader or a protocol.
- **Leverage, funding, window and lag are design values,** fitted to one year of history.

## Status and demo

Running on real data today: 59 public Dune queries, 14 days of revenue rows with transaction lists, eleven sector indexes with a Merkle root, one provisional year of history. During the hackathon week: the perp and print program on devnet.

1. **Indexes over a year.** Sector shares next to tracked protocol revenue, with the own-row data days marked apart from the provisional history.
2. **A trade on devnet.** The demo market is `APPS`: it passes the listing rule at 2x and no protocol dominates it. A 2x long against a scripted second trader, print, funding, close. A second market, `LAUNCH`, is switched on by a config line.
3. **"Recompute it yourself."** A day's revenue of any protocol comes from a public SQL query; Jupiter Perps and DEX Screener, which have complete lists, are shown first. A script takes the published transaction list, reads each transaction from an RPC node and re-adds the fees.

## Next steps

- **Live:** the `APPS` perp on devnet.
- **Next:** a second market, `LAUNCH`, on the same program.
- **Later:** prediction markets on the same daily index.

---

Sources: sector indexes — public Dune queries listed in `registry/protocols.json`, rows in `data/`, index in `data/2026-11-30/index.json`. Provisional history and total Solana revenue — [DefiLlama, overview API](https://api.llama.fi/overview/fees/solana?dataType=dailyRevenue). Network REV — [Solana Observer](https://solana-observer.com/metrics/rev).
