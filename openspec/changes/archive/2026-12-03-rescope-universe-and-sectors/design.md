# Design

## Context

See `proposal.md` for the motivation. The evidence is in `research/universe-top100.md`: a snapshot of the 100 largest Solana revenue listings on DefiLlama for 2026-11-16 to 2026-11-29, with a reading of each adapter's code. No program or indexer code exists yet, so this design fixes data and rules, not a migration.

## Goals / Non-Goals

**Goals:**

- A universe in which every protocol's revenue can, in principle, be recomputed from chain data.
- A sector set in which every sector has a name a trader can read, and the published values sum to 1,000,000.
- A clear line between sectors that are published and sectors that carry a leveraged market.

- One data source for every row, with a query and a transaction list behind it.

**Non-Goals:**

- The process of adding or removing a sector after launch. Only the room for it is reserved.
- A second data source or an indexer of our own as a fallback for Dune.
- The serialization of a row in the published file, beyond the fact that the leaf hashes its bytes.

## Decisions

### 1. Universe: 66 protocols from a fixed snapshot

Start from the top 100 by `max(daily revenue, 0)` summed over the window. Keep the protocols that the research classifies as `direct` (the adapter already runs Dune SQL) or `rewrite` (on-chain logic in Allium SQL or a wallet-inflow helper). Drop the 27 classified `no` (API figure) and the 3 classified `hard` (account state). Then drop the 4 that fit no sector: Tree News, Helio, PagCrypto and Circle CCTP.

The result is 66 protocols with $34.73M over the window, 91.7% of the top-100 revenue.

*Alternative: keep all 100 and tag the unverifiable ones.* Rejected: 8% of the index would rest on numbers that nobody can check, and that share is concentrated, so `LENDING` would be two-thirds unverifiable.

All 66 rules are written before launch. Of the 66, 39 are `direct` and 27 are `rewrite`.

*Alternative: let the universe grow as rules are written.* Rejected: an incomplete universe distorts every index, not only the sector that lacks protocols. With the 10 largest protocols `LAUNCH` reads 43.0% instead of 37.7%.

*Alternative: only the 39 `direct` protocols.* Rejected: `CARDS`, `DEPIN` and `RWA` would be empty.

### 2. Sector set of eleven, assigned per protocol

The registry assigns a sector to each protocol explicitly. The DefiLlama category is only the starting point:

| Sector | DefiLlama categories used as the seed |
|---|---|
| `LAUNCH` | Launchpad |
| `APPS` | Trading App, Telegram Bot, Interface, Coins Tracker, Wallets |
| `DEX` | Dexs, DEX Aggregator |
| `PERPS` | Derivatives |
| `CARDS` | Physical TCG |
| `MINING` | Gamified Mining |
| `YIELD` | Liquid Staking, Staking Pool, Lending, Liquidity Manager, Risk Curators, Yield, Dual-Token Stablecoin |
| `DEPIN` | DePIN, and Geodnet (listed by DefiLlama under Oracle) |
| `PREDICT` | Prediction Market |
| `PRIVACY` | Privacy |
| `MEV` | MEV, and Jito DAO (listed under DAO Service Provider) |

`MINING` keeps its name; the registry description states that it covers gamified mining games, not hardware mining or DePIN.

*Alternative: keep `OTHER` as a hidden remainder in the denominator.* Rejected: the published values would no longer sum to 1,000,000 and a hidden quantity would move every index.

### 3. Figures on the new universe

These figures come from DefiLlama data on the 66-protocol snapshot, before any rule was run. They are kept as the reference that tasks 5.2 and 6.1 compare against. The universe is now 59 protocols and `RWA` is no longer a sector (decisions 14 and 17).

14-day index on the last data day of the snapshot, and the largest 7-day relative move over the preceding year. History is computed on today's 66 protocols, so protocols that have since disappeared are not in it.

| Sector | Protocols | Index, % | Largest 7-day move | Largest protocol, share of sector | Perp allowed |
|---|---|---|---|---|---|
| `LAUNCH` | 7 | 37.73 | 15% | pump.fun, 96% | 2x |
| `APPS` | 17 | 29.10 | 25% | Axiom, 27% | 2x |
| `DEX` | 8 | 11.00 | 16% | PumpSwap, 82% | 2x |
| `CARDS` | 5 | 8.36 | 83% | Collector Crypt, 87% | 1x |
| `PERPS` | 3 | 5.16 | 127% | Jupiter Perpetual Exchange, 88% | none |
| `MINING` | 3 | 3.78 | 44% | ORE Protocol, 93% | 2x |
| `YIELD` | 14 | 2.02 | 57% | Binance Staked SOL, 23% | 1x |
| `DEPIN` | 2 | 1.11 | 104% | Geodnet, 66% | none |
| `PREDICT` | 1 | 0.59 | no statistic | Closer, 100% | none |
| `MEV` | 2 | 0.52 | 58% | Jito DAO, 82% | 1x |
| `PRIVACY` | 2 | 0.41 | 370% | Nullmask, 84% | none |
| `RWA` | 2 | 0.22 | 104% | OnRe, 59% | none |

### 4. Listing rule: weekly move times leverage below 95%

A position at leverage L is wiped out by an adverse move of 1/L. The rule keeps the worst week of the last year inside that, with a 5% margin: `weekly move statistic x L < 95%`. For 2x this is the 47.5% limit already used in the index script. For a composite market the same statistic is computed on the sum of its sector indexes.

The rule is applied by the admin and is not enforced by the program: the program has no history. The statistic is published with each print's rows so that a listing decision can be checked.

*Alternative: enforce on-chain.* Rejected: it would need a year of prints stored on-chain.

### 5. Move guard follows markets through a guarded flag

The oracle and the markets are separate concerns, so the oracle does not look up markets. The admin marks a sector as guarded; the guard checks guarded sectors only; a market can be created only on guarded sectors. Unguarded small sectors can then move by more than 30% in a day without blocking the daily print.

*Alternative: scale the limit to the sector's size.* Rejected: more parameters, and the guard exists to protect positions, which unlisted sectors do not have.

### 6. Protocol key is the DefiLlama id

Names and display names change; the id does not. All 100 snapshot entries have an id.

### 7. Dune is the only source; DefiLlama and the gate are removed

A DefiLlama figure has no transactions and no query behind it in the API, so a row built on it proves nothing. For the `direct` protocols DefiLlama is an intermediary that runs public Dune SQL; we run the query ourselves and publish the transactions. The 2% gate goes with it: there is nothing independent left to compare with.

DefiLlama stays useful outside the data path: its adapters are the starting point for each query, and its series is a development-time check and an operator alert.

*Alternative: keep a static `defillama` tier for protocols not yet ported.* Rejected by the decision to write all 66 rules before launch.

### 8. A rule's query reads raw, decoded and Spellbook tables only

Six of the 66 adapters read tables that the protocol itself uploads or maintains on Dune: fomo Wallet (the Relay part), three Sanctum listings, Jupiter Lend and Fluid Lending. Such a query runs on Dune but is not derived from chain data. Under this rule the fomo query keeps only the USDC inflow to the fee wallet; the Sanctum and Jupiter Lend queries are rewritten over chain tables, or the protocol leaves the universe.

*Alternative: accept any public Dune table.* Rejected: the protocol could change its own revenue by editing its table.

### 9. A failed query gives a missing row, with no fallback

The existing tolerance then applies: if the protocols with missing rows earned 1% or more of the previous window, no print is published for that data day. Nothing is lost: a row is created when its day first enters the window of a print, so the row for the skipped day is created by the next print, from the query.

The cost is that an outage of Dune stops the prints. This is accepted for now; a second source is a non-goal.

### 10. A stale print also blocks withdrawal

The withdrawal limit values an open position at the index. The source data of the coming prints is public, so during an outage a trader can know where the index will go and withdraw collateral at the old value before the loss is booked. Blocking withdrawal while the print is stale closes this.

Reducing and closing stay allowed: they lower the risk of the system, and blocking them would lock traders into positions for the length of the outage. The proceeds of a close stay in the account until a fresh print.

*Alternative: block all trading while stale.* Rejected for the reason above.

### 11. Flat Merkle tree with the sector in the leaf

The window holds 66 x 14 = 924 rows. At this size the whole row set is downloaded and compared in full, so a second tree level per day buys nothing. The leaf hashes the published bytes of the row, and the row states its sector, so the sector indexes can be recomputed from rows that are proven under the root. Leaf and inner node use different prefix bytes, and a node without a sibling is carried up instead of duplicated, so two different row sets cannot give the same root.

*Alternative: a root over 14 per-day roots.* It makes "a row was not changed" a 32-byte comparison between prints. Not needed at 924 rows; worth revisiting if the universe grows by an order of magnitude.

### 12. A row states amounts for priced assets only

Dune prices about 632 Solana tokens. On 2026-11-25 PumpSwap events named 998,150 quote tokens, nearly all of them created by junk pools. An unpriced asset adds nothing to revenue, so a row states the amounts of priced assets and one number for the rest; the transaction list covers the same assets, so a complete list still re-adds to the stated amounts.

Measuring PumpSwap by the inflow to its fee wallets instead of its events was tested on 2026-11-28 and rejected: 52% of the SOL fees name no wallet as the recipient, the wallets also receive native SOL that is not in the events, they rotate, and they receive junk tokens too.

*Alternative: state every asset and flag the unpriced ones.* Rejected: a row of about a million entries.

### 13. Room for 32 sectors in the print

The sector set is fixed at eleven, but `OTHER` is gone, so a new narrative is invisible until a sector is added. Reserving 32 positions now avoids a change of the print layout later. The order of the set only grows at the end, because it is also the tie-break order of the rounding.

### 14. A price list for staking tokens that Dune does not price

Dune prices about 632 Solana tokens. What it leaves out is mostly worthless: on 2026-11-28 pump.fun had 456 unpriced assets, PumpSwap 3,153 and Phantom 2,248. But it also leaves out a handful of liquid staking tokens, and with them `YIELD` read 0.32% of a day instead of about 2%: the rows of Binance, Drift and Forward Industries staked SOL were zero.

The registry holds a list of staking tokens. Each entry states the rate in SOL per token, the effective-from day and the stake pool deposit that shows the rate. A listed token without a Dune price is priced at the day's end-of-day SOL price times the rate, in the same published query. Every other unpriced asset stays at zero.

The rate is constant until a new entry is added. BNSOL went from 1.140511 on 2026-11-17 to 1.14144 on 2026-11-23, so a constant rate falls behind by a few tenths of a percent a month. On 2026-11-24 the list gives $10,875 for Binance Staked SOL against $10,861 with the DefiLlama price.

*Alternative: the volume-weighted price of the day's trades in `dex_solana.trades`.* This was the first decision. Measured on 2026-11-23 to 29, BNSOL has $120 to $200 of trades a day, dSOL under $0.20 and no trade with a USD value on four of seven days, cPQ and aeroSOL have none. A few hundred dollars of wash trades would set the price of $11,000 of revenue a day.

*Alternative: the pool rate of each day, SOL received by the reserve over tokens minted.* Exact, but a donation to the reserve next to a small deposit inflates it unless the transfer and the mint are paired inside the pool's instruction, and the SQL would sit in all 59 rules.

*Alternative: take missing prices from DefiLlama.* Rejected: the query would no longer reproduce the row, and DefiLlama would be back in the data path.

### 15. The floor at zero moves from the day to the window

Several rules measure inflows less payouts, and such a protocol has negative days. Collector Crypt, 2026-11-23 to 29: 705,632, 350,207, 98,986, 125,070, 182,094, -31,943 and 411,042 dollars. A daily floor keeps the positive days in full and discards the negative one, so the week reads 1.7% too high. The row now states the signed value, and a protocol's sum over the 14 days is floored at zero when the index is computed.

*Alternative: count sales only, without payouts.* Rejected: buying a pack and selling it back would add revenue at no cost.

HumidiFi is removed from the registry. Its adapter's "revenue" is the net token flow of a market maker, negative on five of seven days, and not a fee.

### 16. Transaction lists are complete up to 1,000 transactions

Exporting results costs about 2.2 credits per 1,000 listed transactions, and exporting was more than half of the 770 credits that the day 2026-11-28 cost. On that day's 57 rows:

| Complete up to | Listed transactions | Complete lists | Export, credits a day |
|---|---|---|---|
| 50,000 | 181,803 | 44 of 57 | about 400 |
| 10,000 | 41,714 | 38 of 57 | about 92 |
| 1,000 | 7,046 | 27 of 57 | about 16 |

With 1,000 the day is an estimated 55 to 80 credits, 1,600 to 2,400 a month, inside the 4,000 of the plan. The estimate for the 50,000 day was 500 and the bill 770, so the same margin is applied. Above the limit a row publishes the 100 smallest signatures; the full list can be obtained by anyone who runs the public query.

*Alternative: a larger Dune plan.* About 23,000 credits a month at the old limit. Not needed for the design to work.

### 17. `RWA` is not a sector

OnRe and BlackRock BUIDL measured revenue as supply times a rate, with no transaction behind it, and have no rule. A sector without a protocol would be a permanent zero in the print. The set is eleven; `RWA` can be appended later when a protocol with transaction-backed revenue exists. This is done before launch because the order of the set only grows at the end afterwards.

### 18. The year of history for the listing rule is provisional

A year of rows for 59 rules costs about 13,000 credits. The listing rule is applied by the admin and is not checked by the program, so until the system has a year of its own rows the weekly move statistic is computed from the DefiLlama series for the same protocols and marked provisional. No index value in a print uses that series.

*Alternative: 90 days from Dune.* About 3,300 credits, and the worst week of a quarter is a weaker test than the worst week of a year.

## Risks / Trade-offs

- [The provisional statistic rests on DefiLlama figures that differ from our rules by more than 3% for 25 of 60 protocols] → It decides only the leverage cap of a market, and it is replaced as own rows accrue.
- [The rate of a listed staking token is constant and falls behind the pool by a few tenths of a percent a month] → A new entry with a later effective-from day; the cited deposit makes each rate checkable.
- [The price list is kept by hand, and a staking token that is missing from it counts as zero] → The row states the number of unpriced assets; a rise in that number for a `YIELD` protocol is the signal.
- [Changing the common part of the rules changes the hash of every rule] → All rules are published again before launch; after launch such a change needs a new rule with its own effective-from day for every protocol.

- [66 queries is far more than the four the one-pager promised for the hackathon week] → The launch date follows the rules. A devnet demo before that runs on an incomplete universe and says so.
- [The cost estimates are extrapolations: the one full day that was run cost 770 credits against an estimate of 500] → Run one day under the new list limit before relying on the monthly figure.
- [Dune is a single point of failure for the print] → Accepted for now; see decision 9.
- [Dune re-indexes decoded tables, so a rerun can differ from a frozen row] → The row and its transaction list hash are fixed at creation; a later difference is visible, not silent.
- [A transaction list shows what was counted, not that nothing was left out] → Unchanged from the one-pager; not solved here.
- [A wallet-inflow rule undercounts without notice when a fee wallet rotates] → Each such rule needs an owner; the operator alert against the DefiLlama series is the detector.

- [The index is no longer a share of all Solana protocol revenue] → State the definition in the one-pager: share of the revenue of tracked sectors.
- [`DEX`, `PERPS` and `YIELD` lose protocols that have no on-chain adapter: Raydium, Orca, GMX Solana, Kamino Lend, Marinade] → Accepted. They can be added when a query over chain data exists.
- [Concentration: one protocol gives 82% to 96% of `LAUNCH`, `DEX`, `MINING`, `CARDS` and `PERPS`] → Not solved here. A market on such a sector is close to a market on one protocol.
- [pump.fun sits in three sectors (`LAUNCH`, `DEX`, `APPS`) with about 45% of all revenue] → Not solved here. Sectors are by activity, not by issuer.
- [The devnet demo in the one-pager is a 2x long on `STAKING`] → `YIELD` passes only at 1x. The demo moves to a sector that passes at 2x, or runs at 1x.
- [Small sectors are cheap to move: `PRIVACY` earns about $10k a day] → They have no leveraged market. A fully collateralized product on them still needs its own rule.
- [A token without a price counts as zero unless it is on the price list: pump.fun reads about 5% and PumpSwap about 1.5% below DefiLlama on 23 to 29 November, but pump.fun reads 52% below on 2026-11-18, because $560k of fees were paid in the tokenized stock TTWO] → Accepted for unlisted tokens. The row states how many assets were left out.
- [A revenue definition differs by adapter: event fee, wallet inflow, fixed share, sales net of buybacks] → Recorded per protocol in the research file. Each registry entry cites its source.

## Decisions recorded during implementation

- `effective-from` of the initial universe is 2025-11-17, the first day of the window of the first of the 365 data days that end on 2026-11-29.
- Jupiter Perpetual Exchange is measured by the tokens its perps program sends to the fee wallet, in native assets, not by 25% of the fees in USD from its events.
- The cost of the 365-day history was first accepted as a one-off bootstrap. That is superseded by decision 18: the history is provisional, from an external series.

- Futarchy AMM, OnRe, BlackRock BUIDL and PancakeSwap AMM V3 have no rule: their adapter revenue is a model with no transaction behind it. They are removed from the registry, so the universe is 60 protocols. Fluid Lending and Jupiter Lend were removed before them.
- `RWA` was first kept in the set as an empty sector. That is superseded by decision 17: it is removed and the set is eleven.
- Verification gaps without an identified cause (listed in `research/dune-rules.md`) are left as they are. The Sanctum Reserve rule counts the Reserve part only, without Router fees.
- Row files were built for one day, 2026-11-28, under the earlier rules (lists complete up to 50,000, daily floor, no price list). The decision on Dune credits is taken in decisions 16 and 18; that day is rebuilt.
- The rule of Phase Delegation read the fee account of the DefiLlama adapter, which receives nothing. The pool mints its epoch fee to another account, which the rule now reads.
- The devnet demo market is `APPS` at 2x: it passes the listing rule with a statistic of 24.8%, has 17 protocols, and its largest protocol is 26% of the sector, against 88% to 94% for `LAUNCH`, `DEX` and `MINING`. `LAUNCH` is the second market.
- A day of rows costs 60 to 80 credits (71 on average over 13 days), about 2,100 a month.

## Open Questions

- Whether tokenized stocks (TTWO, SPCX, ANTHRP), which Dune does not price, need a price rule. Without one `LAUNCH` and `DEX` drop whenever pairs quoted in them are popular.
- The sector description text for `MINING` in the registry.
- Whether Hylo Protocol, a stablecoin with yield, reads better in `YIELD` or in a later stablecoin sector. It is 0.1% of revenue.
