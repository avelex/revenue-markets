# Top-100 revenue universe: how DefiLlama adapters compute revenue

This file fixes the 100 Solana protocols proposed as the revenue universe and records, for each one, how its DefiLlama adapter computes daily revenue in code. The purpose is to decide which protocols can have their revenue recomputed by a public Dune SQL query.

## Snapshot

- **Date taken:** 2026-12-02.
- **Source of the list:** `https://api.llama.fi/overview/fees/solana?dataType=dailyRevenue`, field `totalDataChartBreakdown`.
- **Window:** 14 days, 2026-11-16 to 2026-11-29.
- **Ranking rule:** sum over the window of `max(daily revenue, 0)` per breakdown entry, largest first, top 100 of 223 entries with revenue above zero.
- **Coverage:** the 100 entries earned $37.87M in the window, 99.6% of all Solana protocol revenue that DefiLlama reports.
- **Entries are DefiLlama listings, not parent protocols.** `pump.fun` and `pump.fun Mobile App`, or the Meteora pools, are separate rows.
- **Sectors** follow the map in `toll_revenue_index.py`; `Prediction Market` and `RWA` fall into `OTHER`, as in the `protocol-registry` spec.
- **Adapter code:** `DefiLlama/dimension-adapters` at commit `1187f2a2483cf14dd106502c3602bb440c62cd48` (2026-12-02).
- **Shares** in this file are shares of the top-100 revenue.

## How the review was done

Every adapter file was read in full, with the helpers it imports. Ranks 1 to 10 were read directly; ranks 11 to 100 were read by three research agents working from the same field list, and six of their findings on large protocols were checked against the code afterwards and held. No adapter code was run. No Dune query was executed: the Dune account available here is read-only. `direct` therefore means "the adapter already issues Dune SQL", not "the query was rerun and matched". Table existence on Dune was confirmed only for the `pumpdotfun_solana` schema.

## Conclusions

### 1. Most of the revenue is reachable with Dune SQL, in 70 queries

- 41 adapters with 68.1% of revenue already run Dune SQL.
- 29 adapters with 23.7% use on-chain logic through Allium SQL or a wallet-inflow helper, and can be rewritten for Dune.
- 27 adapters with 7.8% take the number from a protocol or third-party API. 3 adapters with 0.3% need account state.

The four largest protocols give 55.4% of revenue: pump.fun, PumpSwap and Axiom are `direct`, Collector Crypt is `rewrite`.

### 2. "Revenue" is six different measurements

The adapters do not share a definition. The sector shares add these together.

| Kind of measurement | Examples | What it means for a recomputed row |
|---|---|---|
| Fee field of a decoded program event | pump.fun, PumpSwap, Meteora DLMM | Exact and stable; survives a change of fee wallet |
| Inflows to a hand-kept list of fee wallets | Axiom (20 wallets), Phantom (8), DEX Screener (3), most trading apps | Breaks without notice when a wallet rotates; counts any transfer in, fee or not |
| A constant share of measured fees | Jupiter Perps (25%), GMX Solana, most liquid staking tokens | The share is asserted in code, not observed on-chain |
| Gross sales net of buybacks | Collector Crypt, Phygitals, Beezie, Raflux | Not revenue in the accounting sense: the cost of the physical cards is off-chain and not deducted |
| Inferred from burns | Geodnet (burn / 0.8), Render (burn / 0.95) | The part that is not burned is never observed |
| A figure reported by an API | Raydium, Orca, Kamino Lend, the Jupiter stats API | Cannot be recomputed from chain data |

16 adapters with 8.6% of revenue rest on a constant or a model instead of a measured flow.

### 3. The adapters are not the protocols' own definitions

The adapters are kept by DefiLlama contributors. Wallet lists, exclusion lists and payout tracing are the authors' own work; the Bloom adapter states in comments that its address roles are unconfirmed by the protocol. In 23 of 100 adapters the published methodology text only partly agrees with the code. Examples: ORE's text says ORE tokens while the code counts SOL inflows; deBridge's text and code disagree on the direction of a date switch.

Rotation is real: the pump.fun adapter records that the bonding-curve and PumpSwap fee recipients were rotated in November 2026 and the old wallets stopped receiving on 2026-11-25. Its event-based path was unaffected; a wallet-inflow query would have dropped to zero.

### 4. Sector by sector

- **`LAUNCH` (34.7%):** 97.1% `direct`. pump.fun alone carries it, on decoded events.
- **`APPS` (26.7%):** 51.9% `direct`, 48.1% `rewrite`, nothing unreachable. All of it is wallet-inflow logic, so every protocol needs its wallet list maintained.
- **`DEX` (14.0%):** 28.1% unreachable. Raydium, Orca and Meteora DAMM V2 read a rolling 24-hour figure from the protocol API and cannot be recomputed for a past day even by DefiLlama.
- **`CARDS` (7.7%):** 100% `rewrite`. The whole sector measures pack sales net of buybacks, and Collector Crypt's figure includes a wallet that is topped up for card-payment sales settled off-chain.
- **`PERPS` (6.7%):** 29.1% unreachable (GMX Solana reads the protocol's indexer). Jupiter Perps is `direct`, with revenue fixed at 25% of fees.
- **`MINING` (3.5%):** 96.7% `direct`; ORE is one wallet.
- **`STAKING` (1.8%):** 69.4% `direct`, but that part imputes revenue as a fixed commission on staking rewards. 30.6% unreachable (Marinade, Jupiter Native Staking).
- **`LENDING` (1.3%):** 64.5% unreachable. Kamino Lend comes from a third-party endpoint whose computation is not visible.
- **`OTHER` (3.7%):** mixed; 44.1% `rewrite`.

### 5. Other facts that bear on the specs

- **Negative revenue.** 18 adapters with 19.7% of revenue can return a negative day, because they subtract payouts, cashback or buybacks from inflows. Axiom and Collector Crypt are among them.
- **Protocol-owned Dune tables.** 6 adapters with 6.3% of revenue read tables that the protocol itself uploads or maintains on Dune: fomo Wallet, three Sanctum listings, Jupiter Lend and Fluid Lending. A query over them runs on Dune but is not derived from chain data. The fomo table was not found in a search of the Dune catalog.
- **Snapshots without history.** 9 adapters with 2.9% of revenue read a rolling 24-hour value at run time. Their value for a day depends on the moment the adapter ran.
- **Jupiter stats API.** 8 Jupiter listings with 1.8% of revenue switched to Jupiter's own API during 2026. The on-chain queries in the repo cover 2025 only.
- **Retroactive values.** Futarchy AMM counts conditional-market fees only for the side that later wins, so past days change.
- **Index lag.** Adapters that query Dune refuse a period ending less than 10 hours ago, because Dune's Solana tables are not yet complete.
- **Prices.** Adapters return token amounts and DefiLlama prices them. Wallet-inflow adapters without a mint filter count every token that has a price.
- **An existing market.** Five adapters with 55.4% of revenue (pump.fun, PumpSwap, Collector Crypt, fomo Wallet, Terminal) carry a note that a change to their revenue methodology needs extra approval because "a Trueo market depends on this data". Another market already settles on these numbers.

### 6. What follows for the design

- **Dune rules are feasible for the large protocols**, and the best first four are event-based or simple: pump.fun, PumpSwap, Jupiter Perps and ORE are the cleanest. Axiom is `direct` but rests on 20 wallets and can go negative. Collector Crypt needs a rewrite and its figure is sales, not revenue.
- **A Dune-only universe is not possible for every sector today.** `LENDING`, and about 30% of `DEX`, `PERPS` and `STAKING`, have no on-chain query in the adapter.
- **A 2% reconciliation gate against DefiLlama would compare like with like only when the Dune rule copies the adapter's query.** Where the adapter uses a constant share, a wallet list or run-time prices, a correct independent query can differ by more than 2%.
- **Each wallet-inflow rule needs an owner.** A rotated wallet produces a silent undercount, which neither the row format nor the 30% move guard detects.

## Summary tables

### Can the revenue be recomputed with Dune SQL

| Class | Meaning | Adapters | Share of top-100 revenue |
|---|---|---|---|
| `direct` | The adapter already runs a Dune SQL query | 41 | 68.13% |
| `rewrite` | On-chain logic in Allium SQL, a wallet-inflow helper or logs; a Dune query is feasible | 29 | 23.74% |
| `hard` | Needs account state, RPC reads or complex decoding | 3 | 0.31% |
| `no` | Depends on a protocol or third-party API, or on off-chain revenue | 27 | 7.82% |

### By sector

| Sector | Protocols | Share of top-100 revenue | direct | rewrite | hard | no |
|---|---|---|---|---|---|---|
| `LAUNCH` | 8 | 34.72% | 97.1% | 2.6% | 0.0% | 0.3% |
| `APPS` | 17 | 26.69% | 51.9% | 48.1% | 0.0% | 0.0% |
| `DEX` | 17 | 14.03% | 71.5% | 0.4% | 0.0% | 28.1% |
| `CARDS` | 5 | 7.67% | 0.0% | 100.0% | 0.0% | 0.0% |
| `PERPS` | 4 | 6.68% | 62.9% | 8.0% | 0.0% | 29.1% |
| `MINING` | 3 | 3.47% | 96.7% | 3.3% | 0.0% | 0.0% |
| `STAKING` | 13 | 1.77% | 69.4% | 0.0% | 0.0% | 30.6% |
| `LENDING` | 9 | 1.32% | 33.9% | 1.6% | 0.0% | 64.5% |
| `OTHER` | 24 | 3.65% | 35.8% | 44.1% | 8.4% | 11.6% |

The four right-hand columns are shares of the sector's own revenue.

### By data source

| Source | Adapters | Share of top-100 revenue |
|---|---|---|
| `mixed` | 13 | 40.76% |
| `dune_sql` | 37 | 34.42% |
| `allium_sql` | 25 | 17.90% |
| `protocol_api` | 16 | 3.46% |
| `subgraph` | 1 | 1.94% |
| `derived` | 4 | 0.77% |
| `third_party_api` | 3 | 0.73% |
| `onchain_rpc` | 1 | 0.02% |

## The 100 protocols

| # | Protocol | DefiLlama id | Sector | DefiLlama category | Revenue, 14 days, USD | Share | Source | Dune port | Negative possible | Adapter |
|---|---|---|---|---|---|---|---|---|---|---|
| 1 | pump.fun | 4449 | `LAUNCH` | Launchpad | 12,589,522 | 33.25% | `mixed` | `direct` | no | `fees/pumpdotfun.ts` |
| 2 | PumpSwap | 5936 | `DEX` | Dexs | 3,147,075 | 8.31% | `dune_sql` | `direct` | no | `fees/pump-swap/index.ts` |
| 3 | Axiom | 6049 | `APPS` | Trading App | 2,706,401 | 7.15% | `dune_sql` | `direct` | yes | `fees/axiom.ts` |
| 4 | Collector Crypt | 6675 | `CARDS` | Physical TCG | 2,536,340 | 6.70% | `allium_sql` | `rewrite` | yes | `fees/collector-crypt/index.ts` |
| 5 | fomo Wallet | 6922 | `APPS` | Trading App | 2,042,962 | 5.40% | `mixed` | `rewrite` | no | `fees/fomo/index.ts` |
| 6 | Phantom Wallet | 5398 | `APPS` | Wallets | 1,666,152 | 4.40% | `allium_sql` | `rewrite` | no | `fees/phantom.ts` |
| 7 | Jupiter Perpetual Exchange | 4077 | `PERPS` | Derivatives | 1,573,873 | 4.16% | `dune_sql` | `direct` | no | `fees/jupiter-perpetual/index.ts` |
| 8 | ORE Protocol | 6893 | `MINING` | Gamified Mining | 1,215,483 | 3.21% | `dune_sql` | `direct` | no | `fees/ore/index.ts` |
| 9 | DEX Screener | 4990 | `APPS` | Coins Tracker | 925,681 | 2.44% | `allium_sql` | `rewrite` | no | `fees/dexscreener.ts` |
| 10 | pump.fun Mobile App | 8404 | `APPS` | Interface | 896,471 | 2.37% | `dune_sql` | `direct` | no | `fees/pumpfun-app.ts` |
| 11 | GMGN | 5408 | `APPS` | Trading App | 795,628 | 2.10% | `dune_sql` | `direct` | yes | `fees/gmgnai.ts` |
| 12 | GMX Solana | 7297 | `PERPS` | Derivatives | 735,508 | 1.94% | `subgraph` | `no` | no | `fees/gmx-sol.ts` |
| 13 | Terminal | 7768 | `APPS` | Telegram Bot | 662,583 | 1.75% | `dune_sql` | `direct` | yes | `fees/trading-terminal/index.ts` |
| 14 | Meteora DLMM | 4148 | `DEX` | Dexs | 557,698 | 1.47% | `dune_sql` | `direct` | no | `fees/meteora-dlmm.ts` |
| 15 | Raydium AMM | 214 | `DEX` | Dexs | 519,491 | 1.37% | `protocol_api` | `no` | no | `dexs/raydium/index.ts` |
| 16 | Jupiter Aggregator | 2141 | `DEX` | DEX Aggregator | 409,715 | 1.08% | `mixed` | `no` | no | `fees/jupiter.ts` |
| 17 | BONK.fun Launchpad | 6282 | `LAUNCH` | Launchpad | 306,122 | 0.81% | `allium_sql` | `rewrite` | no | `fees/letsbonk/index.ts` |
| 18 | Geodnet | 4304 | `OTHER` | Oracle | 253,534 | 0.67% | `allium_sql` | `rewrite` | no | `fees/geodnet.ts` |
| 19 | Orca DEX | 283 | `DEX` | Dexs | 247,589 | 0.65% | `protocol_api` | `no` | no | `dexs/orca/index.ts` |
| 20 | Phygitals | 6684 | `CARDS` | Physical TCG | 231,895 | 0.61% | `allium_sql` | `rewrite` | yes | `fees/phygitals/index.ts` |
| 21 | Kamino Lend | 3770 | `LENDING` | Lending | 225,120 | 0.59% | `third_party_api` | `no` | no | `fees/kamino-lending/index.ts` |
| 22 | Closer | 9102 | `OTHER` | Prediction Market | 205,660 | 0.54% | `dune_sql` | `direct` | no | `dexs/closer/index.ts` |
| 23 | Jupiter YOLO | 9151 | `PERPS` | Derivatives | 202,489 | 0.53% | `allium_sql` | `rewrite` | no | `dexs/jupiter-yolo.ts` |
| 24 | Meteora DAMM V2 | 6288 | `DEX` | Dexs | 169,807 | 0.45% | `protocol_api` | `no` | no | `dexs/meteora-damm-v2/index.ts` |
| 25 | Binance Staked SOL | 5135 | `STAKING` | Liquid Staking | 160,838 | 0.42% | `dune_sql` | `direct` | no | `factory/solLst.ts` |
| 26 | Sanctum Validator LSTs | 4371 | `STAKING` | Liquid Staking | 154,735 | 0.41% | `dune_sql` | `direct` | no | `fees/sanctum-validator-lsts/index.ts` |
| 27 | Jito DAO | 6571 | `OTHER` | DAO Service Provider | 145,920 | 0.39% | `dune_sql` | `direct` | yes | `fees/jito/index.ts` |
| 28 | Render Network BME | 7966 | `OTHER` | DePIN | 131,601 | 0.35% | `allium_sql` | `rewrite` | no | `fees/render-network.ts` |
| 29 | Trojan | 4293 | `APPS` | Telegram Bot | 124,254 | 0.33% | `dune_sql` | `direct` | yes | `fees/primordium.ts` |
| 30 | Nullmask | 8884 | `OTHER` | Privacy | 120,201 | 0.32% | `allium_sql` | `rewrite` | no | `fees/nullmask/index.ts` |
| 31 | Beezie | 6075 | `CARDS` | Physical TCG | 118,797 | 0.31% | `mixed` | `rewrite` | no | `fees/beezie.ts` |
| 32 | MetaMask Wallet | 3031 | `APPS` | Wallets | 109,690 | 0.29% | `allium_sql` | `rewrite` | no | `fees/metamask.ts` |
| 33 | LaunchLab | 6074 | `LAUNCH` | Launchpad | 105,129 | 0.28% | `dune_sql` | `direct` | no | `fees/launchlab/index.ts` |
| 34 | Jupiter Native Staking | 9358 | `STAKING` | Staking Pool | 91,482 | 0.24% | `derived` | `no` | no | `fees/jupiter-native-staking.ts` |
| 35 | Exponent Yield Exchange | 5722 | `OTHER` | Yield | 89,531 | 0.24% | `mixed` | `hard` | no | `fees/exponent/index.ts` |
| 36 | Fluid Lending | 4167 | `LENDING` | Lending | 85,115 | 0.22% | `derived` | `direct` | no | `fees/fluid/index.ts` |
| 37 | Jupiter Lend | 6600 | `LENDING` | Lending | 85,115 | 0.22% | `dune_sql` | `direct` | no | `fees/jupiter-lend/index.ts` |
| 38 | Jupiterz | 7668 | `DEX` | Dexs | 80,994 | 0.21% | `derived` | `no` | no | `fees/jupiterz.ts` |
| 39 | Photon | 4981 | `APPS` | Trading App | 56,639 | 0.15% | `allium_sql` | `rewrite` | no | `fees/photon.ts` |
| 40 | Marinade Native | 3672 | `STAKING` | Staking Pool | 55,817 | 0.15% | `protocol_api` | `no` | no | `fees/marinade-native/index.ts` |
| 41 | GODL protocol | 7024 | `MINING` | Gamified Mining | 55,044 | 0.15% | `dune_sql` | `direct` | no | `fees/godl/index.ts` |
| 42 | Loan Meme | 8866 | `LENDING` | Lending | 53,410 | 0.14% | `protocol_api` | `no` | yes | `fees/loan-meme.ts` |
| 43 | Futarchy AMM | 7051 | `DEX` | Dexs | 52,524 | 0.14% | `dune_sql` | `direct` | no | `fees/futarchy-amm/index.ts` |
| 44 | Meteora Dynamic Bonding Curve | 6290 | `LAUNCH` | Launchpad | 48,782 | 0.13% | `mixed` | `direct` | no | `dexs/meteora-dbc/index.ts` |
| 45 | Jupiter Staked SOL | 4996 | `STAKING` | Liquid Staking | 46,873 | 0.12% | `dune_sql` | `direct` | no | `fees/jupiter-staked-sol/index.ts` |
| 46 | Relay | 8916 | `OTHER` | Cross Chain Bridge | 45,801 | 0.12% | `protocol_api` | `no` | no | `fees/relay.ts` |
| 47 | Metaplex | 4959 | `LAUNCH` | Launchpad | 44,436 | 0.12% | `third_party_api` | `no` | no | `fees/metaplex.ts` |
| 48 | OnRe | 6432 | `OTHER` | RWA | 44,135 | 0.12% | `mixed` | `rewrite` | no | `fees/onre/index.ts` |
| 49 | Helius Staked SOL | 4995 | `STAKING` | Liquid Staking | 42,893 | 0.11% | `dune_sql` | `direct` | no | `factory/solLst.ts` |
| 50 | Bloom Trading Bot | 5806 | `APPS` | Telegram Bot | 42,793 | 0.11% | `dune_sql` | `direct` | yes | `fees/bloom.ts` |
| 51 | Sat Rush | 8382 | `MINING` | Gamified Mining | 42,695 | 0.11% | `allium_sql` | `rewrite` | no | `fees/satrush/index.ts` |
| 52 | Hylo Protocol | 6493 | `OTHER` | Dual-Token Stablecoin | 41,643 | 0.11% | `protocol_api` | `direct` | no | `fees/hylo-protocol/index.ts` |
| 53 | Marinade Liquid Staking | 484 | `STAKING` | Liquid Staking | 37,577 | 0.10% | `protocol_api` | `no` | no | `fees/marinade-liquid-staking/index.ts` |
| 54 | Maestro | 3019 | `APPS` | Telegram Bot | 35,941 | 0.09% | `allium_sql` | `rewrite` | yes | `fees/maestro.ts` |
| 55 | Streamflow | 2608 | `OTHER` | Payments | 34,395 | 0.09% | `protocol_api` | `no` | no | `fees/streamflow/index.ts` |
| 56 | Mayan DEX Aggregator | 5925 | `DEX` | DEX Aggregator | 34,332 | 0.09% | `protocol_api` | `no` | no | `fees/mayan.ts` |
| 57 | JupUSD | 7217 | `OTHER` | Basis Trading | 33,374 | 0.09% | `derived` | `no` | yes | `fees/jupusd.ts` |
| 58 | bloXroute | 4695 | `OTHER` | MEV | 33,000 | 0.09% | `dune_sql` | `direct` | yes | `fees/blocxroute.ts` |
| 59 | BlackRock BUIDL | 4853 | `OTHER` | RWA | 30,727 | 0.08% | `allium_sql` | `rewrite` | no | `fees/securitize/index.ts` |
| 60 | Rapid Launch | 8550 | `LAUNCH` | Launchpad | 27,541 | 0.07% | `allium_sql` | `rewrite` | no | `fees/rapid-launch.ts` |
| 61 | Jupiter DCA | 5841 | `OTHER` | DCA Tools | 26,451 | 0.07% | `mixed` | `no` | no | `fees/jupiter-dca.ts` |
| 62 | Bybit Staked SOL | 5179 | `STAKING` | Liquid Staking | 26,313 | 0.07% | `dune_sql` | `direct` | no | `factory/solLst.ts` |
| 63 | HumidiFi | 6554 | `DEX` | Dexs | 25,493 | 0.07% | `dune_sql` | `direct` | yes | `fees/humidifi.ts` |
| 64 | Privacy Cash | 6642 | `OTHER` | Privacy | 22,540 | 0.06% | `dune_sql` | `direct` | no | `fees/privacy-cash/index.ts` |
| 65 | Tree News | 6515 | `OTHER` | SoFi | 22,349 | 0.06% | `dune_sql` | `direct` | no | `fees/tree-news/index.ts` |
| 66 | Securitize Tokenized AAA CLO Fund | 7196 | `OTHER` | RWA | 20,657 | 0.05% | `mixed` | `hard` | no | `fees/stac-clo/index.ts` |
| 67 | Marinade Select | 6275 | `STAKING` | Staking Pool | 19,656 | 0.05% | `protocol_api` | `no` | no | `fees/marinade-select/index.ts` |
| 68 | Anoncoin | 7706 | `LAUNCH` | Launchpad | 18,792 | 0.05% | `dune_sql` | `direct` | no | `fees/anoncoin/index.ts` |
| 69 | Helio | 5007 | `OTHER` | Payments | 17,254 | 0.05% | `allium_sql` | `rewrite` | no | `fees/helio.ts` |
| 70 | Sanctum Reserve | 3388 | `OTHER` | Yield | 16,561 | 0.04% | `dune_sql` | `direct` | no | `fees/sanctum/index.ts` |
| 71 | Imperial | 9300 | `PERPS` | Derivatives | 16,499 | 0.04% | `dune_sql` | `direct` | no | `dexs/imperial/index.ts` |
| 72 | Jupiter Limit | 7561 | `DEX` | DEX Aggregator | 16,276 | 0.04% | `mixed` | `no` | no | `fees/jupiter-limit.ts` |
| 73 | deBridge | 1462 | `OTHER` | Bridge | 15,479 | 0.04% | `protocol_api` | `no` | no | `fees/dln/index.ts` |
| 74 | Sentora Curator | 6807 | `LENDING` | Risk Curators | 14,705 | 0.04% | `mixed` | `no` | no | `fees/sentora.ts` |
| 75 | Save | 458 | `LENDING` | Lending | 14,384 | 0.04% | `protocol_api` | `no` | no | `fees/solend.ts` |
| 76 | Sanctum Infinity | 4368 | `DEX` | Dexs | 13,926 | 0.04% | `dune_sql` | `direct` | no | `fees/sanctum-infinity/index.ts` |
| 77 | GeckoTerminal | 6724 | `APPS` | Interface | 13,034 | 0.03% | `allium_sql` | `rewrite` | no | `fees/geckoterminal.ts` |
| 78 | PagCrypto | 7428 | `OTHER` | Payments | 12,716 | 0.03% | `allium_sql` | `rewrite` | no | `fees/pagcrypto/index.ts` |
| 79 | Manifest Trade | 5349 | `DEX` | Dexs | 10,397 | 0.03% | `allium_sql` | `rewrite` | no | `fees/manifest-trade/index.ts` |
| 80 | CardsIQ | 9532 | `CARDS` | Physical TCG | 9,969 | 0.03% | `allium_sql` | `rewrite` | no | `dexs/cardsiq/index.ts` |
| 81 | Forward Industries SOL | 7160 | `STAKING` | Liquid Staking | 9,749 | 0.03% | `dune_sql` | `direct` | no | `factory/solLst.ts` |
| 82 | Drift Staked SOL | 5046 | `STAKING` | Liquid Staking | 9,187 | 0.02% | `dune_sql` | `direct` | no | `factory/solLst.ts` |
| 83 | Kamino Liquidity | 2062 | `LENDING` | Liquidity Manager | 8,500 | 0.02% | `third_party_api` | `no` | yes | `fees/kamino-liquidity/index.ts` |
| 84 | Smithii | 6349 | `LAUNCH` | Launchpad | 8,303 | 0.02% | `allium_sql` | `rewrite` | no | `fees/smithii/index.ts` |
| 85 | HawkFi | 2511 | `LENDING` | Liquidity Manager | 7,917 | 0.02% | `allium_sql` | `rewrite` | no | `fees/hawkfi.ts` |
| 86 | BONKbot | 4227 | `APPS` | Telegram Bot | 7,912 | 0.02% | `dune_sql` | `direct` | yes | `fees/bonk-bot/index.ts` |
| 87 | Ave.ai | 7626 | `APPS` | Trading App | 7,831 | 0.02% | `dune_sql` | `direct` | no | `fees/aveai/index.ts` |
| 88 | Circle CCTP | 7714 | `OTHER` | Bridge | 7,780 | 0.02% | `dune_sql` | `direct` | no | `fees/cctp/index.ts` |
| 89 | Byreal | 6368 | `DEX` | Dexs | 7,462 | 0.02% | `protocol_api` | `no` | no | `dexs/byreal/index.ts` |
| 90 | Definitive | 4257 | `DEX` | DEX Aggregator | 7,436 | 0.02% | `allium_sql` | `rewrite` | no | `fees/definitive.ts` |
| 91 | DEXTools | 5006 | `APPS` | Coins Tracker | 7,333 | 0.02% | `allium_sql` | `rewrite` | no | `fees/dextools.ts` |
| 92 | Jupiter Offerbook | 8076 | `LENDING` | Lending | 7,192 | 0.02% | `mixed` | `no` | yes | `fees/jupiter-offerbook/index.ts` |
| 93 | Phase Delegation | 8520 | `STAKING` | Liquid Staking | 7,112 | 0.02% | `dune_sql` | `direct` | no | `factory/solLst.ts` |
| 94 | Raflux | 9091 | `CARDS` | Physical TCG | 6,880 | 0.02% | `allium_sql` | `rewrite` | yes | `dexs/raflux/index.ts` |
| 95 | Neutral Trade | 5548 | `OTHER` | Onchain Capital Allocator | 6,622 | 0.02% | `onchain_rpc` | `hard` | no | `fees/neutral-trade/index.ts` |
| 96 | BlazeStake | 2931 | `STAKING` | Liquid Staking | 6,364 | 0.02% | `dune_sql` | `direct` | no | `factory/solLst.ts` |
| 97 | Meteora DAMM V1 | 385 | `DEX` | Dexs | 6,345 | 0.02% | `protocol_api` | `no` | no | `dexs/meteora/index.ts` |
| 98 | PancakeSwap AMM V3 | 2769 | `DEX` | Dexs | 5,410 | 0.01% | `mixed` | `rewrite` | no | `dexs/pancakeswap-v3.ts` |
| 36 | Fluid Lending | 4167 | `direct` | reads a protocol-maintained view; the decoded-table version is accrued interest, with no transaction behind it |
| 37 | Jupiter Lend | 6600 | `direct` | same as Fluid Lending |
| 99 | Jupiter Developer Platform | 9360 | `OTHER` | Developer Tools | 5,405 | 0.01% | `protocol_api` | `no` | no | `fees/jupiter-developer-platform.ts` |
| 100 | copyfomo | 8664 | `APPS` | Telegram Bot | 5,401 | 0.01% | `dune_sql` | `direct` | yes | `fees/copyfomo.ts` |

## Excluded from the initial universe

The proposed initial universe was the 66 snapshot protocols classified `direct` or `rewrite` that fit a sector. 59 are in `registry/protocols.json`. The other 41 are excluded: 27 classified `no`, 3 classified `hard`, 4 that fit no sector, and 7 without a transaction-backed measure of revenue (Fluid Lending, Jupiter Lend, Futarchy AMM, OnRe, BlackRock BUIDL, PancakeSwap AMM V3, HumidiFi). Reasons for `no` and `hard` are taken from the per-protocol notes below; a protocol can be added later when a query over chain data exists.

| # | Protocol | DefiLlama id | Class | Reason |
|---|---|---|---|---|
| 12 | GMX Solana | 7297 | `no` | The code depends on the protocol's Subsquid API for USD fee totals |
| 15 | Raydium AMM | 214 | `no` | Number comes entirely from the protocol API's 24h pool stats with assumed split rates |
| 16 | Jupiter Aggregator | 2141 | `no` | Since 2026-01-01 the figure is read from Jupiter's stats API |
| 19 | Orca DEX | 283 | `no` | Everything comes from the protocol's 24h stats API |
| 21 | Kamino Lend | 3770 | `no` | Depends wholly on a third-party API |
| 24 | Meteora DAMM V2 | 6288 | `no` | Reads only the protocol's 24h pool API |
| 34 | Jupiter Native Staking | 9358 | `no` | Reads only a protocol-run API |
| 35 | Exponent Yield Exchange | 5722 | `hard` | The fee-wallet set is discovered at run time from a protocol API plus RPC account-state reads at fixed offsets |
| 38 | Jupiterz | 7668 | `no` | Reads only a protocol-run API, and the market-maker fee component is settled offchain |
| 40 | Marinade Native | 3672 | `no` | Reads only a protocol-run API endpoint built for DefiLlama |
| 42 | Loan Meme | 8866 | `no` | All numbers come from the protocol API |
| 46 | Relay | 8916 | `no` | Platform fee per request exists only in Relay's keyed API |
| 47 | Metaplex | 4959 | `no` | Live code reads a keyed third-party result |
| 53 | Marinade Liquid Staking | 484 | `no` | The adapter contains no on-chain logic |
| 55 | Streamflow | 2608 | `no` | Protocol-run API only |
| 56 | Mayan DEX Aggregator | 5925 | `no` | Depends on the protocol API's USD volume and an assumed flat rate |
| 57 | JupUSD | 7217 | `no` | Protocol API passthrough |
| 61 | Jupiter DCA | 5841 | `no` | Since 2026-01-01 the figure is a protocol API passthrough that includes DCA v2 keeper-settled fees not otherwise computed in the repo |
| 65 | Tree News | 6515 | `direct` | fits no sector |
| 66 | Securitize Tokenized AAA CLO Fund | 7196 | `hard` | Supply can be rebuilt from Solana mints/burns, but the NAV is contract state of an Ethereum oracle read by eth_call, which would need the feed's update events or traces decoded on Dune |
| 67 | Marinade Select | 6275 | `no` | No on-chain logic in the adapter |
| 69 | Helio | 5007 | `rewrite` | fits no sector |
| 72 | Jupiter Limit | 7561 | `no` | For every day from 2026-01-01 the number is Jupiter's API value |
| 73 | deBridge | 1462 | `no` | Revenue is taken from deBridge's API in USD |
| 74 | Sentora Curator | 6807 | `no` | Solana revenue is computed from Kamino's and Sentora's APIs (cumulative interest and fee settings), not from on-chain transfers or events |
| 75 | Save | 458 | `no` | All numbers come from api.solend.fi |
| 78 | PagCrypto | 7428 | `rewrite` | fits no sector |
| 83 | Kamino Liquidity | 2062 | `no` | The number is a pre-computed third-party API field |
| 88 | Circle CCTP | 7714 | `direct` | fits no sector |
| 89 | Byreal | 6368 | `no` | The adapter only reads the protocol API's rolling 24h fee total |
| 92 | Jupiter Offerbook | 8076 | `no` | Since 2026-06-03 the number is Jupiter's API net revenue, and the code notes the decoded Dune event tables stopped covering the program after the 2026-08-06 upgrade |
| 95 | Neutral Trade | 5548 | `hard` | Needs point-in-time account state of bundle and oracle accounts plus deltas against a previous snapshot |
| 97 | Meteora DAMM V1 | 385 | `no` | The adapter reads Meteora's API snapshot of per-pool fees |
| 36 | Fluid Lending | 4167 | `direct` | reads a protocol-maintained view; the decoded-table version is accrued interest, with no transaction behind it |
| 37 | Jupiter Lend | 6600 | `direct` | same as Fluid Lending |
| 43 | Futarchy AMM | 7051 | `direct` | adapter revenue is a model (supply, volume or redemption times a rate), with no transaction behind it |
| 48 | OnRe | 6432 | `rewrite` | adapter revenue is a model (supply, volume or redemption times a rate), with no transaction behind it |
| 59 | BlackRock BUIDL | 4853 | `rewrite` | adapter revenue is a model (supply, volume or redemption times a rate), with no transaction behind it |
| 63 | HumidiFi | 6554 | `direct` | adapter revenue is the net token flow of a market maker, negative on five of seven days from 2026-11-23 to 29, and not a fee; its former rule is public Dune query 9232046 |
| 98 | PancakeSwap AMM V3 | 2769 | `rewrite` | adapter revenue is a model (supply, volume or redemption times a rate), with no transaction behind it |
| 99 | Jupiter Developer Platform | 9360 | `no` | Protocol API figure that includes card and enterprise payments which never touch the chain |

### Sector `RWA`

`RWA` is not a sector. Its two protocols, OnRe and BlackRock BUIDL, measured revenue as supply times a rate with no transaction behind it and have no rule, so the sector would be a permanent zero in the print. The set is eleven sectors; `RWA` can be appended when a protocol with transaction-backed revenue exists.

## Per-protocol notes

### 1. pump.fun

- **Identity:** DefiLlama id `4449`, slug `pump.fun`, parent `parent#pump`, sector `LAUNCH`, share 33.25%.
- **Methodology text (Revenue):** Pump's slice of the bonding-curve trade fee plus graduation fees, Mayhem-mode fees and the website app fee.
- **Revenue in code:** dailyRevenue = SUM(fee) of bonding-curve TradeEvent (pump's slice, 0.95%) + all token inflows to the Mayhem fee wallet GesfTA3X... + app fee (0.45%): SOL/USDC inflows to 2 platform fee wallets in txs that have a dex_solana.trades row or run the order program, excluding mobile-app txs. Creator fee and cashback are not revenue.
- **Revenue against fees:** Revenue = fees minus creator fee and cashback slices. ProtocolRevenue = pump slice x era ratio (0.5 from 2026-04-28) + Mayhem + app fee. HoldersRevenue = PUMP bought by 7 buyback wallets, reported separately and not part of dailyRevenue.
- **Data source:** `mixed`. Dune: pumpdotfun_solana.pump_evt_tradeevent (SUM(fee) per quote_mint); Dune: tokens_solana.transfers joined to dex_solana.trades for the app fee; Allium: solana.assets.transfers for Mayhem fee wallet inflows and PUMP buybacks. Days before 2025-11-05 use solana.account_activity wallet inflows.
- **Off-chain inputs:** Hand-maintained wallet lists (2 platform fee wallets, 1 Mayhem wallet), era constants. No protocol API in the live path (fees.pump.fun call is commented out).
- **Heuristics:** App fee counts only inflows not signed by a fee wallet and tied to a trade tx. Mayhem leg has no mint filter. Graduation fees are counted only on the pre-2025-11-05 path (TODO in code).
- **Negative revenue possible:** false for dailyRevenue (sums of fees); adapter sets allowNegativeValue: true
- **Dune port:** `direct`. Two of three legs are already Dune SQL on decoded events; the Mayhem leg is a one-wallet inflow to rewrite from Allium.
- **Text against code:** yes
- **Code:** fees/pumpdotfun.ts:214-236, 306-345, 138-176. Confidence: high

### 2. PumpSwap

- **Identity:** DefiLlama id `5936`, slug `pumpswap`, parent `parent#pump`, sector `DEX`, share 8.31%.
- **Methodology text (Revenue):** Revenue kept by the protocol, which is the 0.05% protocol fee from each trade
- **Revenue in code:** dailyRevenue = SUM(protocol_fee) of buy and sell events, grouped by the pool's quote mint. LP fee and coin creator fee are supply side.
- **Revenue against fees:** Revenue = protocol fee only (0.05% of 0.30% total). ProtocolRevenue = Revenue. HoldersRevenue = 0.
- **Data source:** `dune_sql`. pumpdotfun_solana.pump_amm_evt_buyevent, pump_amm_evt_sellevent, pump_amm_evt_createpoolevent
- **Off-chain inputs:** Token prices from DefiLlama for each quote mint.
- **Heuristics:** LIMIT 10000 quote mints by trade count; a quote mint without a price adds nothing.
- **Negative revenue possible:** false, sum of event fees
- **Dune port:** `direct`. Single Dune query on decoded events.
- **Text against code:** yes
- **Code:** fees/pump-swap/index.ts:20-104. Confidence: high

### 3. Axiom

- **Identity:** DefiLlama id `6049`, slug `axiom`, parent `parent#axiom`, sector `APPS`, share 7.15%.
- **Methodology text (Revenue):** Revenue is fees retained by Axiom after deducting referral and cashback payouts.
- **Revenue in code:** dailyRevenue = positive SOL balance changes of 20 fee wallets in txs that include router program FLASHX8D..., minus SOL sent by 2 cashback wallets to non-Axiom accounts.
- **Revenue against fees:** Fees = fee wallet inflow + referral vault payouts. Revenue = fee wallet inflow - cashback. ProtocolRevenue = Revenue.
- **Data source:** `dune_sql`. solana.account_activity (fee wallet balance changes), solana.transactions (router and referral vault txs), system_program_solana.system_program_call_Transfer (cashback)
- **Off-chain inputs:** Hand-maintained lists: 20 fee wallets, 2 cashback wallets, router and vault program ids.
- **Heuristics:** Only txs touching the router count (97.9% of fee-paying txs per code comment). SOL only.
- **Negative revenue possible:** true, inflow minus cashback of the same day
- **Dune port:** `direct`. Single Dune query; scans solana.transactions, which is expensive.
- **Text against code:** yes
- **Code:** fees/axiom.ts:166-252. Confidence: high

### 4. Collector Crypt

- **Identity:** DefiLlama id `6675`, slug `collector-crypt`, parent `None`, sector `CARDS`, share 6.70%.
- **Methodology text (Revenue):** Gacha card pack sales and marketplace royalties net of gacha pack buybacks, plus the LP fees the treasury claims from the CARDS/USDC pool, all kept by the protocol.
- **Revenue in code:** dailyRevenue = dailyFees = USDC inflows from non-team addresses to 2 gacha sink wallets + USDC inflows to the fiat-rail wallet 96DULv1... + all USDC inflows to royalty wallet DQPERZ9... - USDC paid out by the gacha sinks to non-team addresses (pack buybacks) + LP fees claimed by the treasury (USDC and CARDS).
- **Revenue against fees:** Revenue equals Fees. ProtocolRevenue subtracts CARDS buybacks. Card procurement, grading and vaulting costs are off-chain and not deducted.
- **Data source:** `allium_sql`. Allium solana.assets.transfers, solana.raw.instructions and inner_instructions (Raydium CLMM fee claims)
- **Off-chain inputs:** 28 hand-maintained team addresses. Fiat-rail wallet receives bundled top-ups for card sales that settle off-chain.
- **Heuristics:** No price-tier filter: every non-team USDC inflow is treated as a pack sale. LP leg counts only fee-only claims (liquidity argument = 0).
- **Negative revenue possible:** true, sales minus buybacks; allowNegativeValue: true
- **Dune port:** `rewrite`. Logic is USDC transfers between listed wallets; Allium tables map to tokens_solana.transfers and solana.instruction_calls.
- **Text against code:** yes
- **Code:** fees/collector-crypt/index.ts:128-267. Confidence: high

### 5. fomo Wallet

- **Identity:** DefiLlama id `6922`, slug `fomo-wallet`, parent `parent#fomo`, sector `APPS`, share 5.40%.
- **Methodology text (Revenue):** FOMO's share of trading fees: USDC collected on native Solana swaps plus Relay platform fees. Referral fees are excluded.
- **Revenue in code:** Solana dailyRevenue = USDC received by one fee wallet + platform_fees of Relay rows that FOMO could not attribute to a chain (network_id null).
- **Revenue against fees:** Fees = Revenue + referral_fees of the Relay rows. ProtocolRevenue = Revenue.
- **Data source:** `mixed`. Allium solana.assets.transfers (USDC inflows to R4rNJHaff...) + Dune table dune.tryfomo.fomo_relay_fees_by_chain uploaded by the protocol (rows with null network_id)
- **Off-chain inputs:** Protocol-uploaded Dune table for the Relay part; not chain-derived.
- **Heuristics:** USDC only; no sender filter on the wallet inflow.
- **Negative revenue possible:** false, sums of inflows
- **Dune port:** `rewrite`. The wallet inflow ports to tokens_solana.transfers; the Relay part is protocol-reported and cannot be checked against the chain.
- **Text against code:** yes
- **Code:** fees/fomo/index.ts:61-88. Confidence: medium: share of the two legs not measured; the table was not found in the Dune catalog search

### 6. Phantom Wallet

- **Identity:** DefiLlama id `5398`, slug `phantom-wallet`, parent `parent#phantom`, sector `APPS`, share 4.40%.
- **Methodology text (Revenue):** Fees collected by Phantom.
- **Revenue in code:** Solana dailyRevenue = all tokens received by 8 fee wallets, excluding txs signed by the fee wallets and 3 blacklisted mints.
- **Revenue against fees:** Revenue = Fees = ProtocolRevenue.
- **Data source:** `allium_sql`. Allium solana.assets.transfers via getSolanaReceived
- **Off-chain inputs:** 8 hand-maintained wallets, 3 blacklisted mints, DefiLlama prices for every received token.
- **Heuristics:** No mint allowlist: any priced token counts.
- **Negative revenue possible:** false, inflows only
- **Dune port:** `rewrite`. Wallet-inflow helper; a Dune variant of the same helper exists in helpers/token.ts.
- **Text against code:** yes
- **Code:** fees/phantom.ts:6-43, helpers/token.ts:463-572. Confidence: high

### 7. Jupiter Perpetual Exchange

- **Identity:** DefiLlama id `4077`, slug `jupiter-perpetual-exchange`, parent `parent#jupiter`, sector `PERPS`, share 4.16%.
- **Methodology text (Revenue):** 25% of all fees, sent to Jupiter.
- **Revenue in code:** dailyRevenue = 0.25 x dailyFees, where fees = JLP mint/burn, swap, open, close, liquidation, borrow and price impact fees + staking rewards on pool SOL + JLP Loans interest.
- **Revenue against fees:** Revenue = 25% of fees (constant in code). ProtocolRevenue = half of that from the JUP buyback start. HoldersRevenue = 0 here.
- **Data source:** `dune_sql`. jupiter_solana.perpetuals_evt_* decoded events and solana.instruction_calls with byte offsets (helpers/queries/jupiter-perpetual.sql)
- **Off-chain inputs:** The 25% share is a constant, not a measured transfer. Fee amounts are USD values taken from program events.
- **Heuristics:** Swap fees above $100k per event are zeroed. Fetch fails if no USDC custody withdrawFees2 event exists for the day.
- **Negative revenue possible:** false
- **Dune port:** `direct`. SQL file in the repo runs on Dune as is.
- **Text against code:** yes
- **Code:** fees/jupiter-perpetual/index.ts:6-88, helpers/queries/jupiter-perpetual.sql. Confidence: high

### 8. ORE Protocol

- **Identity:** DefiLlama id `6893`, slug `ore-protocol`, parent `None`, sector `MINING`, share 3.21%.
- **Methodology text (Revenue):** All ORE fees are revenue.
- **Revenue in code:** dailyRevenue = sum of positive SOL balance changes of wallet 45db2FSR4m... in successful txs.
- **Revenue against fees:** Revenue = Fees. ProtocolRevenue = 1%, HoldersRevenue = 99% (constants).
- **Data source:** `dune_sql`. solana.account_activity
- **Off-chain inputs:** One wallet address.
- **Heuristics:** none
- **Negative revenue possible:** false
- **Dune port:** `direct`. One short Dune query.
- **Text against code:** partial: the text says ORE tokens collected, the code counts SOL inflows
- **Code:** fees/ore/index.ts:6-37. Confidence: high

### 9. DEX Screener

- **Identity:** DefiLlama id `4990`, slug `dex-screener`, parent `None`, sector `APPS`, share 2.44%.
- **Methodology text (Revenue):** All fees collected by Dexscreener.
- **Revenue in code:** Solana dailyRevenue = USDC and SOL received by 3 payment wallets.
- **Revenue against fees:** Revenue = Fees = ProtocolRevenue.
- **Data source:** `allium_sql`. Allium solana.assets.transfers via getSolanaReceived
- **Off-chain inputs:** 3 hand-maintained wallets. Card payments are outside the Solana figure.
- **Heuristics:** Mint allowlist USDC and SOL; no sender filter.
- **Negative revenue possible:** false
- **Dune port:** `rewrite`. Wallet-inflow helper.
- **Text against code:** yes
- **Code:** fees/dexscreener.ts:8-24. Confidence: high

### 10. pump.fun Mobile App

- **Identity:** DefiLlama id `8404`, slug `pump.fun-mobile-app`, parent `parent#pump`, sector `APPS`, share 2.37%.
- **Methodology text (Revenue):** 0.45% app fee paid on pump.fun mobile app trades, kept by pump.fun.
- **Revenue in code:** dailyRevenue = SOL/USDC inflows to the 2 pump.fun platform fee wallets in trade txs whose trade_source is the mobile app program 6Vo3245e....
- **Revenue against fees:** Revenue = Fees = ProtocolRevenue.
- **Data source:** `dune_sql`. tokens_solana.transfers joined to dex_solana.trades (queryAppFees in fees/pumpdotfun.ts)
- **Off-chain inputs:** 2 wallets and 1 program id. Referrer share is not deducted.
- **Heuristics:** Inflows signed by a fee wallet are excluded.
- **Negative revenue possible:** false
- **Dune port:** `direct`. Same Dune query as the pump.fun app-fee leg.
- **Text against code:** yes
- **Code:** fees/pumpfun-app.ts:10-15, fees/pumpdotfun.ts:138-166. Confidence: high

### 11. GMGN

- **Identity:** DefiLlama id `5408`, slug `gmgn`, parent `None`, sector `APPS`, share 2.10%.
- **Methodology text (Revenue):** Trading fees retained by GMGN after referral commissions. Solana referral is measured on-chain; EVM referral is estimated at the measured Solana referral rate (~16% of fees).
- **Revenue in code:** Per token: dailyRevenue SOL = feeSol - refSol, dailyRevenue USDC = feeUsdc - refStable. Fees are positive native-SOL balance changes plus USDC transfers into 9 hardcoded SOLANA_FEE_WALLETS; referral is outflows from 3 hardcoded SOLANA_REFERRAL_WALLETS in SOL and in 3 stables (USDC, USDT, USD1, all booked as USDC).
- **Revenue against fees:** Revenue = fees minus referral payouts (dailySupplySideRevenue). dailyProtocolRevenue = dailyRevenue. No holders revenue.
- **Data source:** `dune_sql`. Solana leg of one multi-chain Dune query: solana.account_activity (native SOL balance_change > 0 on fee wallets), tokens_solana.transfers (USDC inflows to fee wallets; USDC/USDT/USD1 outflows from referral wallets), tokens_solana.sol_transfers (SOL outflows from referral wallets) joined to prices.usd_daily for the size cap. Days with startOfDay <= 1782345600 (2026-06-25) are read from stored results of saved Dune query 7819191 instead of the live SQL.
- **Off-chain inputs:** Hand-maintained wallet lists (9 fee wallets, 3 referral wallets, 1 extra internal funding wallet BCNsHAH2887uUF4gdZsph28oNYbgpjgrtVk7Fi7yN67t); REFERRAL_MAX_USD = 150000; history before 2026-06-25 depends on stored results of saved query 7819191 (said to mirror the live SQL, not verifiable from the repo); SOL and USDC priced by DefiLlama. EVM_REFERRAL_RATE = 0.16 applies to EVM only.
- **Heuristics:** Only balance_change > 0 and tx_success on fee wallets; USDC is the only SPL token counted as fee; referral outflows exclude recipients in SOLANA_REFERRAL_INTERNAL (the 3 referral wallets + funding wallet) and any single transfer worth >= $150k (SOL valued at daily price; kept when price is NULL).
- **Negative revenue possible:** true - fees minus referral outflows per token; adapter sets allowNegativeValue: true and comments that a per-token leg can go negative
- **Dune port:** `direct`. The Solana leg is already DuneSQL over public spellbook/raw tables; drop the EVM CTE and the TIME_RANGE macro.
- **Text against code:** yes
- **Code:** fees/gmgnai.ts:58-68 (fee wallets), 94-112 (referral wallets, internal list, cap), 139-175 (Solana SQL), 216-227 (revenue), 185-196 (cache cutoff). Confidence: high

### 12. GMX Solana

- **Identity:** DefiLlama id `7297`, slug `gmx-solana`, parent `parent#gmx`, sector `PERPS`, share 1.94%.
- **Methodology text (Revenue):** 99% of all collected fees since 28 September 2026 (GT Buyback Season 2), 25% from 16 January 2026, 70% before.
- **Revenue in code:** dailyRevenue = (tradeFees + swapFees)/1e20 times a date-dependent constant: 0.7 before '2026-01-16', 0.25 from '2026-01-16' until '2026-09-28', 0.99 from season2Start = '2026-09-28'.
- **Revenue against fees:** Fixed share of fees by date (70% / 25% / 99%); the remainder is dailySupplySideRevenue. dailyHoldersRevenue = GT buyback: hardcoded USD amounts on 2025-03-14 (11349.96) and 2025-03-15 (23522.82), 0.36 of fees from 2025-03-16 to 2026-01-15, 0 until 2026-09-28, then min(buybackAmount * mintingCost / 1e20, 0.99 * fees). dailyProtocolRevenue = revenue minus holders.
- **Data source:** `subgraph`. Subsquid GraphQL indexer https://gmx-solana-sqd.squids.live/gmx-solana-base:prod/api/graphql - entities feesRecordDailies (tradeFees, swapFees, USD with 20 decimals), gtBuybacks (buybackAmount by gtExchangeVault PDA) and gtGlobalHistories (mintingCost). No RPC read; the GT exchange vault address is only derived locally as a PDA of store program Gmso1uvJnLbawvw7yezdfCDcPydwW2s2iqG3w6MDucLo.
- **Off-chain inputs:** Protocol-run indexer API (fees already in USD, priced by the squid); hardcoded split constants and dates; two hardcoded launch-day buyback amounts 'confirmed by the GMX team'.
- **Heuristics:** none (throws if the day has no feesRecordDailies row or, in season 2, if the day's GT buyback is not confirmed yet)
- **Negative revenue possible:** false - revenue is a positive share of fees; protocol revenue is floored via Math.min on the buyback (only the two hardcoded launch days could go negative on protocol revenue)
- **Dune port:** `no`. The code depends on the protocol's Subsquid API for USD fee totals; an on-chain recompute would need decoding and pricing GMX-Solana store program events, and the repo gives no decoding for them.
- **Text against code:** yes
- **Code:** fees/gmx-sol.ts:47-56 (dates), 57-66 (query), 77-118 (splits), 22-42 (season 2 buyback). Confidence: high

### 13. Terminal

- **Identity:** DefiLlama id `7768`, slug `terminal`, parent `parent#pump`, sector `APPS`, share 1.75%.
- **Methodology text (Revenue):** Trading terminal fees retained by Pump.fun after cashback/referral payouts.
- **Revenue in code:** dailyRevenue = tradingFees - cashbackPayouts, in SOL lamports. tradingFees = sum of positive balance_change on mainFeeWallet 'J5XGHmzrRmnYWbmw45DbYkdZAU2bwERFZ11qCDXPvFB5' and feeCashbackWallet 'DoAsxPQgiyAxyaJNvpAAUb2ups6rbJRdYrCPyWxwRxBb', excluding cashback-wallet inflows in txs where the main wallet's balance fell. cashbackPayouts = sum of all negative balance changes of the cashback wallet.
- **Revenue against fees:** Fees minus payouts. dailyProtocolRevenue = dailyRevenue; dailySupplySideRevenue = cashbackPayouts. No holders revenue (buyback explicitly not subtracted).
- **Data source:** `dune_sql`. Solana: solana.account_activity only (native SOL balance changes of 2 wallets). Days with startOfDay <= 1782172800 (2026-06-23) come from stored results of saved Dune query 7788861 (columns fee_lamports, cashback_payout_lamports). EVM chains use an indexer helper and are out of scope.
- **Off-chain inputs:** 2 hardcoded wallets; stored results of saved query 7788861 for history up to 2026-06-23 (its SQL is not in the repo); SOL price from DefiLlama. File header says methodology changes need approval because a Trueo market depends on this data.
- **Heuristics:** tx_success only; inter-wallet top-ups (main wallet down and cashback wallet up in the same tx) removed from fee inflows; every outflow of the cashback wallet counts as a payout, including its own tx fees and any sweep; SPL tokens are ignored on Solana.
- **Negative revenue possible:** true - fees minus cashback outflows; allowNegativeValue: true
- **Dune port:** `direct`. Live path is a single DuneSQL query on solana.account_activity with two wallet addresses.
- **Text against code:** yes
- **Code:** fees/trading-terminal/index.ts:18-21 (wallets), 43-85 (SQL), 92-106 (cache vs live), 112-117 (revenue). Confidence: high

### 14. Meteora DLMM

- **Identity:** DefiLlama id `4148`, slug `meteora-dlmm`, parent `parent#meteora`, sector `DEX`, share 1.47%.
- **Methodology text (Revenue):** Protocol share of swap fees, after host fees.
- **Revenue in code:** dailyRevenue = sum over swap events of protocol_fee (Swap: "protocolFee"; Swap2Evt: protocol_fee, which is after the host fee), valued in USD at the swap's own price from dex_solana.trades (amount_usd / fee-side raw amount) or, when there is no matching trade row, at the pool's average price that day. Swaps that cannot be priced are added as raw token amounts and priced by DefiLlama. Program id LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo.
- **Revenue against fees:** Revenue is the event-level protocol_fee, a subset of gross fee; supply side = fee - protocol fee. dailyHoldersRevenue = USDC claimed from 4 listed Referral Staking distributor accounts (from '2026-09-10'); dailyProtocolRevenue = dailyRevenue - dailyHoldersRevenue.
- **Data source:** `dune_sql`. Decoded program tables dlmm_solana.lb_clmm_evt_swap and dlmm_solana.lb_clmm_evt_swap2evt (fee, protocolFee / mm_fee, protocol_fee, limit_order_fee, host_fee), dex_solana.trades (project = 'meteora', version = 2) for USD valuation, dlmm_solana.lb_clmm_call_swap / swap2 / swap_exact_out / swap_exact_out2 / swap_with_price_impact / swap_with_price_impact2 for pool mints; second query on tokens_solana.transfers (USDC paid out with outer_executing_account = merkle distributor DiSLRwcSFvtwvMWSs7ubBMvYRaYNYupa76ZSuYLe6D7j) for holders revenue.
- **Off-chain inputs:** Hand-maintained list of 4 REFERRAL_STAKING_DISTRIBUTORS (holders/protocol split only); DefiLlama prices for unpriced swaps; Dune's own dex_solana.trades pricing.
- **Heuristics:** evt_inner_executing_account must equal the DLMM program; legacy Swap rows need amountIn IS NOT NULL (drops duplicates of Swap2Evt); events paired to trades by row_number within the outer instruction; a fee valued above its own swap's amount_usd is treated as unpriced; run throws if unlisted distributors paid out more than 1_000 USDC.
- **Negative revenue possible:** false - dailyRevenue is a sum of protocol fees; only dailyProtocolRevenue can go negative on big claim days (allowNegativeValue: true)
- **Dune port:** `direct`. The whole computation is already DuneSQL over decoded DLMM tables and spellbook tables; only the timestamp interpolation needs replacing.
- **Text against code:** yes
- **Code:** fees/meteora-dlmm.ts:49-194 (fees SQL), 196-206 (claims SQL), 225-236 (revenue), 241-254 (holders/protocol split). Confidence: high

### 15. Raydium AMM

- **Identity:** DefiLlama id `214`, slug `raydium-amm`, parent `parent#raydium`, sector `DEX`, share 1.37%.
- **Methodology text (Revenue):** Protocol's total revenue, derived from Treasury allocations and RAY buybacks.
- **Revenue in code:** dailyRevenue = treasuryFees + buybackFees, where treasuryFees = (clmmFee + cpmmFee) * 0.04 and buybackFees = totalFees * 0.12. Pools are bucketed by programId: 'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK' = CLMM, 'CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C' = CPMM, anything else = AMM.
- **Revenue against fees:** Fixed shares of API-reported fees: 12% of all fees (dailyHoldersRevenue) plus 4% of CLMM/CPMM fees (dailyProtocolRevenue). LPs get the rest.
- **Data source:** `protocol_api`. https://api-v3.raydium.io/pools/info/list?poolType=all&poolSortField=volume24h&sortType=desc&pageSize=1000&page=N - per-pool day.volumeFee and day.volume (rolling 24h, USD), paged until an empty page.
- **Off-chain inputs:** Raydium's own API (fees and USD pricing computed by Raydium); hardcoded 0.04 and 0.12 rates. runAtCurrTime: true, so it is a rolling-24h snapshot with no historical recompute.
- **Heuristics:** Pools kept only if tvl > 10_000 or feeRate > 0.001.
- **Negative revenue possible:** false - positive shares of API fees
- **Dune port:** `no`. Number comes entirely from the protocol API's 24h pool stats with assumed split rates; nothing on-chain is read.
- **Text against code:** yes
- **Code:** dexs/raydium/index.ts:28 (API), 50-57 (filter and buckets), 64-72 (splits), 83-88 (revenue). Confidence: high

### 16. Jupiter Aggregator

- **Identity:** DefiLlama id `2141`, slug `jupiter-aggregator`, parent `parent#jupiter`, sector `DEX`, share 1.08%.
- **Methodology text (Revenue):** All Jupiter platform fees on swaps, kept by Jupiter.
- **Revenue in code:** dailyRevenue is the same object as dailyFees: one USD number per day from the era's source. In the current era that is the API's grossRevenueUsd for subproduct 'aggregator' (the helper also returns netRevenueUsd but this adapter discards it).
- **Revenue against fees:** Equal. dailyProtocolRevenue = dailyFees * jupTreasuryShare (0.5 from JUP_BUY_BACK_START_TIME = 1739750400, else 1). dailyHoldersRevenue is independent of fees: raw JUP received by Litterbox 6tZT9AUcQn4iHMH79YZEXSy55kDLQ4VbA3PMtfLVNsFX (self-transfers excluded, outflows ignored), so protocol + holders need not sum to revenue.
- **Data source:** `mixed`. Three eras for fees/revenue. (a) startOfDay >= 2026-01-01: Jupiter stats API https://api.jup.ag/stats/v1/revenue?breakdown=subproduct&interval=daily (subproduct 'aggregator', field grossRevenueUsd). (b) 2025-02-17 to 2025-12-31: stored results of saved Dune query 9150296 (helpers/queries/jupiter-2025.sql: tokens_solana.transfers net inflows per tx to token accounts of 24 fee authorities, priced with prices.day), column aggregator_usd. (c) before 2025-02-17: Allium solana.assets.transfers usd_amount into 9hdBK7FUzv4NjZbtYfm39F5utJyFsmCwbF9Mow5Pr1sN. Holders revenue: saved Dune query 9087823 (helpers/queries/jupiter-aggregator.sql, tokens_solana.transfers) or, for days not cached, Allium solana.assets.transfers of JUP into the Litterbox wallet.
- **Off-chain inputs:** Protocol-run stats API for all days since 2026-01-01 (published with a two-day lag, throws before asOf); stored results of saved Dune queries 9150296 and 9087823; hardcoded list of 24 JUPITER_FEE_AUTHORITIES; hardcoded 0.5 treasury share.
- **Heuristics:** 2025 SQL: nets inflow minus outflow per (tx, mint, token account) and keeps positives; wSOL counted only in accounts that also send; txs signed by revenue collector 7JQeyNK55fkUPUmEotupBFpiBGpgEQYLe8Ht1VdSfxcP dropped as sweeps; txs signed by gasAx5Y917MYdmdnwiomwYDhmDKNGDJnN1MmEbxVdVw moved to Limit; tokens without a Dune daily price left out. Current era: none visible (API black box).
- **Negative revenue possible:** false - gross API figure or sum of positive inflows
- **Dune port:** `no`. Since 2026-01-01 the figure is read from Jupiter's stats API; the repo's Dune SQL only covers 2025-02-17 to 2025-12-31 and does not include the later Mobile collector and positive-slippage wallets named in comments.
- **Text against code:** yes
- **Code:** fees/jupiter.ts:178-183 (era switch), 185-194 (revenue = fees), 23 (treasury share), 36-62 (buybacks); helpers/jupiter-stats.ts:41-59; helpers/queries/jupiter-2025.sql; helpers/queries/jupiter-aggregator.sql. Confidence: high

### 17. BONK.fun Launchpad

- **Identity:** DefiLlama id `6282`, slug `bonk.fun-launchpad`, parent `parent#bonkfun`, sector `LAUNCH`, share 0.81%.
- **Methodology text (Revenue):** Total Letsbonk Protocol Revenue and Holders Revenue
- **Revenue in code:** dailyRevenue = platformFees * totalPercentage, where platformFees is every token transfer into the platform fee wallet and totalPercentage = 0.60 (0.45 before PERCENTAGE_CHANGE_TIMESTAMP = 1749513600). Creator-wallet inflows are fees and supply side only.
- **Revenue against fees:** Fixed 60% share of platform-wallet inflows; dailyHoldersRevenue = 58% (0.58), dailyProtocolRevenue = 2% (0.02). The other 40% of platform fees ('Graphite's share') plus all creator-wallet inflows go to supply side.
- **Data source:** `allium_sql`. From startOfDay >= 1755475200 (2025-08-18): helpers/token.ts getSolanaReceived, i.e. Allium solana.assets.transfers summed by mint where to_address is PLATFORM_FEE_WALLET '56XVRVAsgWv6ADaxzoNnbL38LMoWKM5WiSAhrAWUbd2p' or CREATOR_FEE_WALLET '9sHpTfmVpCfP2zexRNK6j38NBchMv1RWpdXPK5NEcZan'. Before that: protocol API https://revenue.letsbonk.fun/api/revenue (difference of cumulative solRevenue between two days).
- **Off-chain inputs:** 2 hardcoded wallets; hardcoded split constants taken from revenue.letsbonk.fun; protocol API for days before 2025-08-18; DefiLlama prices for whatever tokens arrive.
- **Heuristics:** none - no mint allowlist, no sender or signer blacklist; any token sent to the wallets counts.
- **Negative revenue possible:** false - inflows only (the pre-2025-08-18 API path could go negative if cumulative solRevenue decreased)
- **Dune port:** `rewrite`. Plain wallet-inflow sum in Allium SQL times a constant; reproducible with tokens_solana.transfers plus native SOL transfers on Dune.
- **Text against code:** partial - Revenue text matches (protocol + holders share), but the code's supply side also includes Graphite's 40% share while the text says only creators
- **Code:** fees/letsbonk/index.ts:41-51 (constants), 94-125 (current path), 127-130 (era switch); helpers/token.ts:463-572. Confidence: high

### 18. Geodnet

- **Identity:** DefiLlama id `4304`, slug `geodnet`, parent `None`, sector `OTHER`, share 0.67%.
- **Methodology text (Revenue):** When GEODNET receives fees for station access, 80% of the fees are used to repurchase GEOD tokens from the open market and remove them from circulation. The remaining 20% supports the foundation's organizational costs.
- **Revenue in code:** dailyRevenue = dailyFees = GEOD sent to the incinerator address scaled by clone(1 / 0.8). Revenue is inferred from burns, not observed as payments.
- **Revenue against fees:** Equal. dailyHoldersRevenue = the burned amount (80%); dailyProtocolRevenue = fees minus holders (the inferred 20%).
- **Data source:** `allium_sql`. Solana: getSolanaReceived -> Allium solana.assets.transfers where to_address = '1nc1nerator11111111111111111111111111111111' and mint = '7JA5eZdCzztSfQbJvS8aVVxMFfd81Rs9VvwnocV1mKHu' (GEOD). A Dune query on spl_token_solana.spl_token_call_burn is present but commented out. Polygon uses EVM logs and is out of scope.
- **Off-chain inputs:** Hardcoded 0.8 burn share assumption (the foundation's 20% and the underlying fiat station-access payments are off-chain and never observed); GEOD price from DefiLlama.
- **Heuristics:** Single mint allowlist; no sender filter, so any GEOD sent to the incinerator by anyone counts; SPL burn instructions are not counted in the active code path, only transfers to the incinerator.
- **Negative revenue possible:** false - inflows scaled by a positive constant
- **Dune port:** `rewrite`. One-mint transfer sum to one address in Allium SQL; equivalent to a tokens_solana.transfers filter on Dune.
- **Text against code:** yes
- **Code:** fees/geodnet.ts:10 (incinerator), 48-79 (Solana fetch), 63-67 (burn / 0.8). Confidence: high

### 19. Orca DEX

- **Identity:** DefiLlama id `283`, slug `orca-dex`, parent `parent#orca`, sector `DEX`, share 0.65%.
- **Methodology text (Revenue):** The 13% of swap fees Orca takes on every pool. Of the total fees, 12% is the treasury share and 1% is donated to the Orca Climate Fund.
- **Revenue in code:** dailyRevenue = sum over valid pools of feesUsdc24h * protocolFeeRate / 10_000 (protocolFeeRate read per pool from the API; comment says currently 1300 = 13%). It is added as four labelled parts that sum to that: Treasury, xORCA Buyback, Buyback Account, Climate Fund Donation.
- **Revenue against fees:** Per-pool protocol share of API fees (about 13%). dailyHoldersRevenue = fees * (protocolFeeRate/10000 - CLIMATE_FUND_RATE 0.01) * HOLDERS_REVENUE_RATE 0.10; dailyProtocolRevenue = the rest, including BUYBACK_ACCOUNT_RATE 0.10 of the treasury share and the 1% climate donation.
- **Data source:** `protocol_api`. https://stats-api.mainnet.orca.so/api/whirlpools (cursor-paged) - per-pool feesUsdc24h, volumeUsdc24h, tvlUsdc, feeRate, protocolFeeRate.
- **Off-chain inputs:** Orca's own stats API (fees, USD pricing, protocolFeeRate); hardcoded 0.01 / 0.10 / 0.10 split constants; hand-maintained blacklist of 2 pools. runAtCurrTime: true, rolling 24h snapshot, no historical recompute.
- **Heuristics:** Pools kept only if tvlUsdc > 10_000 or feeRate > 1000; pools whose feesUsdc24h / volumeUsdc24h exceeds 10% + 1e-4 dropped as bad data; 2 blacklisted pools (EhNTpT8mAi2M9RcKkyEQLh9t9EbhyNKEcnsPAM6qCYEQ, 7NYhunVC9ASsrwvEC2hPTEzeZAFC5PDjDnS4M3qkY7Mw); fee pools need both volume and fees non-zero.
- **Negative revenue possible:** false - positive share of API fees (a pool with protocolFeeRate below 100 would make its holders part negative, not the total)
- **Dune port:** `no`. Everything comes from the protocol's 24h stats API; no on-chain data is read by the adapter.
- **Text against code:** yes
- **Code:** dexs/orca/index.ts:6 (API), 10-27 (constants), 109-132 (per-pool math), 170-178 (filters), 194-225 (revenue). Confidence: high

### 20. Phygitals

- **Identity:** DefiLlama id `6684`, slug `phygitals`, parent `None`, sector `CARDS`, share 0.61%.
- **Methodology text (Revenue):** Net revenue from gacha sales + royalties/luckydraw/marketplace transactions.
- **Revenue in code:** dailyRevenue = dailyFees = (USDC into 62Q9.. + USDC into 42oN..) - USDC out of 62Q9.. ('buyback') + USDC into 4Sab.. + USDC into 2CEe... All amounts raw_amount / 1e6.
- **Revenue against fees:** Equal (same object). dailyProtocolRevenue = dailyFees; dailyHoldersRevenue = '0'.
- **Data source:** `allium_sql`. Allium solana.assets.transfers, USDC mint only, over 4 hardcoded addresses: 62Q9eeDY3eM8A5CnprBGYMPShdBjAzdpBdr71QHsS8dS and 42oNTirN62M3MkA52KiTTGyf9RnDh2YvqNdpFSgkf97e (gacha spend), 4SabGkbLc9uxzrq4f1Es9tJPZfHVzP28kwSosR2sYJRt (lucky draw), 2CEe9G68EqWmer21DhRhxJ3coUvRspDxT9NJuc2PJYo5 (royalties).
- **Off-chain inputs:** 4 hardcoded wallets plus 1 extra excluded internal address (5sn2nniGv88bxzxBDkqWP6i8bejsr9WwCpZXq2ZkLHgf). Physical card procurement, grading and vaulting costs are off-chain and not deducted (helpers/physicalCards.ts says so).
- **Heuristics:** Transfers between the listed internal addresses excluded on each leg (the exclusion lists differ slightly per leg); every outflow from 62Q9.. to a non-internal address is treated as a buyback and subtracted.
- **Negative revenue possible:** true - gacha inflows minus buyback outflows; allowNegativeValue: true
- **Dune port:** `rewrite`. Pure USDC transfer in/out sums between fixed addresses in Allium SQL; maps onto tokens_solana.transfers.
- **Text against code:** yes
- **Code:** fees/phygitals/index.ts:11-70 (SQL), 76-81 (net formula), 84-91 (revenue = fees). Confidence: high

### 21. Kamino Lend

- **Identity:** DefiLlama id `3770`, slug `kamino-lend`, parent `parent#kamino-finance`, sector `LENDING`, share 0.59%.
- **Methodology text (Revenue):** Includes interest spreads, part of liquidation fees and all the origination fees.
- **Revenue in code:** dailyRevenue = KlendInterestRevenueUSD + KlendLiquidationRevenueUSD + KlendOriginationFeesUSD, all taken as-is from the API row for the day.
- **Revenue against fees:** Fees = KlendInterestFeesUSD + KlendLiquidationFeesUSD + KlendOriginationFeesUSD; supply side = fees minus revenue on the interest and liquidation legs. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `third_party_api`. https://allez-xyz--kamino-fees-api-get-fees-lifetime-kamino.modal.run (Allez Labs endpoint on Modal; returns a lifetime array of daily rows, matched on row.day).
- **Off-chain inputs:** Entire result is a third-party API in USD; how it derives the numbers is unknown from the repo (methodology says aggregated by Allez Labs using the Kamino API).
- **Heuristics:** none in the adapter
- **Negative revenue possible:** false in the adapter's own math - it passes API values through; unknown whether the API can return negatives
- **Dune port:** `no`. Depends wholly on a third-party API; a recompute would need Kamino reserve account state (interest accrual), which the adapter does not touch.
- **Text against code:** yes
- **Code:** fees/kamino-lending/index.ts:7 (endpoint), 12-33 (revenue). Confidence: high

### 22. Closer

- **Identity:** DefiLlama id `9102`, slug `closer`, parent `None`, sector `OTHER`, share 0.54%.
- **Methodology text (Revenue):** 100% protocol revenue — no LPs, no token, no revenue share.
- **Revenue in code:** dailyRevenue = dailyFees = sum of the fee field (bytes 74-81, little-endian) of every FillEvent emitted by the Closer program in successful settle_fill transactions, in USDC raw units.
- **Revenue against fees:** Equal (same object). dailyProtocolRevenue = dailyFees.
- **Data source:** `dune_sql`. solana.instruction_calls where executing_account = 'CLoseukDtTCoUe5ECMjiLABYTCtC94qJz9LpN8tSHPM4', instruction discriminator 0xc5518732bf03ab4b (settle_fill); fees parsed from that table's log_messages ('Program data:' lines carrying FillEvent, discriminator 0x0d5929e469b22d70).
- **Off-chain inputs:** USDC price from DefiLlama; hand-derived byte offsets and discriminators.
- **Heuristics:** tx_success only; an event line is accepted only if the last runtime log line before it is 'Program <Closer> invoke [' (guards against events from other programs); skips windows ending less than 10 hours ago (Dune indexing delay). Events lost to log truncation would be missed.
- **Negative revenue possible:** false - sum of unsigned fee fields
- **Dune port:** `direct`. Already a self-contained DuneSQL query on solana.instruction_calls.
- **Text against code:** yes
- **Code:** dexs/closer/index.ts:9-13 (program, discriminators), 18-54 (SQL), 61-71 (revenue = fees). Confidence: high

### 23. Jupiter YOLO

- **Identity:** DefiLlama id `9151`, slug `jupiter-yolo`, parent `parent#jupiter`, sector `PERPS`, share 0.53%.
- **Methodology text (Revenue):** All profit fees, kept by Jupiter. There are no liquidity providers.
- **Revenue in code:** dailyRevenue = dailyFees = sum of the amount field of ledger events with kind = '04' (YOLO_KIND.winFee), denominated in JupUSD (JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD).
- **Revenue against fees:** Equal (clone with factor 1). dailyProtocolRevenue = dailyRevenue.
- **Data source:** `allium_sql`. Allium solana.raw.inner_instructions where program_id = 'yoLovHV5eT4DNPMG2Bu1NLmq8nVygEAPrNT1Rx6vWFA', self-CPI events with tag e445a52e51cb9a1d and event discriminator d01500d0e9956df6, fixed length 2*(16+130) hex chars (helpers/jupiter-yolo.ts).
- **Off-chain inputs:** JupUSD price from DefiLlama; hand-derived event layout offsets. No API (comment says the events match Jupiter's stats API subproduct 'yolo').
- **Heuristics:** parent_tx_success only; throws if any program event since LAYOUT_SINCE = 1791996000 has an unknown layout, or if Allium has not ingested past the window end.
- **Negative revenue possible:** false - sum of unsigned amounts
- **Dune port:** `rewrite`. Logic is byte-decoding of on-chain self-CPI event data in Allium SQL; the same bytes are in Dune's solana.instruction_calls inner instructions.
- **Text against code:** yes
- **Code:** dexs/jupiter-yolo.ts:17-27 (SQL), 34-36 (revenue); helpers/jupiter-yolo.ts:1-41 (program, event layout). Confidence: high

### 24. Meteora DAMM V2

- **Identity:** DefiLlama id `6288`, slug `meteora-damm-v2`, parent `parent#meteora`, sector `DEX`, share 0.45%.
- **Methodology text (Revenue):** Protocol share of swap fees, net of referral fees.
- **Revenue in code:** dailyRevenue = sum over kept pools of protocol_fees['24h'] (USD, as reported by the API, already net of referral fees).
- **Revenue against fees:** Fees are reconstructed as LP fees / (1 - protocol_fee_pct/100); revenue is the API's net protocol fee; supply side = LP fees + inferred referral fees. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `protocol_api`. https://damm-v2.datapi.meteora.ag/pools?is_blacklisted=false&page=N&page_size=1000 - per-pool tvl, volume['24h'], fees['24h'] (LP share), protocol_fees['24h'] (net of referral), pool_config.protocol_fee_pct, is_blacklisted.
- **Off-chain inputs:** Meteora's own data API (fees and USD pricing), including its is_blacklisted flag. runAtCurrTime: true, rolling 24h snapshot, no historical recompute.
- **Heuristics:** Pools with is_blacklisted skipped client-side; pools with tvl < 1_000_000 and 24h volume > 10 x tvl skipped as likely wash trading.
- **Negative revenue possible:** false - sum of API protocol fees (referral part floored with Math.max)
- **Dune port:** `no`. Reads only the protocol's 24h pool API; no on-chain data in the adapter.
- **Text against code:** yes
- **Code:** dexs/meteora-damm-v2/index.ts:10 (API), 43-70 (filters and per-pool math), 86-89 (revenue). Confidence: high

### 25. Binance Staked SOL

- **Identity:** DefiLlama id `5135`, slug `binance-staked-sol`, parent `None`, sector `STAKING`, share 0.42%.
- **Methodology text (Revenue):** Binance takes a 10% commission on the staking rewards
- **Revenue in code:** dailyRevenue = 0.1 * (staking rewards + Jito MEV tips claimed by the pool's stake accounts), in SOL, plus bnSOL transferred into the fee token account with action != 'mint' (excludeMintsForRevenue: true), valued via CoinGecko id 'binance-staked-sol'. The 10% is the hardcoded stakingRevenue ratio 0.1, not a measured fee mint.
- **Revenue against fees:** Fees = all staking rewards + MEV tips + the same non-mint bnSOL inflows. Revenue = 10% of the rewards part plus 100% of the bnSOL part; supply side = 0.9 of rewards. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `dune_sql`. factory/solLst.ts config 'binance-staked-sol' running helpers/queries/sol-lst.sql: stake_program_solana.stake_call_delegatestake (stake accounts of withdraw authority 75NPzpxoh8sXGuSENFMREidq6FMzEx4g2AfcBEB6qjCV, plus reserve 9xcCvbbAAT9XSFsMAsCeR8CEbxutj15m5BfNr4DEMQKn), solana.rewards (reward_type = 'Staking'), jito_tip_distribution_solana.jito_tip_distribution_call_claim (MEV claims), tokens_solana.transfers (bnSOL into fee token account 3ZC6mkJr9hnFSrVHzXXcPopw3SArgKGm8agcah1vhy2Z).
- **Off-chain inputs:** Hardcoded 0.1 / 0.9 ratios; hardcoded pool addresses; CoinGecko prices for SOL and bnSOL.
- **Heuristics:** Minted bnSOL to the fee account is excluded (it would be the real epoch fee; the assumed 10% replaces it); stake-account set is every account ever delegated by the withdraw authority, with no time filter; block_time window is inclusive at both ends for rewards and transfers.
- **Negative revenue possible:** false - sums of rewards and inflows
- **Dune port:** `direct`. Already a templated DuneSQL file over decoded stake-program, rewards and spellbook transfer tables; substitute five parameters.
- **Text against code:** partial - text mentions only the 10% commission on staking rewards; the code also adds non-mint bnSOL transfers into the fee account (deposit/withdraw fees) and applies the 10% to MEV tips too
- **Code:** factory/solLst.ts:402-437 (config), 200-321 (fetch; revenue at 244-262); helpers/queries/sol-lst.sql (revenue_fees CTE). Confidence: high

### 26. Sanctum Validator LSTs

- **Identity:** DefiLlama id `4371`, slug `sanctum-validator-lsts`, parent `parent#sanctum`, sector `STAKING`, share 0.41%.
- **Methodology text (Revenue):** 2.5% of staking rewards + withdrawal/deposit fees from Sanctum LSTs
- **Revenue in code:** dailyRevenue = daily_epoch_revenue + daily_withdraw_and_deposit_fees, both booked as SOL. daily_epoch_revenue = staking rewards of Sanctum stake accounts * 0.025 (only for days after '2025-03-14', else 0). The second term is SPL Token Transfer/TransferChecked/MintTo amounts into manager fee accounts within deposit/withdraw stake-pool instructions, / 1e9.
- **Revenue against fees:** Fees = all staking rewards + the same deposit/withdraw fees. Revenue = 2.5% of rewards + 100% of deposit/withdraw fees; supply side = rewards minus the 2.5%. dailyProtocolRevenue = dailyRevenue; dailyHoldersRevenue = 0.
- **Data source:** `dune_sql`. solana.instruction_calls (stake pool programs SP12tWFxD9oJsVWNavTTBZvMbA6gkAmxtVgxdqvyvhY and SPMBzsVUuoHA4Jm6KunbsotaahvVikZs1JyTW6iJvbn, and SPL Token program transfers/mints), solana.rewards (reward_type = 'Staking'), plus two Sanctum-owned materialized results: dune.sanctumso.result_sanctum_validator_stake_accounts (query 5061762) and dune.sanctumso.result_sanctum_lsts_manager_fee_accounts (query 4787643).
- **Off-chain inputs:** Hardcoded 0.025 rate and 2025-03-14 switch date; the two stake-account and fee-account lists are materialized views maintained by Sanctum on Dune (fee accounts limited to pools with ATH stake above 1k SOL, per file comment); SOL price via CoinGecko.
- **Heuristics:** tx_success only; fee transfers matched to stake-pool instructions by (tx_id, outer_instruction_index, instruction type); LST-denominated fee amounts are added as if they were SOL (addCGToken('solana')), so no LST/SOL exchange rate is applied; the 2.5% epoch fee is assumed, not read from actual fee mints.
- **Negative revenue possible:** false - sums of rewards and transfers
- **Dune port:** `direct`. Already DuneSQL; portable as long as the two dune.sanctumso.result_* materialized views stay public and refreshed.
- **Text against code:** yes
- **Code:** fees/sanctum-validator-lsts/index.ts:24-101 (SQL; rate at 81-87), 108-114 (revenue). Confidence: high

### 27. Jito DAO

- **Identity:** DefiLlama id `6571`, slug `jito-dao`, parent `parent#jito`, sector `OTHER`, share 0.39%.
- **Methodology text (Revenue):** Fee accrued to the Jito DAO (JitoSOL Stake Pool Fees including 4% of staking rewards, Interceptor Fees, Tip Router Fees, BAM Fees, 80% of JTX platform fees)
- **Revenue in code:** dailyRevenue = dailyFees = jitostake_pool_fees (JitoSOL amount, priced via CoinGecko 'jito-staked-sol') + interceptor_fees + tip_router_fees + bam_mev_tips (USD from Dune, booked as 'usd-coin') + jtx_fees (JTO amount, priced via 'jito-governance-token'). DAO wallets: 5eosrve6LktMZgVNszYzebgmmC7BjLK8NoWyRQtcmGTF and GSyXx6WRm2o6Qu4RWxTH17swLZKpTKQdQTS2uGcus1NF.
- **Revenue against fees:** Equal (same object). dailyProtocolRevenue = everything except JTX fees; dailyHoldersRevenue = JTX fees.
- **Data source:** `dune_sql`. helpers/queries/jito.sql: tokens_solana.transfers (JitoSOL into 3 stake-pool fee token accounts under stake pool programs; JitoSOL into 2 DAO wallets from Interceptor program 5TAiuAh3YGDbwjEruC1ZpXTJWdNDS7Ur7VeqNNiHMmGV and Tip Router RouterBmuRBkPUbgEDMtdvTZ75GBdSREZR5uGUxxxpb; JTO into the DAO wallets from JTX program JTXJTXfr1wVRMEzqiPhXUr69zJtfGuLh5qEiXG772Zj), solana.account_activity joined to prices.minute (SOL balance changes of the DAO wallets in txs touching Tip Payment program T1pyyaTNZsKv2WcRAB8oVnk93mLJw2XzjtVYqCsaHqt, from 2025-08-01).
- **Off-chain inputs:** Hardcoded fee accounts, DAO wallets and program ids; Dune amount_usd / prices.minute for three legs, CoinGecko for JitoSOL and JTO.
- **Heuristics:** Stake-pool fee leg excludes transfers between the three fee accounts (migrations); each leg requires a specific outer_executing_account; BAM leg uses signed balance_change with no > 0 filter and only txs that include the Tip Payment program; skips windows ending less than 10 hours ago.
- **Negative revenue possible:** true - only in theory: the BAM MEV leg sums signed balance_change of the DAO wallets, so an outflow in a Tip Payment tx would subtract; all other legs are inflow sums
- **Dune port:** `direct`. Already a templated DuneSQL file with two timestamp parameters; pricing of JitoSOL and JTO must be added in SQL since the adapter prices those two legs off-Dune.
- **Text against code:** yes
- **Code:** fees/jito/index.ts:29-54 (revenue = fees); helpers/queries/jito.sql (5 CTEs and final SELECT). Confidence: high

### 28. Render Network BME

- **Identity:** DefiLlama id `7966`, slug `render-network-bme`, parent `None`, sector `OTHER`, share 0.35%.
- **Methodology text (Revenue):** Includes 5% service fees paid to OTOY (company that created RENDER) and 95% of the fees that is burnt
- **Revenue in code:** dailyRevenue = dailyFees = renderBurnt * (1 / (1 - SERVICE_FEE_RATE)) with SERVICE_FEE_RATE = 0.05, i.e. RENDER burned by the burn wallet divided by 0.95, priced via CoinGecko 'render-token'.
- **Revenue against fees:** Equal (same object). dailyHoldersRevenue = the burn itself; dailyProtocolRevenue = gross * 0.05 (inferred OTOY service fee).
- **Data source:** `allium_sql`. Allium solana.assets.transfers where mint = 'rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof', from_address = burn wallet 'rbrnm7nPhfhBxPSh8qhRFrhB5MLnJGMNoyNQPvSi7vq', type IN ('burn', 'burnChecked').
- **Off-chain inputs:** Hardcoded 0.05 service fee rate; the 5% OTOY fee is paid off-chain and is inferred, not observed (methodology says so); RENDER price from CoinGecko at DefiLlama's pricing time, not at burn time.
- **Heuristics:** Only burns from the single burn wallet; result left empty when renderBurnt is 0.
- **Negative revenue possible:** false - burn amount times a positive constant
- **Dune port:** `rewrite`. One-wallet, one-mint burn sum in Allium SQL; maps to burn actions in tokens_solana.transfers or the decoded SPL Token burn call tables.
- **Text against code:** yes
- **Code:** fees/render-network.ts:12-15 (constants), 32-41 (SQL), 44-57 (revenue). Confidence: high

### 29. Trojan

- **Identity:** DefiLlama id `4293`, slug `trojan`, parent `None`, sector `APPS`, share 0.33%.
- **Methodology text (Revenue):** Fees retained by Trojan after cashback and referral payouts.
- **Revenue in code:** dailyRevenue = (botFee - cashback) SOL + terminalFeeSol SOL + terminalFeeUsdc USDC. botFee = SOL inflows to TROJAN_BOT_FEE_WALLET '9yMwSPk9mrXSN7yDHUuZurAh1sjbJsfpUqjZ7SvVtdco'; cashback = SOL sent by that wallet in txs that contain 2 or more of its transfers to non-internal recipients.
- **Revenue against fees:** Fees minus cashback/referral payouts (dailySupplySideRevenue). dailyProtocolRevenue = dailyRevenue. Terminal fees are fully retained.
- **Data source:** `dune_sql`. solana.account_activity (native SOL balance_change > 0, token_mint_address IS NULL, on the bot wallet and 5 terminal wallets), tokens_solana.transfers (USDC into terminal wallets), tokens_solana.sol_transfers (SOL sent by the bot wallet). Days with startOfDay <= 1782172800 (2026-06-23) come from stored results of saved Dune query 7788856.
- **Off-chain inputs:** Hardcoded wallets: 1 bot wallet, 5 TROJAN_TERMINAL_FEE_WALLETS, 2 INTERNAL_TREASURY_WALLETS; stored results of saved query 7788856 for history (SQL not in repo); DefiLlama prices.
- **Heuristics:** Payouts identified structurally: only bot-wallet outflow txs with num_transfers >= 2 count as cashback, single-transfer outflows are treated as treasury sweeps and ignored; transfers to the 2 internal treasury wallets dropped; tx_success filter on inflows; only USDC counted among SPL tokens, and only for terminal wallets.
- **Negative revenue possible:** true - bot fees minus batched cashback payouts; allowNegativeValue: true
- **Dune port:** `direct`. Live path is one DuneSQL query over account_activity and spellbook transfer tables.
- **Text against code:** yes
- **Code:** fees/primordium.ts:22-41 (wallets), 54-100 (SQL), 106-116 (cache vs live), 133-136 (revenue). Confidence: high

### 30. Nullmask

- **Identity:** DefiLlama id `8884`, slug `nullmask`, parent `None`, sector `OTHER`, share 0.32%.
- **Methodology text (Revenue):** 0.5% protocol fee on shielded pool deposits and 0.5% on withdrawals (Ethereum, Base, BNB Chain, Robinhood Chain, Avalanche, Arbitrum, Monad, Solana), deposit check fees on Solana, plus ZEC rewards received by the Nullmask team wallet from MASK token holder distributions (Solana).
- **Revenue in code:** dailyRevenue = dailyFees = sum of the amount field of all pool fee events (kind 0 deposit, 1 withdrawal, 2 check fee; per mint, SOL when the event has no mint) plus ZEC received by the team wallet from the StonkFun rewards distributor.
- **Revenue against fees:** Equal (same object). dailyProtocolRevenue = dailyFees.
- **Data source:** `allium_sql`. Solana: (1) Allium solana.raw.inner_instructions for program 'Ee6we6Bnbok55FzHfa8fU8td7NDwbKa1qgLehP4iH1Uj', self-CPI events ProtocolFeeCharged (b9c92d1cb5b6292f, SOL) and TokenFeeCharged (d8ca51d5a79a0916, SPL); (2) getSolanaReceived -> solana.assets.transfers of ZEC mint 'A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS' into team wallet 'FrXTvkebakR2oNctgsHz1yeijmu9wTZifL3FmffJP5xJ' from distributor 'HuBMeYW3aDn8BH65fo8xxbP4oiexyup8udzKyccgi8Ga'. EVM chains read ProtocolFeeCharged logs and are out of scope.
- **Off-chain inputs:** Hardcoded program id, team wallet, ZEC mint and distributor address; hand-derived event layouts; DefiLlama prices. The 0.5% rate is only in the text, the code reads the charged amount from the event.
- **Heuristics:** parent_tx_success only; events with unexpected length make the run throw; ZEC inflows restricted to one sender and one mint; throws if Allium is not indexed 15 minutes past the window end.
- **Negative revenue possible:** false - sums of unsigned event amounts and inflows
- **Dune port:** `rewrite`. Event bytes are decoded from inner instructions in Allium SQL plus a filtered transfer sum; both are available in Dune's solana.instruction_calls and tokens_solana.transfers.
- **Text against code:** yes
- **Code:** fees/nullmask/index.ts:14-26 (constants), 42-82 (event SQL), 84-98 (Solana revenue). Confidence: high

### 31. Beezie

- **Identity:** DefiLlama id `6075`, slug `beezie`, parent `None`, sector `CARDS`, share 0.31%.
- **Methodology text (Revenue):** Beezie keeps 100% of all fees - no share goes to sellers, creators, or LPs.
- **Revenue in code:** dailyRevenue = dailyFees = sum of total_fee_amount (u64 at byte 149 + 32 * number of nft mints) of BuybackExecuted events whose payment mint is USDC, plus all USDC received by the 2 marketplace fee wallets. No rate is applied in code on Solana (the 600 bps is only in comments).
- **Revenue against fees:** Equal (same object). dailyProtocolRevenue = dailyFees.
- **Data source:** `mixed`. Solana: (1) Dune solana.instruction_calls where executing_account = 'BZCjgSRmWWGijSDrSBEzx47Yx9WTvqrhWCff5kVA7VsM' and data starts with 0xe445a52e51cb9a1d966d9d0a7c1826bd (BuybackExecuted self-CPI event); (2) getSolanaReceived -> Allium solana.assets.transfers of USDC into 2 marketplace fee wallets ppUYoqfCmntA9MBtH5PjD1HS3WQQUw58PmpzbNA4e4p and DVNnFArZavoagFdyHyEYH9gmRRoma2vLW5dsy8Y2q9WR. Base uses EVM logs and is out of scope.
- **Off-chain inputs:** Hardcoded program id, event discriminator and byte offsets; 2 hardcoded fee wallets; USDC price. Card procurement costs are off-chain and not deducted (no unknownBreakdownMethodology set here, unlike Phygitals).
- **Heuristics:** tx_success only; only events with payment mint = USDC; marketplace inflows restricted to the USDC mint with no sender filter; comment warns the creator-commission wallet would overstate revenue if a third-party creator is ever used.
- **Negative revenue possible:** false - sums of event fees and inflows
- **Dune port:** `rewrite`. The swap-fee half is already DuneSQL; the marketplace half is an Allium wallet-inflow sum that maps to tokens_solana.transfers.
- **Text against code:** yes
- **Code:** fees/beezie.ts:217-240 (swap fee SQL), 254-257 (wallets), 259-282 (Solana revenue). Confidence: high

### 32. MetaMask Wallet

- **Identity:** DefiLlama id `3031`, slug `metamask-wallet`, parent `parent#metamask`, sector `APPS`, share 0.29%.
- **Methodology text (Revenue):** Fees collected by Metamask paid by users for trading, swapping, bridging in Metamask wallet.
- **Revenue in code:** dailyRevenue = dailyFees = every token transfer received by the 4 fee wallets, excluding transfers sent by one of the wallets and transfers in transactions signed by one of them. No fee rate in code (87.5 bps is only in a comment).
- **Revenue against fees:** Equal (same object). dailyProtocolRevenue = dailyFees.
- **Data source:** `allium_sql`. Solana: getSolanaReceived -> Allium solana.assets.transfers summed by mint into 4 SOLANA_FEE_WALLETS (aggregators/metamask.ts): 47YRE7eLAdYzvGqSH1XLg2o8xUtywk7sS5BKv1oR4Y7i, HbBHuvgWoChfztoqz2izLRF5mSoLKQXfU68kueBmhcmL, 4cLUBQKZgCv2AqGXbh8ncGhrDRcicUe3WSDzjgPY2oTA, 8ZCzZnSxhbZp2oBGYYUeXMwqHCsAweXdgvyqNrAzGHWV. EVM chains use a separate fetch and are out of scope.
- **Off-chain inputs:** Hand-maintained list of 4 fee wallets (sourced from MetaMask's Bridge API quotes per comment; the active pair changed on 2026-09-30); DefiLlama prices for all received tokens.
- **Heuristics:** blacklists = from_address NOT IN the 4 wallets; blacklist_signers = signer NOT IN the 4 wallets (removes their own sweeps/swaps); no mint allowlist, so any priced token sent to the wallets counts.
- **Negative revenue possible:** false - inflows only
- **Dune port:** `rewrite`. Wallet-inflow helper in Allium SQL with sender and signer exclusions; reproducible with tokens_solana.transfers (from_owner, tx_signer) plus native SOL transfers.
- **Text against code:** yes
- **Code:** fees/metamask.ts:24-38 (Solana revenue); aggregators/metamask.ts:84-89 (wallets); helpers/token.ts:463-572. Confidence: high

### 33. LaunchLab

- **Identity:** DefiLlama id `6074`, slug `launchlab`, parent `parent#raydium`, sector `LAUNCH`, share 0.28%.
- **Methodology text (Revenue):** Raydium's protocol fee only. Platform and creator fees are passed on to the third parties that launched the token.
- **Revenue in code:** dailyRevenue = SUM(protocol_fee) of TradeEvent rows in the window, grouped by the pool's quote mint and added as raw token amounts (priced by DefiLlama).
- **Revenue against fees:** Fees = protocol_fee + platform_fee + creator_fee; revenue is the protocol_fee part only; platform and creator fees are supply side. dailyHoldersRevenue = revenue * 0.25, dailyProtocolRevenue = revenue * 0.75 (hardcoded).
- **Data source:** `dune_sql`. Decoded Raydium LaunchLab tables: raydium_solana.raydium_launchpad_evt_tradeevent (protocol_fee, platform_fee, creator_fee per trade) joined to pool quote mints from raydium_solana.raydium_launchpad_call_initialize, _call_initialize_v2 and _call_initialize_with_token_2022.
- **Off-chain inputs:** Hardcoded 0.25 / 0.75 buyback split; DefiLlama prices for each quote mint (SOL, USD1, USDC, BONK, xStocks per comment).
- **Heuristics:** none - inner join to initialize calls means trades on pools without a decoded initialize row are dropped; the pools CTE has no time filter (full-history scan of the initialize tables).
- **Negative revenue possible:** false - sum of event fee fields
- **Dune port:** `direct`. Already DuneSQL over decoded program tables; only the two timestamps are interpolated.
- **Text against code:** yes
- **Code:** fees/launchlab/index.ts:18-41 (SQL), 45-54 (revenue and split). Confidence: high

### 34. Jupiter Native Staking

- **Identity:** DefiLlama id `9358`, slug `jupiter-native-staking`, parent `parent#jupiter`, sector `STAKING`, share 0.24%.
- **Methodology text (Revenue):** Commission and priority fees kept by Jupiter.
- **Revenue in code:** dailyRevenue = netRevenueUsd of the 'native_staking' subproduct row for the day, as returned by Jupiter's stats API.
- **Revenue against fees:** Fees = grossRevenueUsd; revenue = netRevenueUsd; supply side = gross - net. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `derived`. helpers/jupiter-stats.ts getJupiterStatsRevenue -> protocol API https://api.jup.ag/stats/v1/revenue?breakdown=subproduct&interval=daily&from=DAY&to=DAY, row with subproduct 'native_staking'. No on-chain query; vote accounts and the priority-fee wallet are named only in a comment.
- **Off-chain inputs:** Entire result is Jupiter's own stats API in USD (two-day publication lag; throws for unpublished days or null values). How gross and net are computed is unknown from the repo.
- **Heuristics:** none in the adapter
- **Negative revenue possible:** false in the adapter's own math - passes API values through; unknown whether the API can return a negative net
- **Dune port:** `no`. Reads only a protocol-run API; validator commission, priority fees and MEV would need validator reward and vote-account data that the adapter never queries.
- **Text against code:** yes
- **Code:** fees/jupiter-native-staking.ts:8-13; helpers/jupiter-stats.ts:4, 20-30, 41-59. Confidence: high

### 35. Exponent Yield Exchange

- **Identity:** DefiLlama id `5722`, slug `exponent-yield-exchange`, parent `parent#exponent`, sector `OTHER`, share 0.24%.
- **Methodology text (Revenue):** 5.5% performance fee on vault yields and 35% of AMM trading fees.
- **Revenue in code:** dailyRevenue = 0.35 * (all token inflows to market treasury owners) + 1.0 * (all token inflows to vault treasury owners). SY tokens are converted to the underlying mint by multiplying with the API's current lastSeenSyExchangeRate.
- **Revenue against fees:** Fees = market treasury inflows + vault treasury inflows; revenue = 35% of the market part plus all of the vault part; supply side = 65% of the market part. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `mixed`. Three steps: (1) protocol API https://web-api.exponent.finance/api/markets and /api/vaults for market/vault ids and SY-token mappings (mintSy, mintAsset, lastSeenSyExchangeRate); (2) Solana RPC getMultipleAccounts on every market and vault account, reading a treasury token-account pubkey at byte offset 264 (markets) and 473 (vaults), then the owner of each token account at offset 32; (3) getSolanaReceived -> Allium solana.assets.transfers into those owner addresses, all mints.
- **Off-chain inputs:** Protocol API for the list of markets/vaults and for SY exchange rates (current value applied to historical days); hardcoded 0.35 / 0.65 split and byte offsets; DefiLlama prices.
- **Heuristics:** none on the transfers - no mint allowlist and no sender filter, so every transfer into a treasury owner counts. If market and vault treasuries resolve to the same owner address the same inflows would be counted in both legs; whether they do is unknown from the repo.
- **Negative revenue possible:** false - inflows only
- **Dune port:** `hard`. The fee-wallet set is discovered at run time from a protocol API plus RPC account-state reads at fixed offsets; only after freezing that address list does it reduce to a transfer-inflow query.
- **Text against code:** partial - the 35% / 65% split matches, but the '5.5% performance fee' is not in the code, which just counts whatever reaches the vault treasuries
- **Code:** fees/exponent/index.ts:8-9 (offsets), 90-117 (address discovery), 120-130 (revenue), 66-82 (SY unwrap). Confidence: medium - treasury addresses and possible market/vault overlap cannot be resolved without running the RPC reads

### 36. Fluid Lending

- **Identity:** DefiLlama id `4167`, slug `fluid-lending`, parent `parent#fluid`, sector `LENDING`, share 0.22%.
- **Methodology text (Revenue):** Percentage of interest going to treasury
- **Revenue in code:** On Solana dailyRevenue = dailyFees = sum over rows of day_revenue_usd * fluid share, where the share is 0.5, or 0.45 when bitwise_market (instance_name = 'ethena' and mint != PYUSD '2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo').
- **Revenue against fees:** Equal on Solana (same object): the JupLend revenue share is booked as both fees and revenue. dailyProtocolRevenue = dailyFees; dailyHoldersRevenue = 0; dailySupplySideRevenue = 0.
- **Data source:** `derived`. Solana chain only: reuses queryJupLendRows from fees/jupiter-lend/index.ts, i.e. Dune materialized view dune."jupiter".result_juplend_historical_tvl_by_token_mv (columns day, instance_name, mint, borrow_fees_usd, supply_side_fees_usd, day_revenue_usd). EVM chains and Sui use other code and are out of scope.
- **Off-chain inputs:** A Jupiter-team materialized view on Dune whose SQL is not in the repo (helpers/queries/jupiter-lend.sql exists but is not referenced by any adapter and does not define these columns); hardcoded 0.5 / 0.45 / 0.1 split 'per the Jupiter team'; USD pricing done inside the view.
- **Heuristics:** Throws unless the view already has rows for the following day (guards against a partial day); skips windows ending less than 10 hours ago.
- **Negative revenue possible:** false in the adapter's own math - positive share of a view column; unknown whether day_revenue_usd can be negative
- **Dune port:** `direct`. Already a DuneSQL select on a Dune materialized view; it is only as reproducible as that team-owned view, whose definition is not in the repo.
- **Text against code:** partial - the Revenue text ('Percentage of interest going to treasury') describes the EVM logic; on Solana the code books Fluid's share of JupLend's reserve cut, mentioned only in the Fees text
- **Code:** fees/fluid/index.ts:32-48 (Solana fetch); fees/jupiter-lend/index.ts:30-59 (split and query). Confidence: medium - the materialized view's own logic cannot be inspected from the repo

### 37. Jupiter Lend

- **Identity:** DefiLlama id `6600`, slug `jupiter-lend`, parent `parent#jupiter`, sector `LENDING`, share 0.22%.
- **Methodology text (Revenue):** Jupiter's share of borrow interest: half of the reserve cut (the other half goes to Fluid), 45% in the Bitwise x Ethena market.
- **Revenue in code:** dailyRevenue = sum over rows of day_revenue_usd (the reserve cut) * Jupiter's share: 0.5, or 0.45 in the Bitwise x Ethena market (getJupLendRevenueSplit: { jupiter: 0.45, fluid: 0.45, bitwise: 0.1 } vs { jupiter: 0.5, fluid: 0.5, bitwise: 0 }).
- **Revenue against fees:** Fees = borrow_fees_usd (all borrower interest). Revenue = Jupiter's 50% (or 45%) of the reserve cut; lenders' interest plus Fluid's and Bitwise's shares of the reserve cut are supply side. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `dune_sql`. Dune materialized view dune."jupiter".result_juplend_historical_tvl_by_token_mv, aggregated per instance_name and bitwise_market flag: sum(borrow_fees_usd), sum(supply_side_fees_usd), sum(day_revenue_usd).
- **Off-chain inputs:** A Jupiter-team materialized view on Dune whose SQL is not in the repo (the unreferenced helpers/queries/jupiter-lend.sql uses decoded jupiter_solana.* tables and a manual-pricing query_5169345, but it is not what this adapter runs); hardcoded split constants; USD pricing inside the view.
- **Heuristics:** Bitwise market identified as instance_name = 'ethena' and mint != PYUSD; throws unless the view has rows past the window (partial-day guard); skips windows ending less than 10 hours ago.
- **Negative revenue possible:** false in the adapter's own math - positive share of a view column; unknown whether day_revenue_usd can be negative
- **Dune port:** `direct`. Already a DuneSQL select on a Dune materialized view; reproducibility depends on that team-owned view staying public and on its undisclosed definition.
- **Text against code:** yes
- **Code:** fees/jupiter-lend/index.ts:30-32 (split), 39-51 (SQL), 68-86 (revenue at 84). Confidence: medium - the materialized view's own logic cannot be inspected from the repo

### 38. Jupiterz

- **Identity:** DefiLlama id `7668`, slug `jupiterz`, parent `parent#jupiter`, sector `DEX`, share 0.21%.
- **Methodology text (Revenue):** All JupiterZ fees, kept by Jupiter.
- **Revenue in code:** dailyRevenue = netRevenueUsd of the 'jupiterz' subproduct row for the day, from Jupiter's stats API.
- **Revenue against fees:** Fees = grossRevenueUsd, revenue = netRevenueUsd (the adapter does not return the supply-side difference). dailyProtocolRevenue = dailyRevenue * jupTreasuryShare (0.5 since 2025-02-17); dailyHoldersRevenue = 0 (buybacks are booked on the Jupiter Aggregator listing).
- **Data source:** `derived`. helpers/jupiter-stats.ts getJupiterStatsRevenue -> protocol API https://api.jup.ag/stats/v1/revenue?breakdown=subproduct&interval=daily&from=DAY&to=DAY, row with subproduct 'jupiterz'. No on-chain query; the RFQ settlement program is named only in a comment.
- **Off-chain inputs:** Entire result is Jupiter's own stats API in USD; per the file comment, market-maker fees are built into quotes and settled offchain, so part of this revenue never appears on-chain. Hardcoded 0.5 treasury share.
- **Heuristics:** none in the adapter
- **Negative revenue possible:** false in the adapter's own math - passes API values through; unknown whether the API can return a negative net
- **Dune port:** `no`. Reads only a protocol-run API, and the market-maker fee component is settled offchain.
- **Text against code:** yes
- **Code:** fees/jupiterz.ts:8-12; helpers/jupiter-stats.ts:41-59; fees/jupiter.ts:23. Confidence: high

### 39. Photon

- **Identity:** DefiLlama id `4981`, slug `photon`, parent `None`, sector `APPS`, share 0.15%.
- **Methodology text (Revenue):** Trading fees are collected by Photon protocol.
- **Revenue in code:** dailyRevenue = dailyFees = every token transfer received by the single fee wallet, excluding all transfers in transactions where the fee wallet also sends something.
- **Revenue against fees:** Equal (same object). No protocol/holders split returned.
- **Data source:** `allium_sql`. Allium solana.assets.transfers summed by mint where to_address = FEE_WALLET 'AVUCZyuT35YSuj4RH7fwiyPu82Djn2Hfg7y2ND2XcnZH'.
- **Off-chain inputs:** 1 hardcoded fee wallet; DefiLlama prices for whatever tokens arrive. No fee rate in code.
- **Heuristics:** NOT EXISTS filter drops any transaction in which the fee wallet is also a sender (its own swaps/sweeps); no mint allowlist and no signer blacklist.
- **Negative revenue possible:** false - inflows only
- **Dune port:** `rewrite`. Single-wallet inflow sum with a same-tx sender exclusion in Allium SQL; maps to tokens_solana.transfers plus native SOL transfers on Dune.
- **Text against code:** yes
- **Code:** fees/photon.ts:5 (wallet), 10-25 (SQL), 27-31 (revenue = fees). Confidence: high

### 40. Marinade Native

- **Identity:** DefiLlama id `3672`, slug `marinade-native`, parent `parent#marinade-finance`, sector `STAKING`, share 0.15%.
- **Methodology text (Revenue):** = ProtocolRevenue
- **Revenue in code:** dailyRevenue = amounts.dailyRevenue from the API's 'native' object, added as SOL lamports with no transformation. How Marinade computes it is unknown from the repo.
- **Revenue against fees:** Both come pre-computed from the API; no relation is enforced in code. From buybacksStart = 1757030400 (2025-09-05) dailyProtocolRevenue = dailyRevenue * 0.5 and dailyHoldersRevenue = dailyRevenue * 0.5; before that protocol revenue is the API's dailyProtocolRevenue.
- **Data source:** `protocol_api`. https://stats-api.marinade.finance/v1/integrations/defillama/fees - field 'native' with dailyFees, dailyUserFees, dailyRevenue, dailyProtocolRevenue, dailySupplySideRevenue in SOL lamports.
- **Off-chain inputs:** Entire result is Marinade's own stats API; hardcoded 0.5 buyback split; SOL price from DefiLlama. runAtCurrTime: true and the request takes no date, so it is a current snapshot with no historical recompute.
- **Heuristics:** none in the adapter
- **Negative revenue possible:** false in the adapter's own math - passes API values through; unknown whether the API can return negatives
- **Dune port:** `no`. Reads only a protocol-run API endpoint built for DefiLlama; the repo contains no on-chain definition of the number.
- **Text against code:** partial - the text is circular (Revenue ' = ProtocolRevenue', ProtocolRevenue ' = UserFees', UserFees 'No Marinade fees in native staking') and cannot be checked against code that only relays API fields; the 50% buyback split does match
- **Code:** fees/marinade-native/index.ts:13 (buyback start), 17 (API), 26-35 (revenue and split). Confidence: medium - code is clear, but the revenue definition lives behind the API

### 41. GODL protocol

- **Identity:** DefiLlama id `7024`, slug `godl-protocol`, parent `None`, sector `MINING`, share 0.15%.
- **Methodology text (Revenue):** All collected GODL fees count as revenue.
- **Revenue in code:** dailyRevenue = dailyFees = SUM over the day of (post_balance - pre_balance)/1e9 for every successful tx where the wallet's SOL balance increased (post_balance > pre_balance, tx_success = true). One wallet, no rate applied in code. Outflows are ignored (gross inbound only).
- **Revenue against fees:** Equal. dailyProtocolRevenue = dailyFees.clone(0.01), dailyHoldersRevenue = dailyFees.clone(0.99).
- **Data source:** `dune_sql`. Dune solana.account_activity for one address (5epGzdW6veQwLQiQs1L45uUQ8jdSLQHWL8RbC7uTWVY3), via shared helper oreHelperCountSolBalanceDiff in fees/ore/index.ts. Priced with CoinGecko id 'solana'.
- **Off-chain inputs:** Hand-set wallet address; hardcoded 0.01 / 0.99 protocol/holders split; SOL price from DefiLlama (CoinGecko).
- **Heuristics:** Only positive balance deltas counted, tx_success = true. No sender filter, so any SOL sent to the wallet (including non-fee top-ups) counts.
- **Negative revenue possible:** false - only positive balance deltas are summed
- **Dune port:** `direct`. Already a single-table Dune query on solana.account_activity.
- **Text against code:** partial - text says fees are GODL tokens from 10% of SOL allocated to boards; code just sums all SOL balance increases of the wallet, no 10% and no GODL token logic
- **Code:** fees/godl/index.ts:9-20; fees/ore/index.ts:6-28. Confidence: high

### 42. Loan Meme

- **Identity:** DefiLlama id `8866`, slug `loan-meme`, parent `None`, sector `LENDING`, share 0.14%.
- **Methodology text (Revenue):** All of the fees (Borrow, Repay, Deposit, Withdraw); the protocol keeps them in full.
- **Revenue in code:** dailyRevenue = sum of the four API USD fields (borrowingDepositUsd, borrowingRepaymentAndLiquidationsUsd, lendingDepositUsd, lendingWithdrawalUsd) for the day; adapter throws unless their sum equals totalUsd. Solana start in code is 2026-10-20.
- **Revenue against fees:** Equal to dailyFees (same four amounts). dailyProtocolRevenue = fees * 0.77 (label 'Protocol Fees To Buyback Reserve') + fees * 0.23 (treasury), i.e. 100% of fees; no dailyHoldersRevenue.
- **Data source:** `protocol_api`. POST https://api.loanmeme.io/api/graphql, query fees(days: 366, networkId: "SOLANA:1399811149") { history { day totalUsd borrowingDepositUsd borrowingRepaymentAndLiquidationsUsd lendingDepositUsd lendingWithdrawalUsd } }. Row picked by day == dateString.
- **Off-chain inputs:** Entirely the protocol-run GraphQL API, already USD-valued by the protocol's own oracle; BUYBACK_RESERVE_SHARE = 0.77 hardcoded; API serves at most 366 days.
- **Heuristics:** none (hard failures on null/unpriced fields and on breakdown != totalUsd)
- **Negative revenue possible:** true - allowNegativeValue: true, API can return signed accounting corrections
- **Dune port:** `no`. All numbers come from the protocol API; no program ids, wallets or on-chain logic in the repo.
- **Text against code:** yes
- **Code:** fees/loan-meme.ts:48-78 (revenue at 63-69, split at 74-75). Confidence: high

### 43. Futarchy AMM

- **Identity:** DefiLlama id `7051`, slug `futarchy-amm`, parent `parent#metadao`, sector `DEX`, share 0.14%.
- **Methodology text (Revenue):** All fees are protocol revenue - 100% of AMM fees and Meteora LP fees weighted by DAO liquidity ownership.
- **Revenue in code:** dailyRevenue = dailyFees = sum of three legs in USD: (1) 'meteora_damm' = LP fees (lp_fee / trading_fee from swap events) of 13 hardcoded Meteora DAMM v2 pools times the DAO owner's all-time cumulative liquidity share; (2) 'futarchy_amm' = (buy USDC in + sell USDC out) * 0.005 from SpotSwap events decoded by byte offsets; (3) 'futarchy_conditional' = same * 0.005 for ConditionalSwap events only on the market side that won (joined to FinalizeProposal events, not time-bounded).
- **Revenue against fees:** Equal: dailyFees = dailyUserFees = dailyRevenue = dailyProtocolRevenue. No holders or supply-side split.
- **Data source:** `dune_sql`. For days after 2026-04-07 (startOfDay > 1775520000): helpers/queries/futarchy.sql run on Dune - meteora_solana.cp_amm_evt_evtinitializepool, cp_amm_call_add_liquidity, cp_amm_call_remove_liquidity, cp_amm_evt_evtswap, cp_amm_evt_evtswap2 and raw solana.instruction_calls for program FUTARELBfJfQ8RDGhg1wdhddq1odMAJUePHFuBYfUxKq (Anchor self-CPI events, event authority DGEympSS4qLvdr9r3uGHTfACdN8snShk4iGdJtZPxuBC). For earlier days: stored results of saved Dune queries 6556188 (usdc_fees + token_fees_usdc) and 6556354 (earned_fee_usdc) - their SQL is not in the repo.
- **Off-chain inputs:** Hand-maintained pool_map of 13 (pool, position, owner) triples; hardcoded 0.005 fee rate applied to volume (fee is modelled, not read from the event); assumes all quote amounts are USDC with 6 decimals and base tokens have 6 decimals (/1e6); no external price feed (token-side LP fee priced by the day's in-pool average price).
- **Heuristics:** Event selected by data length (406/670 for spot, 439/703 for conditional), discriminator 0xe445a52e51cb9a1d and log_messages containing 'SpotSwap'/'ConditionalSwap'/'FinalizeProposal'; input_amount > 0 and output_amount > 0; conditional swaps counted only once proposal finalized and only for winning side (so fees for a day change retroactively when a proposal finalizes later); ownership share uses liquidity up to window end.
- **Negative revenue possible:** false - sums of non-negative fee amounts
- **Dune port:** `direct`. The current path is a complete Dune SQL file with {{start}}/{{end}} parameters.
- **Text against code:** partial - Revenue text mentions AMM fees and Meteora LP fees only; code also adds 0.5% conditional-market fees (listed only in the breakdown)
- **Code:** fees/futarchy-amm/index.ts:15-61; helpers/queries/futarchy.sql:14-358 (final select 341-358). Confidence: medium - pre-2026-04-07 path depends on saved Dune queries 6556188/6556354 whose SQL is not in the repo

### 44. Meteora Dynamic Bonding Curve

- **Identity:** DefiLlama id `6290`, slug `meteora-dynamic-bonding-curve`, parent `parent#meteora`, sector `LAUNCH`, share 0.13%.
- **Methodology text (Revenue):** Protocol fees collected by Meteora DBC protocol.
- **Revenue in code:** dailyRevenue = SUM(SwapResult.protocol_fee) from EvtSwap events, grouped by the config's quote mint, kept only for quote mints SOL, USDC and JUP; the fee is zeroed when collect_fee_mode = 1 AND trade_direction = 1 (fee taken in the base token). Raw amounts are treated as quote-mint units.
- **Revenue against fees:** dailyFees = trading_fee + protocol_fee + referral_fee; dailyRevenue = protocol_fee part; dailySupplySideRevenue = trading_fee + referral_fee. dailyHoldersRevenue = MET tokens received by the buyback wallet that day; dailyProtocolRevenue = dailyRevenue - dailyHoldersRevenue (comment: Revenue = Protocol + Holders, but dailyRevenue itself is cloned before the subtraction).
- **Data source:** `mixed`. Revenue: Dune decoded tables meteora_solana.dynamic_bonding_curve_evt_evtswap joined to meteora_solana.dynamic_bonding_curve_call_create_config (program dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN). Holders revenue only: Allium solana.assets.transfers via getSolanaReceived (MET mint received by FzULv8pR9Rd7cyVKjVkzmJ1eqEmgwDnzjYyNUcEJtoG9).
- **Off-chain inputs:** Quote-mint allowlist (SOL, USDC, JUP); hand-set buyback wallet; token prices from DefiLlama.
- **Heuristics:** Pools with other quote mints dropped entirely; base-token-denominated fees (collect_fee_mode=1, direction=1) excluded; holders revenue counts any MET inflow to the buyback wallet from any sender, across all Meteora products.
- **Negative revenue possible:** false for dailyRevenue (sum of protocol fees); dailyProtocolRevenue can be negative (allowNegativeValue: true) because MET buybacks funded by all Meteora products are subtracted
- **Dune port:** `direct`. dailyRevenue is an inline Dune query over decoded DBC tables; only the holders split uses Allium and is a simple wallet-inflow rewrite.
- **Text against code:** yes
- **Code:** dexs/meteora-dbc/index.ts:19-75 (SQL), 89-97, 99-108. Confidence: high

### 45. Jupiter Staked SOL

- **Identity:** DefiLlama id `4996`, slug `jupiter-staked-sol`, parent `parent#jupiter`, sector `STAKING`, share 0.12%.
- **Methodology text (Revenue):** Jupiter's 2.5% of pool rewards (half of the 5% pool fee) and Jupiter's validator commission.
- **Revenue in code:** dailyRevenue = JUPITER_SHARE (0.025) * (inflation rewards + Jito MEV tips claimed + validator priority fees sent to the reserve), all in SOL, plus validator commission = reward * rate / (1 - rate) on rewards of pool stake delegated to vote account CatzoSMUkTRidT5DwBxAC2pEtnwMBTpkCepHkFgZDiqb, where rate = 0.05 for timestamps >= 1779753600 (2026-05-26) else 0. The share is a hardcoded constant applied to gross rewards, not measured from the fee account.
- **Revenue against fees:** dailyFees = gross rewards + commission + deposit/withdraw fees (jupSOL transferred, not minted, into the fee account). Revenue = 2.5% of rewards + 100% of commission. Supply side = 95% (STAKER_SHARE) + 2.5% (SANCTUM_SHARE) of rewards + all deposit/withdraw fees. dailyProtocolRevenue = dailyRevenue; no holders revenue.
- **Data source:** `dune_sql`. First tries stored result of saved Dune query 9088738 (helpers/queries/jupiter-staked-sol.sql, filter day = date); otherwise runs helpers/queries/sol-lst.sql plus inline UNIONs: solana.rewards (reward_type='Staking') on stake accounts from stake_program_solana.stake_call_delegatestake (stake authority EMjuABxELpYWYEwjkKmQKBNCwdaFAy4QYAs6W9bDQDNw) plus reserve FMAWbzuxsgbgndArunedwxXPA6sweaVUGGgadCpSxau2; jito_tip_distribution_solana.jito_tip_distribution_call_claim; system_program_solana.system_program_call_transfer from 2 Jupiter validator identities to the reserve; tokens_solana.transfers into the jupSOL fee token account.
- **Off-chain inputs:** Hardcoded shares 0.95 / 0.025 / 0.025; hardcoded commission schedule; hand-set reserve, withdraw authority, two fee token accounts (switch at startOfDay 1760486400), two validator identities, vote account; SOL and jupSOL prices from CoinGecko ids.
- **Heuristics:** Fee-account inflows filtered with action != 'mint' and treated as deposit/withdraw fees going to Sanctum (excluded from revenue); stake accounts discovered only via delegatestake calls with the pool authority; sol-lst.sql uses inclusive end bound (block_time <= end) for rewards and transfers.
- **Negative revenue possible:** false - all components are non-negative sums times positive constants
- **Dune port:** `direct`. Already Dune SQL (file plus inline unions, and a saved query 9088738); only the JS-side constant multiplications need to move into SQL.
- **Text against code:** yes
- **Code:** fees/jupiter-staked-sol/index.ts:19-29, 53-84, 86-120; helpers/queries/sol-lst.sql:1-86. Confidence: high

### 46. Relay

- **Identity:** DefiLlama id `8916`, slug `relay`, parent `None`, sector `OTHER`, share 0.12%.
- **Methodology text (Revenue):** Platform fees. This is an upper bound: Relay pays qualifying integrators an undisclosed 0-67% revenue share out of it.
- **Revenue in code:** dailyRevenue = SUM of -data.fees.actual.platform.usd over successful requests, attributed to the chain of data.fees.currency.chainId. Requests where platformUsd + swapUsd + appUsd > origin input amountUsd are skipped entirely.
- **Revenue against fees:** dailyFees = platform + app fees + swap costs; dailyRevenue = platform fee only; dailySupplySideRevenue = app fees + swap costs. dailyProtocolRevenue = dailyRevenue. Code comments state revenue is an upper bound (undisclosed 0-67% integrator revenue share not deducted).
- **Data source:** `protocol_api`. GET https://api.relay.link/requests/v3 (startTimestamp, endTimestamp, limit=100, status=success, paged by continuation, 5-minute slices) with header x-api-key from env RELAY_API_KEY. Solana rows are those whose fee currency chainId = 792703809.
- **Off-chain inputs:** Everything: Relay's API (keyed), Relay's own USD pricing of fees, hand-maintained chainId map (helpers/relay.ts RELAY_CHAINS).
- **Heuristics:** Skip requests whose total fees exceed the USD input (bad prices); requests with fees == null (~2% per comment) contribute nothing; swap cost floored at 0 and counted only if in/out USD within 2x (affects fees, not revenue); unmapped chain ids dropped.
- **Negative revenue possible:** false in practice - platform cost is negated from a negative-signed API field; would only go negative if the API returned a positive platform value
- **Dune port:** `no`. Platform fee per request exists only in Relay's keyed API; no on-chain fee wallet or program logic is in the adapter.
- **Text against code:** yes
- **Code:** fees/relay.ts:39-79 (platform at 54, 65-66), 81-95; helpers/relay.ts:9-51. Confidence: high

### 47. Metaplex

- **Identity:** DefiLlama id `4959`, slug `metaplex`, parent `None`, sector `LAUNCH`, share 0.12%.
- **Methodology text (Revenue):** Fees collected by Metaplex protocol.
- **Revenue in code:** dailyRevenue = dailyFees = revenue_in_usd from the Top Ledger query row for the day; the adapter throws if the day is missing. What query 12250 computes is not in the repo (unknown).
- **Revenue against fees:** Equal. protocolRevenueRatio = 0.5 when startOfDay > 1685577600 (2023-06-01) else 1: dailyProtocolRevenue = fees * ratio, dailyHoldersRevenue = fees * (1 - ratio).
- **Data source:** `third_party_api`. GET https://analytics.topledger.xyz/metaplex-api/api/queries/12250/results.json?api_key=<env METAPLEX_API_KEY> (Top Ledger hosted query result); field revenue_in_usd for block_date == day.
- **Off-chain inputs:** Top Ledger API with private API key; USD valuation done upstream; hardcoded 0.5 split.
- **Heuristics:** unknown - all filtering happens inside Top Ledger query 12250, which is not in the repo
- **Negative revenue possible:** false - passes through an upstream USD figure (would only be negative if the API returned one)
- **Dune port:** `no`. Live code reads a keyed third-party result; a commented-out Dune fallback (SOL balance_change > 0 on solana.account_activity for 9kwU8PYhsmRfgS3nwnzT3TvnDeuvdbMAXqWsri2X8rAU) exists but is not equivalent by any evidence in the repo.
- **Text against code:** yes - but the definition of 'fees collected' is opaque (upstream query)
- **Code:** fees/metaplex.ts:14-52 (revenue 23, 41-48; commented Dune alt 27-38). Confidence: medium - upstream query logic unknown

### 48. OnRe

- **Identity:** DefiLlama id `6432`, slug `onre`, parent `None`, sector `OTHER`, share 0.12%.
- **Methodology text (Revenue):** 0.25% fees paid to redeem ONyc tokens.
- **Revenue in code:** dailyRevenue = SUM(usd_amount of ONyc burns in the window) * REDEEM_FEE where REDEEM_FEE = 0.25 / 100. It is a modelled fee (rate times burn volume), not an observed fee transfer.
- **Revenue against fees:** dailyFees = NAV yield (circulatingSupply * (todayNAV - yesterdayNAV)) + redeem fee; dailyRevenue = redeem fee only; dailySupplySideRevenue = NAV yield. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `mixed`. Revenue: Allium solana.assets.transfers, type IN ('burn','burnChecked'), mint 5Y8NV33Vv7WbnLfq3zBcKSdYPrk7g2KoiQoe7M2tcxp5, SUM(usd_amount). Fees/supply side additionally use protocol API https://core.api.onre.finance/data/nav (NAV and circulating supply by date).
- **Off-chain inputs:** Hardcoded 0.25% rate; Allium's usd_amount pricing of ONyc; NAV API (affects fees and supply side only, but the adapter throws - no revenue either - if NAV rows for today/yesterday or circulating_supply are missing).
- **Heuristics:** Every burn of the mint is assumed to be a fee-paying redemption (no program or signer filter).
- **Negative revenue possible:** false for dailyRevenue (non-negative burn volume times rate); dailyFees can be negative when NAV falls (allowNegativeValue: true)
- **Dune port:** `rewrite`. Revenue is burn volume of one mint times a constant; expressible on tokens_solana.transfers (action = 'burn') with a price for ONyc, which is the only awkward part.
- **Text against code:** yes
- **Code:** fees/onre/index.ts:25-26, 52-65. Confidence: high

### 49. Helius Staked SOL

- **Identity:** DefiLlama id `4995`, slug `helius-staked-sol`, parent `None`, sector `STAKING`, share 0.11%.
- **Methodology text (Revenue):** Includes withdrawal fees and management fees collected by fee collector
- **Revenue in code:** dailyRevenue = SUM(amount)/1e9 of all hSOL token movements into the fee token account (to_token_account = C1mX..., token_mint_address = hSOL mint), including mints because excludeMintsForRevenue is not set (exclude_mints_filter is empty). Added as raw LST units (amount * 1e9 of the hSOL mint) and priced as hSOL. No staking-reward share is applied (stakingRevenue disabled).
- **Revenue against fees:** Not a share of fees. dailyFees = SOL inflation rewards + Jito MEV tips of the pool's stake accounts, plus the 'dailyUserFees' row (hSOL arriving at the fee account with action = 'transfer'). dailyRevenue = everything arriving at the fee account (epoch-fee mints plus transfers). dailyProtocolRevenue = dailyRevenue; no supply-side or holders fields.
- **Data source:** `dune_sql`. helpers/queries/sol-lst.sql via factory/solLst.ts config 'helius-staked-sol' (simpleConfig): tokens_solana.transfers for revenue; solana.rewards, stake_program_solana.stake_call_delegatestake and jito_tip_distribution_solana.jito_tip_distribution_call_claim for fees. Accounts: reserve xdmLgScxrbbUu2gx7j2iqQXVKZYBCTDiCtR7AsHHJYQ, withdraw authority 2rMuGTyXCqCHZBSu6NZR9Aq8MhZX9gLkCHoQsPhSj2YF, fee token account C1mXWyT6CpiatsC2ob4tTTdT6nHJBVmcPzrV5oAXXDT5, mint he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A.
- **Off-chain inputs:** Hand-set four addresses; hSOL price from DefiLlama.
- **Heuristics:** No sender filter on the fee account (any hSOL sent there counts); time bounds inclusive on both ends (block_time <= end), so a transfer exactly on the boundary is counted in two days.
- **Negative revenue possible:** false - sum of inbound token amounts
- **Dune port:** `direct`. The revenue_fees CTE of sol-lst.sql is already a one-table Dune query with four parameters.
- **Text against code:** yes - 'withdrawal fees and management fees collected by fee collector' matches inflows to the fee token account
- **Code:** factory/solLst.ts:650-661 (config), 343-352 (simpleConfig defaults), 206-214, 251-268 (revenue row); helpers/queries/sol-lst.sql:36-48. Confidence: high

### 50. Bloom Trading Bot

- **Identity:** DefiLlama id `5806`, slug `bloom-trading-bot`, parent `None`, sector `APPS`, share 0.11%.
- **Methodology text (Revenue):** Trading fees kept by Bloom protocol after referral and cashback rewards.
- **Revenue in code:** Solana dailyRevenue = (SOL + wSOL received by the fee wallet from senders that are not the fee wallet, not the 2 reward relayers and not the 18 internal wallets) minus referral/cashback payouts (SOL/wSOL sent by the 2 reward relayers to outside wallets, plus, from directRewardRelayerStart '2026-01-20 00:00:00', SOL/wSOL sent directly by the fee wallet to outside wallets), plus stablecoin (USDC, USDT, USD1) received by the fee wallet in transactions that also ran the Bloom program.
- **Revenue against fees:** dailyRevenue = dailyFees - dailySupplySideRevenue (referral/cashback payouts, SOL only). Stablecoin fees are 100% revenue. No dailyProtocolRevenue or dailyHoldersRevenue returned.
- **Data source:** `dune_sql`. Solana: one inline Dune query on tokens_solana.transfers (action = 'transfer'), fee wallet 7HeD6sLLqAnKVRuSfc1Ko3BSPMNKWgGTiWLKXJF31vKM, Bloom program b1oomGGqPKGD6errbyfbVMBuzSC8WtAAYo8MwNafWW1 (outer_executing_account). The adapter-level prefetch also runs an EVM Dune query (evms.transactions) and assertDuneSolanaIndexed (throws if window end is under 10h old); neither feeds the Solana number.
- **Off-chain inputs:** All wallet lists are hand-maintained and, per code comments, inferred by the adapter author from on-chain tracing, not confirmed by Bloom: 1 fee wallet, 2 reward relayers, 18 internal wallets, a manual cutoff date for direct payouts, 3 stablecoin mints; token prices from DefiLlama.
- **Heuristics:** Sender exclusion lists (self, relayers, internal wallets); from_owner IS NULL allowed; stablecoin inflows only in txs whose outer_executing_account is the Bloom program (to drop the wallet's own Jupiter swaps and deposits); payouts classified as any relayer outflow to a non-internal wallet; SOL mints '...111' (native) and '...112' (wSOL) both counted.
- **Negative revenue possible:** true - payouts are batched and lag fees; allowNegativeValue: true
- **Dune port:** `direct`. Solana logic is a single inline Dune query; only TIME_RANGE macro substitution and the final fees - payouts subtraction need porting.
- **Text against code:** yes
- **Code:** fees/bloom.ts:50-86 (wallets), 233-342 (query 247-314, revenue 327 and 339). Confidence: high

### 51. Sat Rush

- **Identity:** DefiLlama id `8382`, slug `sat-rush`, parent `None`, sector `MINING`, share 0.11%.
- **Methodology text (Revenue):** Protocol fee retained by the protocol plus the share reserved for token buybacks & burn and for BTC buybacks paid out as staking rewards.
- **Revenue in code:** dailyRevenue = protocolFees + tokenBuybacks + stakingBtcBuybacks, which sums to the full USDC inflow to the treasury PDA in transfers executed under the Satrush program. The split: buybackReserve = inflow * (50 / 150) for transfers at or after timestamp 1789066062 (V2_FEE_RATE_SLOT, else 0); tokenBuybacks = reserve * 0.71; stakingBtcBuybacks = reserve * 0.29; protocolFees = inflow - reserve.
- **Revenue against fees:** dailyFees = revenue + supply side, where supply side = Sat Strike prize share (board PDA inflow * scheduled bps: 208 / 294 / 280 / 264 over 10000 by timestamp) + Epoch vault inflow + 1 BTC vault inflow. dailyProtocolRevenue = protocolFees; dailyHoldersRevenue = the two buyback parts.
- **Data source:** `allium_sql`. Allium solana.assets.transfers, mint = USDC, to_address IN (4 program PDAs), outer_program_id = satRushGBRY2vgapeTAkoxz26vL2cYqyPi6CnBj7Tco. Revenue uses only the treasury PDA FP7MRz61w5HEhFa3s4ifn26A3yQGHVdvPjhqu34jfQPt.
- **Off-chain inputs:** Hardcoded PDAs; hand-maintained fee schedule and timestamps; hardcoded 50/150 buyback share and 0.71/0.29 split (constants in code, not read from the on-chain config account it cites).
- **Heuristics:** outer_program_id filter drops direct transfers into the PDAs; USDC only; adapter is hourly (version 2, pullHourly).
- **Negative revenue possible:** false - inflow sums with positive shares
- **Dune port:** `rewrite`. Equivalent to tokens_solana.transfers filtered by to_owner/to_token_account = treasury PDA, USDC mint and outer_executing_account = program; need to confirm whether the PDA is the owner or the token account on Dune.
- **Text against code:** yes
- **Code:** fees/satrush/index.ts:29-67 (constants), 95-112 (SQL), 127-131, 156-159. Confidence: high

### 52. Hylo Protocol

- **Identity:** DefiLlama id `6493`, slug `hylo-protocol`, parent `parent#hylo`, sector `OTHER`, share 0.11%.
- **Methodology text (Revenue):** The portion kept by the protocol: all user-paid fees, the protocol's share of harvested yield and borrow rate, and Hylo validator income (block rewards, Jito tips, inflation commission).
- **Revenue in code:** dailyRevenue = sum of byOperation[].usd for the day (every operation the API returns, labelled via OPERATION_LABELS or 'Other Fees') plus validatorDay.total SOL when a validator row exists for that day.
- **Revenue against fees:** dailyFees = dailyRevenue + dailySupplySideRevenue (earn pool yield from the digest endpoint). dailyProtocolRevenue = dailyRevenue. No holders revenue.
- **Data source:** `protocol_api`. GET https://api.hylo.so/v1/protocol/fees?from=D&to=D (daily[].byOperation[].usd), https://api.hylo.so/v1/validator/revenue (daily[].total in SOL), and https://api.hylo.so/v1/protocol/digest (markets[].yieldToPool.usd, supply side only). The file also contains fetchFromDune, but fetch() returns fetchFromApi first so the Dune path is unreachable dead code.
- **Off-chain inputs:** Entirely the protocol-run API, including USD valuation and the protocol-vs-pool split of harvested yield; validator income (Jito tips, inflation commission) as reported by Hylo.
- **Heuristics:** none in the live path (throws on non-finite usd).
- **Negative revenue possible:** false - passes through API values (negative only if the API returns one; no allowNegativeValue)
- **Dune port:** `direct`. Live number is API-only, but the same file keeps a ready Dune query 'for on-chain verification' (tokens_solana.transfers into 6 fee-authority owners by mint, hyUSD mints to the earn pool, solana.rewards reward_type='Fee' for validator identity hy1oMaD3ViyJ8i6w1xjP79zAWBBaRd1zWdTW8zYXnwu); its validator leg covers block fee rewards only, so it will not equal the API figure.
- **Text against code:** yes
- **Code:** fees/hylo-protocol/index.ts:29-65 (live), 175-179 (dispatch), 67-173 (unused Dune fallback). Confidence: high for the live path; equivalence of the Dune fallback to the API is unknown (not testable from the repo)

### 53. Marinade Liquid Staking

- **Identity:** DefiLlama id `484`, slug `marinade-liquid-staking`, parent `parent#marinade-finance`, sector `STAKING`, share 0.10%.
- **Methodology text (Revenue):** Amount of 6% staking rewards
- **Revenue in code:** dailyRevenue = .liquid.dailyRevenue from the API, added as lamports of SOL. No rate or formula in code.
- **Revenue against fees:** Both are separate API fields. For fromTimestamp >= 1757030400 (2025-09-05): dailyProtocolRevenue = dailyRevenue * 0.5 and dailyHoldersRevenue = dailyRevenue * 0.5; before that dailyProtocolRevenue = API field and holders = 0.
- **Data source:** `protocol_api`. GET https://stats-api.marinade.finance/v1/integrations/defillama/fees, object .liquid (fields dailyFees, dailyUserFees, dailyRevenue, dailyProtocolRevenue, dailySupplySideRevenue in lamports). No date parameter; runAtCurrTime: true.
- **Off-chain inputs:** Entire figure from Marinade's API; hardcoded 0.5 buyback split and cutoff timestamp.
- **Heuristics:** none in code
- **Negative revenue possible:** false - API passthrough
- **Dune port:** `no`. The adapter contains no on-chain logic; the API returns only a current trailing value with no history.
- **Text against code:** partial - the 6% / 94% rates in the text do not appear in code; values are whatever the API returns
- **Code:** fees/marinade-liquid-staking/index.ts:13-35. Confidence: high

### 54. Maestro

- **Identity:** DefiLlama id `3019`, slug `maestro`, parent `None`, sector `APPS`, share 0.09%.
- **Methodology text (Revenue):** Trading fees kept by Maestro protocol after referral rewards.
- **Revenue in code:** Solana dailyRevenue = fees - referral_rewards, where fees = native SOL transferred to either of the 2 fee addresses from any address that is not one of them, and referral_rewards = native SOL transferred from the fee addresses to the reward relay wallet.
- **Revenue against fees:** dailyRevenue = dailyFees - dailySupplySideRevenue (referral funding). dailyProtocolRevenue = dailyRevenue. No holders revenue.
- **Data source:** `allium_sql`. Solana: Allium solana.assets.transfers with mint = So11111111111111111111111111111111111111112, transfer_type = 'sol_transfer', raw_amount > 0. Fee addresses MaestroUL88UBnZr3wfoN7hqmNWFi3ZYCGqZoJJHE36 and FRMxAnZgkW58zbYcE7Bxqsg99VWpJh6sMP5xLzAWNabN; reward relay BNuebGMyAsrLytsS13whc3qUqbnM9mVwUJcumD31m5zA.
- **Off-chain inputs:** Hand-maintained wallets; code comment says they are from personal research, not Maestro docs (relay identified by tx memo 'maestro referral').
- **Heuristics:** Native SOL only (no wSOL, no SPL tokens); transfers between the two fee addresses excluded; rewards measured when the relay is funded, not when users are paid.
- **Negative revenue possible:** true - relay funding can exceed same-day fees; allowNegativeValue: true
- **Dune port:** `rewrite`. Simple native SOL transfer in/out filters on three wallets; expressible on tokens_solana.transfers (native mint) or solana.account_activity.
- **Text against code:** yes
- **Code:** fees/maestro.ts:24-29, 72-100 (SQL 78-92). Confidence: high

### 55. Streamflow

- **Identity:** DefiLlama id `2608`, slug `streamflow`, parent `None`, sector `OTHER`, share 0.09%.
- **Methodology text (Revenue):** All fees collected by the Streamflow protocols, a portion of which goes towards $STREAM buybacks and distribution to stakers.
- **Revenue in code:** dailyRevenue = dailyFees = Number(point.revenue_usdc) for the row whose day == dateString; throws if the day is not in the window.
- **Revenue against fees:** Equal. dailyProtocolRevenue = revenue_usdc - buyback_usdc; dailyHoldersRevenue = buyback_usdc.
- **Data source:** `protocol_api`. GET https://metabase.internal-streamflow.com/_public/api/v1/stats/revenue-daily?days=365 (fields day, revenue_usdc, buyback_usdc). Rolling 365-day window only.
- **Off-chain inputs:** Entire figure from Streamflow's own Metabase endpoint, already in USD; no on-chain identifiers in the adapter.
- **Heuristics:** none in code
- **Negative revenue possible:** false for dailyRevenue (API passthrough); dailyProtocolRevenue can be negative when buybacks exceed revenue (allowNegativeValue: true)
- **Dune port:** `no`. Protocol-run API only; no wallets or programs to rebuild from.
- **Text against code:** yes
- **Code:** fees/streamflow/index.ts:17-33. Confidence: high

### 56. Mayan DEX Aggregator

- **Identity:** DefiLlama id `5925`, slug `mayan-dex-aggregator`, parent `parent#mayan-finance`, sector `DEX`, share 0.09%.
- **Methodology text (Revenue):** Fees are 10 basis points (0.1%) of the outbound bridge volume through Mayan WH Swap on each chain. Only source chain transactions pay fees.
- **Revenue in code:** dailyRevenue = dailyFees = (sum of outFlow[].volume for chain key 'solana') * FEE_RATE, with FEE_RATE = 0.001. A modelled flat rate on API-reported outbound volume, returned as a plain USD number.
- **Revenue against fees:** Equal. No protocol/holders/supply-side fields.
- **Data source:** `protocol_api`. GET https://explorer-api.mayan.finance/v3/stats/chains-overview?timeRange=24h; response['solana'].outFlow[].volume. runAtCurrTime: true (trailing 24h only, no history).
- **Off-chain inputs:** Mayan explorer API volume (USD); hardcoded 0.001 rate.
- **Heuristics:** Only outbound (source-chain) volume counted; all destination chains summed.
- **Negative revenue possible:** false - volume times positive rate
- **Dune port:** `no`. Depends on the protocol API's USD volume and an assumed flat rate; no programs or events are referenced in the adapter.
- **Text against code:** yes
- **Code:** fees/mayan.ts:14, 45-52, 67-78. Confidence: high

### 57. JupUSD

- **Identity:** DefiLlama id `7217`, slug `jupusd`, parent `parent#jupiter`, sector `OTHER`, share 0.09%.
- **Methodology text (Revenue):** The share of JupUSD reserve yield kept by Jupiter.
- **Revenue in code:** dailyRevenue = netRevenueUsd of the 'jupusd' subproduct row for the day. No formula or on-chain read in code; a file comment says Jupiter's share is paid in USDtb to DKu1jCcDj6cBJ7eVFgXg9LodP4MhGzHAeCVu25j5Bibp from B3q4P4XSmycvoHLaiEjchsGDafFPhKokvHvNRuW29N1y, but the code does not query those wallets.
- **Revenue against fees:** dailyFees = grossRevenueUsd; dailyRevenue = netRevenueUsd; dailySupplySideRevenue = gross - net. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `derived`. helpers/jupiter-stats.ts getJupiterStatsRevenue -> protocol API GET https://api.jup.ag/stats/v1/revenue?breakdown=subproduct&interval=daily&from=D&to=D; rows with subproduct == 'jupusd' (grossRevenueUsd, netRevenueUsd). Throws if day > asOf (API publishes with ~2-day lag).
- **Off-chain inputs:** Entirely Jupiter's stats API (USD, Jupiter's own gross/net accounting).
- **Heuristics:** none in code (throws on null values)
- **Negative revenue possible:** true - allowNegativeValue: true; comment says weekly settlement with the partner can make a day negative
- **Dune port:** `no`. Protocol API passthrough; the two wallets named in the comment could support an independent estimate but that is not what the adapter computes.
- **Text against code:** yes
- **Code:** fees/jupusd.ts:13-22; helpers/jupiter-stats.ts:5, 21-30, 41-59. Confidence: high

### 58. bloXroute

- **Identity:** DefiLlama id `4695`, slug `bloxroute`, parent `None`, sector `OTHER`, share 0.09%.
- **Methodology text (Revenue):** All MEV fees are kept by bloXroute as protocol revenue.
- **Revenue in code:** dailyRevenue = dailyFees = total_collected_sol - total_paid_out_sol, where collected = SUM(balance_change/1e9) over rows with balance_change >= 0 and tx_success on 7 hardcoded addresses, and paid out = SUM(amount/1e9) of transfers of mint ...112 from 40 hardcoded addresses to 8 hardcoded addresses (unlabelled in code; methodology calls this 'routed jito mev fees'). Priced as SOL via CoinGecko.
- **Revenue against fees:** Equal: dailyFees = dailyRevenue = dailyProtocolRevenue (one net number).
- **Data source:** `dune_sql`. Solana: inline Dune query on solana.account_activity (7 collection addresses, native SOL: token_mint_address IS NULL) and tokens_solana.transfers (40 from_owner addresses to 8 to_owner addresses, token_mint_address = So11111111111111111111111111111111111111112).
- **Off-chain inputs:** Three hand-maintained address lists (7 collectors, 40 payers, 8 payees) with no labels or provenance in the file; SOL price.
- **Heuristics:** Only non-negative balance changes on collectors; payout leg has no tx_success filter and filters on the wSOL mint (...112), whereas fees/bloom.ts notes that native SOL transfers carry the ...111 mint in tokens_solana.transfers - if so, native-SOL payouts are not subtracted (not verifiable from the repo).
- **Negative revenue possible:** true - collected minus paid out can go below zero; adapter does not set allowNegativeValue
- **Dune port:** `direct`. Already a self-contained Dune query; only the TIME_RANGE macro needs replacing.
- **Text against code:** yes - 'mev fees ... subtracted routed jito mev fees'
- **Code:** fees/blocxroute.ts:7-73 (payout CTE 9-49, collections 50-64, net 65-67). Confidence: medium - address roles are not documented in code and the mint filter on the payout leg may not capture native SOL

### 59. BlackRock BUIDL

- **Identity:** DefiLlama id `4853`, slug `blackrock-buidl`, parent `parent#securitize`, sector `OTHER`, share 0.08%.
- **Methodology text (Revenue):** Management fees (18-50 bps depending on the blockchain and BUIDL share class)
- **Revenue in code:** Solana dailyRevenue = supply * (bps / 10_000) * (toTimestamp - fromTimestamp) / SECONDS_PER_YEAR, with SOLANA_BPS = 20 and supply = Math.round(snapshot amount) treated as USD (1 BUIDL = $1). A modelled accrual of the management fee; no fee transfer is observed.
- **Revenue against fees:** dailyFees = management fee + modelled yield (supply * (feed dailyYield * 365 + GROSS_REF_BPS 20/10_000) * period/year); dailyRevenue = management fee part only; dailySupplySideRevenue = modelled yield. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `allium_sql`. Solana: Allium solana.raw.spl_token_total_supply, latest snapshot at or before period start for mint GyWgeqpy5GueU2YbkE8xqUeVEokCMMCEeUrfbtMw6phr. (Adapter prefetch also reads Ethereum contract 0xd6156F8177aA1a6E0c5278CE437A9BDB32F203ef latestAnswer() by RPC, used for fees/supply side only.)
- **Off-chain inputs:** Hardcoded 20 bps (source cited as securitize.io / primary market listing); assumes $1 NAV; revenue itself is an off-chain fund fee, estimated.
- **Heuristics:** Supply rounded to whole tokens; supply taken at period start.
- **Negative revenue possible:** false - supply times positive rate
- **Dune port:** `rewrite`. Needs point-in-time total supply of one mint, derivable on Dune as cumulative mints minus burns in tokens_solana.transfers, times a constant; it reproduces a model, not on-chain revenue.
- **Text against code:** yes
- **Code:** fees/securitize/index.ts:116-138, 197-226 (bps 204, SQL 208-215, supply 216). Confidence: high

### 60. Rapid Launch

- **Identity:** DefiLlama id `8550`, slug `rapid-launch`, parent `None`, sector `LAUNCH`, share 0.07%.
- **Methodology text (Revenue):** 86% of collector fees, kept by Rapid Launch after the 14% referral split.
- **Revenue in code:** dailyRevenue = received * (1 - REFERRAL_SHARE) with REFERRAL_SHARE = 0.14, where received = SOL-mint transfers into the 2 fee collectors excluding transfers whose from_address is a collector and transactions signed by a collector. Actual referral payouts to the 4 listed referral wallets are not measured.
- **Revenue against fees:** Fixed share: dailyRevenue = 0.86 * dailyFees; dailySupplySideRevenue = 0.14 * dailyFees. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `allium_sql`. helpers/token.ts getSolanaReceived -> Allium solana.assets.transfers, to_address IN (rapidXMVLw5uBieKHDGvF9k4xSSDXyD2FC5wLTAajaJ, feesEi65EDHZ7jVMPUicJtnCyTnsoqnQB93GHqLZ6BC), mint IN (So11111111111111111111111111111111111111112), SUM(raw_amount).
- **Off-chain inputs:** Hand-set 2 collector wallets; hardcoded 14% referral split inferred from one representative on-chain distribution (per comment); SOL price.
- **Heuristics:** blacklists (from_address NOT IN collectors) and blacklist_signers (signer NOT IN collectors) to drop the 2025-07-05 treasury migration and internal moves; SOL mint only; no check that the sender is a user of the product.
- **Negative revenue possible:** false - inflow times fixed share (comment says the fixed split was chosen to avoid negatives)
- **Dune port:** `rewrite`. Wallet-inflow helper in Allium SQL; same filter is expressible on tokens_solana.transfers (to_owner, from_owner, tx_signer) or solana.account_activity.
- **Text against code:** yes
- **Code:** fees/rapid-launch.ts:11-23, 29-64; helpers/token.ts:463-573. Confidence: high

### 61. Jupiter DCA

- **Identity:** DefiLlama id `5841`, slug `jupiter-dca`, parent `parent#jupiter`, sector `OTHER`, share 0.07%.
- **Methodology text (Revenue):** All DCA fees, kept by Jupiter.
- **Revenue in code:** Current path: dailyRevenue = netRevenueUsd of the 'dca' subproduct from Jupiter's stats API. Historical paths: dailyRevenue = dailyFees = value of all tokens received by the single legacy DCA fee wallet CpoD6tWAsMDeyvVG2q2rD1JbDY6d4AujnvAn2NdrhZV2. A comment says DCA v2 fees (orders settled by keeper gasBidSWW5zmwXs3gn8TG2ijzKkrwpyM7ucwjgDQst6) are only in the API figure.
- **Revenue against fees:** API path: fees = grossRevenueUsd, revenue = netRevenueUsd. On-chain paths: equal. dailyProtocolRevenue = dailyRevenue * jupTreasuryShare (0.5 from 1739750400 / 2025-02-17, else 1); dailyHoldersRevenue = 0 on this listing.
- **Data source:** `mixed`. By date: >= 2026-01-01 (JUPITER_STATS_API_START_TS 1767225600): protocol API https://api.jup.ag/stats/v1/revenue subproduct 'dca' (helpers/jupiter-stats.ts). 2025-02-17 to 2025-12-31: stored result of saved Dune query 9150296 (helpers/queries/jupiter-2025.sql, tokens_solana.transfers into to_owner CpoD6tWAsMDeyvVG2q2rD1JbDY6d4AujnvAn2NdrhZV2 priced with prices.day), column dca_usd. Before 2025-02-17: Allium solana.assets.transfers via getSolanaReceived to the same wallet, all mints.
- **Off-chain inputs:** Current days: entirely Jupiter's stats API (USD). Hardcoded 0.5 treasury share; hand-set fee wallet for history; prices.day / DefiLlama prices for history.
- **Heuristics:** API path: none. History: no sender or mint filter on the fee wallet in the Allium path; jupiter-2025.sql excludes native-version transfers (token_version != 'native') in its base CTE.
- **Negative revenue possible:** false - API passthrough or inflow sums (no allowNegativeValue)
- **Dune port:** `no`. Since 2026-01-01 the figure is a protocol API passthrough that includes DCA v2 keeper-settled fees not otherwise computed in the repo; 2025 history alone is already a Dune query (direct).
- **Text against code:** yes
- **Code:** fees/jupiter-dca.ts:8-31; helpers/jupiter-stats.ts:41-59; fees/jupiter.ts:19-23, 171-175; helpers/queries/jupiter-2025.sql:71, 93. Confidence: high

### 62. Bybit Staked SOL

- **Identity:** DefiLlama id `5179`, slug `bybit-staked-sol`, parent `None`, sector `STAKING`, share 0.07%.
- **Methodology text (Revenue):** Includes withdrawal fees and management fees collected by fee collector
- **Revenue in code:** dailyRevenue = 0.05 * (inflation staking rewards + Jito MEV tips claimed by the pool's stake accounts), in SOL (stakingRevenue ratio: 0.05), plus bbSOL arriving at the fee token account with action != 'mint' (excludeMintsForRevenue: true), priced via CoinGecko id 'bybit-staked-sol'. The 5% is a hardcoded constant on gross rewards; the actual epoch-fee mints to the fee account are deliberately excluded.
- **Revenue against fees:** dailyFees = gross staking rewards + MEV tips + the same non-mint bbSOL fee inflows (revenueFeedback.addToFees: true). Revenue = 5% of rewards + 100% of deposit/withdraw fees; dailySupplySideRevenue = 0.95 * rewards. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `dune_sql`. helpers/queries/sol-lst.sql via factory/solLst.ts config 'bybit-staked-sol': solana.rewards (reward_type='Staking') and jito_tip_distribution_solana.jito_tip_distribution_call_claim on stake accounts from stake_program_solana.stake_call_delegatestake; tokens_solana.transfers into the fee token account. Accounts: reserve 7huMsYqSXb1m4okiAJgQLPTamgHD2GvWhAou7vhzF51r, withdraw authority 3pFTQjRVwcJHSpUNH5n1hx6Jwx7V3EzJDDHaKuwExyGJ, fee token account HcacehDEp8W4wSdy2oi4HgVoSWwMJDr1kZwXUBSuFfKK, mint bbSOL Bybit2vBJGhPF52GBdNaQfUJ6ZpThSgHBobjWZpLPb4B.
- **Off-chain inputs:** Hardcoded 0.05 / 0.95 ratios; four hand-set addresses; SOL and bbSOL prices from CoinGecko.
- **Heuristics:** Mint actions into the fee account excluded; no sender filter on the fee account; inclusive end bound in sol-lst.sql.
- **Negative revenue possible:** false - non-negative sums times positive constants
- **Dune port:** `direct`. Same parameterised Dune SQL file as every LST in the factory; the 0.05 multiplication is the only JS-side step.
- **Text against code:** partial - Revenue text says fees 'collected by fee collector', but the management-fee part is a modelled 5% of rewards, and SupplySideRevenue text says all staking rewards go to stakers while code gives 95%
- **Code:** factory/solLst.ts:491-526 (config), 206-214, 222-268; helpers/queries/sol-lst.sql:11-48. Confidence: high

### 63. HumidiFi

- **Identity:** DefiLlama id `6554`, slug `humidifi`, parent `None`, sector `DEX`, share 0.07%.
- **Methodology text (Revenue):** HumidiFi's estimated daily trading PnL based on net inventory change. May diverge from actual net revenue if HumidiFi hedges inventory off-chain (CEX hedges, funding costs, etc.).
- **Revenue in code:** dailyRevenue = for each token, SUM(token_sold_amount_raw) - SUM(token_bought_amount_raw) across all HumidiFi trades that day (i.e. what traders gave the pool minus what they took), added per mint and priced by DefiLlama at current prices. It is a net inventory change / PnL proxy, not a fee read from the program.
- **Revenue against fees:** Identical object: dailyFees = dailyRevenue = dailyProtocolRevenue.
- **Data source:** `dune_sql`. Inline Dune query on dex_solana.trades WHERE project = 'humidifi' (token_sold_mint_address / token_sold_amount_raw and token_bought_mint_address / token_bought_amount_raw).
- **Off-chain inputs:** Dune's spellbook classification of project = 'humidifi'; token prices from DefiLlama at pricing time. Methodology text notes off-chain hedging is not captured.
- **Heuristics:** No wash/round-trip filter, no token allowlist; unpriced tokens are silently worth zero; net per token so a day's result depends on end-of-day price of the inventory imbalance.
- **Negative revenue possible:** true - net token flows can be negative per token and in total; allowNegativeValue: true
- **Dune port:** `direct`. Already a short Dune query on a public spellbook table; valuation needs a join to a Solana price table.
- **Text against code:** yes
- **Code:** fees/humidifi.ts:11-49 (SQL 14-39, netting 42). Confidence: high

### 64. Privacy Cash

- **Identity:** DefiLlama id `6642`, slug `privacy-cash`, parent `None`, sector `OTHER`, share 0.06%.
- **Methodology text (Revenue):** All of it. Privacy Cash has no liquidity providers, lenders or stakers to pay, so nothing is deducted from fees.
- **Revenue in code:** Solana dailyRevenue = dailyFees = SUM of the fee field decoded from instruction data: 8 bytes little-endian at byte offset 529 before '2025-09-01 01:00:00' and 497 after. Token = wSOL mint for the SOL instruction, else account_arguments[8] (the SPL mint). No rate is applied; the fee is read as recorded in the instruction args.
- **Revenue against fees:** Equal: dailyFees = dailyUserFees = dailyRevenue = dailyProtocolRevenue (labels 'Withdrawal Fees' / 'Withdrawal Fees To Treasury').
- **Data source:** `dune_sql`. Solana leg: Dune solana.instruction_calls WHERE executing_account = '9fhQBbumKEFuXtMBDw8AaQyAjCorLGJQiS3skWZdQyQD', first 8 data bytes IN (0xd995828fdd34fc77 transact SOL, 0x9a42f4cc4ee1a397 transact SPL), tx_success. One combined prefetch query also unions EVM legs (ethereum/base/robinhood .transactions).
- **Off-chain inputs:** Hardcoded program id, two discriminators, byte offsets and the layout-change timestamp; token prices from DefiLlama. No API.
- **Heuristics:** No is_inner filter (top-level and CPI calls both match); deposits carry fee = 0 so are harmless; relies on fixed byte offsets staying valid (already changed once).
- **Negative revenue possible:** false - sum of unsigned fee fields
- **Dune port:** `direct`. Already a Dune query on solana.instruction_calls; drop the EVM legs and the TIME_RANGE macro.
- **Text against code:** yes - text says the fee is read as the exact amount rather than a modelled rate, which is what the code does (the 0.35% schedule is descriptive only, not in code)
- **Code:** fees/privacy-cash/index.ts:42-48, 62-73, 75-104. Confidence: high

### 65. Tree News

- **Identity:** DefiLlama id `6515`, slug `tree-news`, parent `None`, sector `OTHER`, share 0.06%.
- **Methodology text (Revenue):** All tokens burned by users for subscriptions.
- **Revenue in code:** Solana dailyRevenue = dailyFees = SUM(amount) of burn instructions of the token with amount <= 100000 * POWER(10, 8) ('100k cap to remove treasury burns'), divided by 1e8 and priced via CoinGecko id 'tree-capital'.
- **Revenue against fees:** Equal. dailyProtocolRevenue = '0'; dailyHoldersRevenue = dailyFees (100% burned).
- **Data source:** `dune_sql`. Solana: Dune decoded table spl_token_solana.spl_token_call_burn WHERE account_mint = '9gaCDFUN1Kvz1YfocbcowtzZq8PCebdfgT5AmJz5yEVY'.
- **Off-chain inputs:** Hardcoded mint and 100k-token cap; CoinGecko price for 'tree-capital'.
- **Heuristics:** Per-instruction max threshold of 100,000 tokens; only the plain Burn instruction table is read (no burnChecked table, no Token-2022); any burner counts, with no check that the burn is a subscription payment.
- **Negative revenue possible:** false - sum of burn amounts
- **Dune port:** `direct`. Already a single-table Dune query.
- **Text against code:** partial - text also mentions USDC spent to buy and burn; code counts only token burn instructions under the cap, with no USDC leg
- **Code:** fees/tree-news/index.ts:42-67. Confidence: high

### 66. Securitize Tokenized AAA CLO Fund

- **Identity:** DefiLlama id `7196`, slug `securitize-tokenized-aaa-clo-fund`, parent `parent#securitize`, sector `OTHER`, share 0.05%.
- **Methodology text (Revenue):** Includes 0.3% management fees collected by the protocol
- **Revenue in code:** dailyRevenue = currentPrice * totalSupply * MANAGEMENT_FEE * (toTimestamp - fromTimestamp) / ONE_YEAR_IN_SECONDS, with MANAGEMENT_FEE = 0.3 / 100 and currentPrice = feed answer at period end / 1e8. A modelled accrual; no fee transfer is observed. Solana start in code: 2026-06-12.
- **Revenue against fees:** dailyFees = management fee + yield (priceChange * totalSupply); dailyRevenue = management fee only; dailySupplySideRevenue = yield. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `mixed`. Solana supply: Allium solana.raw.spl_token_total_supply, latest snapshot at or before period end for mint u49MwZqu4bHRHRsciaBarHK7JZDYGxuaNnwyMBdEKYk. Price: Ethereum RPC call latestAnswer() on RedStone feed 0xEdC6287D3D41b322AF600317628D7E226DD3add4 at period start and end blocks.
- **Off-chain inputs:** Hardcoded 0.3% rate; NAV comes from an oracle feed on Ethereum (on-chain, but a different chain and contract state, not a Solana table); the fee itself is an off-chain fund charge.
- **Heuristics:** none
- **Negative revenue possible:** false for dailyRevenue (price * supply * rate); dailyFees/supply side can be negative when NAV drops (allowNegativeValue: true)
- **Dune port:** `hard`. Supply can be rebuilt from Solana mints/burns, but the NAV is contract state of an Ethereum oracle read by eth_call, which would need the feed's update events or traces decoded on Dune.
- **Text against code:** yes
- **Code:** fees/stac-clo/index.ts:25-47, 59-76, 85-92. Confidence: high

### 67. Marinade Select

- **Identity:** DefiLlama id `6275`, slug `marinade-select`, parent `parent#marinade-finance`, sector `STAKING`, share 0.05%.
- **Methodology text (Revenue):** Staking rewards collected by Marinade.
- **Revenue in code:** dailyRevenue = .select.dailyRevenue from the API, added as lamports of SOL. No formula in code.
- **Revenue against fees:** Separate API fields. For fromTimestamp >= 1757030400 (2025-09-05): dailyProtocolRevenue = dailyRevenue * 0.5, dailyHoldersRevenue = dailyRevenue * 0.5; otherwise protocol revenue = API field.
- **Data source:** `protocol_api`. GET https://stats-api.marinade.finance/v1/integrations/defillama/fees, object .select (lamports). No date parameter; runAtCurrTime: true.
- **Off-chain inputs:** Entire figure from Marinade's API; hardcoded 0.5 split and cutoff.
- **Heuristics:** none in code
- **Negative revenue possible:** false - API passthrough
- **Dune port:** `no`. No on-chain logic in the adapter; API serves only a current value.
- **Text against code:** yes
- **Code:** fees/marinade-select/index.ts:13-35. Confidence: high

### 68. Anoncoin

- **Identity:** DefiLlama id `7706`, slug `anoncoin`, parent `None`, sector `LAUNCH`, share 0.05%.
- **Methodology text (Revenue):** All the fees are revenue.
- **Revenue in code:** dailyRevenue = dailyFees = SUM(amount) per mint of every token transferred from the Meteora pool authority FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM to the single partner fee claimer wallet BKPxAdgwPHXE3ZPZt5XsAovDgUaUufHgZnSAZ3eRWQNW, priced by DefiLlama. Counted when claimed, not when the trade happened.
- **Revenue against fees:** Equal: dailyFees = dailyRevenue = dailyProtocolRevenue.
- **Data source:** `dune_sql`. helpers/token.ts getSolanaReceivedDune -> Dune tokens_solana.transfers WHERE to_owner = 'BKPxAdgwPHXE3ZPZt5XsAovDgUaUufHgZnSAZ3eRWQNW' AND from_owner IN ('FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM'), grouped by token_mint_address.
- **Off-chain inputs:** Two hand-set addresses; token prices from DefiLlama.
- **Heuristics:** Sender restricted to one pool authority; no mint filter and no tx_success/action filter in the helper, so any token (including launched memecoins, if priced) claimed to the wallet counts.
- **Negative revenue possible:** false - inflow sums
- **Dune port:** `direct`. The helper already emits a one-table Dune query.
- **Text against code:** partial - text says SOL partner fees; code has no mint filter and counts every token from the pool authority
- **Code:** fees/anoncoin/index.ts:5-15; helpers/token.ts:587-660. Confidence: high

### 69. Helio

- **Identity:** DefiLlama id `5007`, slug `helio`, parent `None`, sector `OTHER`, share 0.05%.
- **Methodology text (Revenue):** Total fees paid by users, excluding txs on Solana in which the fee account also sends tokens.
- **Revenue in code:** Solana dailyRevenue = dailyFees = SUM(raw_amount) per mint of all tokens (and SOL) received by the one fee account, excluding every transfer in a transaction in which that same account also sends any token (blacklist_tx_senders: [SOL_WALLET]). The 'Dao Fee Account' JBGUGPmKUEHCpxGGoMowQxoV4c7HyqxEnyrznVPxftqk named in the header comment is not queried.
- **Revenue against fees:** Equal: dailyFees = dailyRevenue = dailyProtocolRevenue.
- **Data source:** `allium_sql`. Solana: helpers/token.ts getSolanaReceived -> Allium solana.assets.transfers WHERE to_address = 'FudPMePeNqmnjMX19zEKDfGXpbp6HAdW6ZGprB5gYRTZ', all mints, with a NOT EXISTS subquery on the same table.
- **Off-chain inputs:** One hand-set wallet; token prices from DefiLlama.
- **Heuristics:** Tx-level exclusion of the wallet's own swaps (SOL to USDC) via NOT EXISTS on from_address = wallet within the same window; no mint allowlist and no sender filter otherwise.
- **Negative revenue possible:** false - inflow sums
- **Dune port:** `rewrite`. Wallet-inflow logic in Allium SQL; expressible on tokens_solana.transfers with an anti-join on tx_id where from_owner = wallet.
- **Text against code:** yes
- **Code:** fees/helio.ts:11-27; helpers/token.ts:463-573 (tx-sender exclusion 536-547). Confidence: high

### 70. Sanctum Reserve

- **Identity:** DefiLlama id `3388`, slug `sanctum-reserve`, parent `parent#sanctum`, sector `OTHER`, share 0.04%.
- **Methodology text (Revenue):** 100% of Reserve + Router fees
- **Revenue in code:** dailyRevenue = dailyFees = SUM of three legs, all added as SOL via CoinGecko: (1) positive SOL balance changes of the reserve fee account in txs containing an Unstake call; (2) same for UnstakeWsol calls not already in (1); (3) COALESCE(token_balance_change, balance_change/1e9) where token_balance_change > 0 on every router (stakedex) fee account. Leg 3 sums LST token units of different mints as if each were 1 SOL and has no tx_success filter.
- **Revenue against fees:** Equal: dailyRevenue = dailyFees; dailyProtocolRevenue = dailyRevenue. Labels are 'Reserve Pool Staking Rewards' / 'Staking Rewards To Protocol' although the query measures unstake and router fees.
- **Data source:** `dune_sql`. Inline Dune query: solana.account_activity for address EeQmNqm1RcQnee8LTyx6ccVG9FnR8TezQuw2JXq2LC1T joined on tx_id to sanctum_unstake_solana.unstake_call_unstake and sanctum_unstake_solana.unstake_call_unstakewsol; plus solana.account_activity for addresses listed in the community materialized table dune.sanctumso.result_stakedex_fee_accounts (column fee_account).
- **Off-chain inputs:** The router fee-account list lives in a user-owned Dune table (dune.sanctumso.result_stakedex_fee_accounts) whose definition is not in the repo; one hardcoded reserve fee address; SOL price.
- **Heuristics:** Positive balance changes only; a join to account_activity can multiply rows if a tx has several unstake calls (no DISTINCT); LSTs valued 1:1 with SOL.
- **Negative revenue possible:** false - positive balance changes only
- **Dune port:** `direct`. Already Dune SQL, but it depends on the Sanctum-maintained result table dune.sanctumso.result_stakedex_fee_accounts staying public and current.
- **Text against code:** partial - Revenue '100% of Reserve + Router fees' matches the query, but the list's UserFees/ProtocolRevenue/SupplySide texts (management and performance fees, generated yield) and the breakdown labels (staking rewards) do not correspond to anything in this code
- **Code:** fees/sanctum/index.ts:27-95 (SQL 31-85, revenue 91-92). Confidence: medium - contents and maintenance of dune.sanctumso.result_stakedex_fee_accounts are unknown from the repo

### 71. Imperial

- **Identity:** DefiLlama id `9300`, slug `imperial`, parent `None`, sector `PERPS`, share 0.04%.
- **Methodology text (Revenue):** Imperial's trading fee on every open and close (0.5 bps of notional until September 22, 2026, 1 bps since).
- **Revenue in code:** dailyRevenue = SUM(fee) / 1e6 added as a USD value, where fee is the platform fee field of every fill log line of the one Imperial program. No fee rate is hardcoded; the amount is read from the log. Throws if a day has zero fills or any unparsed fill line.
- **Revenue against fees:** dailyFees = platform fee + builder fee; dailyRevenue = platform fee only; dailySupplySideRevenue = builder fee. dailyProtocolRevenue = dailyRevenue. No holders revenue.
- **Data source:** `dune_sql`. Dune solana.instruction_calls, executing_account = ARmavNtb6xs7SpH3geahw434fwTrVw5BSvJf36CAbWKB, tx_success, first data byte IN (0x04 ACCEPT, 0x17 PRIME_EXECUTE); log_messages unnested and parsed: text lines 'Program log: SunriseAccept ...' (regex fee=, builder_fee=, filled_size_usd=) or 'Program data:' events tagged c25yQWNwdDE= / c25yQWNwdDI= (184 / 192 bytes, u64 LE at offsets 16 notional, 112 fee, 128 builder_fee).
- **Off-chain inputs:** none (fee units are treated as USD with 6 decimals, no price feed; program id, instruction bytes and event layout are hardcoded)
- **Heuristics:** SELECT DISTINCT on log message text (identical lines in a window collapse); only ACCEPT and PRIME_EXECUTE instructions, so liquidations are excluded; assertDuneSolanaIndexed refuses windows ending less than 10 hours ago.
- **Negative revenue possible:** false: sum of unsigned fee fields
- **Dune port:** `direct`. The adapter is a single DuneSQL query over solana.instruction_calls; replace TIME_RANGE with a block_time filter.
- **Text against code:** yes: the 0.5 bps / 1 bps rates in the text are not in code, the code reads the charged fee from logs
- **Code:** dexs/imperial/index.ts:25-52 (SQL), 61-74 (revenue). Confidence: high

### 72. Jupiter Limit

- **Identity:** DefiLlama id `7561`, slug `jupiter-limit`, parent `parent#jupiter`, sector `DEX`, share 0.04%.
- **Methodology text (Revenue):** All limit order fees, kept by Jupiter.
- **Revenue in code:** (a) dailyRevenue = netRevenueUsd of subproduct limit_order; dailyFees = grossRevenueUsd. (b)/(c) dailyRevenue = dailyFees = USD of transfers into v1 fee wallet H3vkQqNVWySTD4c1Y91wtoT5iwxKSVtVLfC2rD8SgwTN (excluding from itself) plus transfers from fee vault 27ZASRjinQgXKsrijKqb9xyRnH6W5KWgLSDveRghvHqc to 7JQeyNK55fkUPUmEotupBFpiBGpgEQYLe8Ht1VdSfxcP; in (b) also net inflows to 24 Jupiter fee-authority owners in txs signed by keeper gasAx5Y917MYdmdnwiomwYDhmDKNGDJnN1MmEbxVdVw.
- **Revenue against fees:** On-chain regimes: dailyRevenue = dailyFees. API regime: revenue = API net, fees = API gross. dailyProtocolRevenue = dailyRevenue * jupTreasuryShare, which is 0.5 from JUP_BUY_BACK_START_TIME = 1739750400 (2025-02-17) and 1 before. dailyHoldersRevenue = 0 (buybacks booked on the Jupiter Aggregator listing).
- **Data source:** `mixed`. Three date regimes. (a) startOfDay >= 1767225600 (2026-01-01), i.e. current: Jupiter API https://api.jup.ag/stats/v1/revenue?breakdown=subproduct&interval=daily, rows with subproduct 'limit_order' (helpers/jupiter-stats.ts). (b) 2025-02-17 to 2025-12-31: stored results of saved Dune query 9150296 (SQL in helpers/queries/jupiter-2025.sql, tokens_solana.transfers + prices.day), columns limit_usd and limit_v1_usd. (c) before 2025-02-17: Allium solana.assets.transfers usd_amount.
- **Off-chain inputs:** Current regime depends entirely on Jupiter's own stats API (published with a two-day lag, asOf check). Hardcoded 0.5 treasury share. In 2025 regime: hand-maintained list of 24 fee-authority owners and Dune prices.day (tokens without a price dropped).
- **Heuristics:** 2025 SQL: per-tx per-account netting with HAVING SUM(delta) > 0; wSOL counted only in accounts that also send; txs signed by 7JQey.. (sweeps) excluded; token_version != 'native'. API regime: none visible.
- **Negative revenue possible:** false: on-chain paths sum positive transfers; API path passes netRevenueUsd through with no sign check and the adapter does not set allowNegativeValue
- **Dune port:** `no`. For every day from 2026-01-01 the number is Jupiter's API value; the 2025 Dune SQL in helpers/queries/jupiter-2025.sql can be re-dated as an on-chain proxy but is not what the adapter reports now.
- **Text against code:** partial: text says all limit order fees are revenue; in the API regime revenue is the API's net figure, which the code does not force equal to gross
- **Code:** fees/jupiter-limit.ts:10-64; helpers/jupiter-stats.ts:41-60; fees/jupiter.ts:19-23,170-174; helpers/queries/jupiter-2025.sql:61-93. Confidence: high

### 73. deBridge

- **Identity:** DefiLlama id `1462`, slug `debridge`, parent `None`, sector `OTHER`, share 0.04%.
- **Methodology text (Revenue):** Fees are distributed to deBridge protocol.
- **Revenue in code:** dailyRevenue = dailyFees = sum of totalProtocolFeeUsd over API rows whose give (source) chain is Solana. No on-chain read in the adapter.
- **Revenue against fees:** dailyRevenue = dailyFees = dailyUserFees. dailyProtocolRevenue = dailyFees if startTimestamp <= 1750550400 else '0'. dailyHoldersRevenue (Solana chain only) = treasury API 'amount' for that date, valued as CoinGecko token 'debridge'; it is not derived from dailyRevenue and can differ from it.
- **Data source:** `protocol_api`. https://stats-api.dln.trade/api/Satistics/getDaily?dateFrom=D&dateTo=D (dailyData rows, field totalProtocolFeeUsd, filtered by giveChainId.bigIntegerValue = 7565164 for Solana). Holders revenue: https://treasury-api.debridge.foundation/reserves/accumulation?aggregationType=incremental&startDate=2024-01-01&endDate=D.
- **Off-chain inputs:** deBridge-run stats API (already in USD) and deBridge foundation treasury API; CoinGecko price of DBR for holders revenue; hardcoded cutoff 1750550400.
- **Heuristics:** none
- **Negative revenue possible:** false: sum of API fee values, no subtraction
- **Dune port:** `no`. Revenue is taken from deBridge's API in USD; the adapter contains no program ids or fee wallets to rebuild it on-chain.
- **Text against code:** partial: Revenue text agrees; ProtocolRevenue text says fees go to treasury 'from 20th june 2025' while the code sets protocol revenue to 0 after 1750550400 (2025-06-22 UTC) and to all fees before
- **Code:** fees/dln/index.ts:40-44, 46-63, 65-85. Confidence: high

### 74. Sentora Curator

- **Identity:** DefiLlama id `6807`, slug `sentora-curator`, parent `parent#sentora`, sector `LENDING`, share 0.04%.
- **Methodology text (Revenue):** Performance and management fees retained by Sentora as the curator. For BoringVaults, only Sentora's share of the vault performance fee is counted. For EtherFi supervised loans, Sentora's 10% performance fee on the weETH restaking yield (the borrow/redeploy spread is not included). For the Aave V4 hub, Sentora's 50% of the hub liquidity fee.
- **Revenue in code:** Per Kamino kvault: perfFee = (last interest - first interest in window) * 10^decimals * performanceFeeBps/1e4; mgmtFee = state.prevAum * managementFeeBps/1e4 * elapsed / (365*24*60*60). dailyRevenue = perfFee + mgmtFee in the vault token. Fee rates come from the Kamino API, not constants; 1 vault blocklisted.
- **Revenue against fees:** dailyFees = gross interest + mgmtFee; dailyRevenue = perfFee + mgmtFee; dailySupplySideRevenue = interest - perfFee. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `mixed`. Solana chain only uses accrueKamino. Vault list: https://services.vaults.sentora.com/vaults (cached via getConfig), filtered blockchain.chainId = 'Solana' and protocol = 'kamino'. Per vault: https://api.kamino.finance/kvaults/vaults/{vault} (state.tokenMint, tokenMintDecimals, performanceFeeBps, managementFeeBps, prevAum) and /kvaults/vaults/{vault}/metrics/history?start=&end= (cumulative 'interest'). No RPC or SQL on Solana.
- **Off-chain inputs:** Sentora vault-list API, Kamino API (interest history, fee bps, prevAum), KAMINO_VAULT_BLOCKLIST = ['2tmMcVv2Ene7wFGebPivhwYhAZyjaJoibMz1GYVaXsB1'], DefiLlama token prices. prevAum is the current API state, also used for historical dates.
- **Heuristics:** Interest delta counted only if > 0 and at least 2 history points in the window; blocklist of one vault (Sentora JitoSOL); vaults enumerated from the current API list.
- **Negative revenue possible:** false: on the Solana path only positive interest deltas and positive mgmt fees are added (adapter-level allowNegativeValue applies to EVM paths)
- **Dune port:** `no`. Solana revenue is computed from Kamino's and Sentora's APIs (cumulative interest and fee settings), not from on-chain transfers or events.
- **Text against code:** partial: generic text (performance and management fees retained) fits, but the code accrues fees from API interest and AUM rather than observing collected fees, and whether Kamino 'interest' is in token units is not shown in the repo
- **Code:** fees/sentora.ts:38-40, 389-438, 446-457. Confidence: medium: units of the Kamino API 'interest' and 'prevAum' fields cannot be verified from the repo

### 75. Save

- **Identity:** DefiLlama id `458`, slug `save`, parent `parent#save-protocol`, sector `LENDING`, share 0.04%.
- **Methodology text (Revenue):** 20% interest spread, 80% of origination/flash loan fees, 30% of liquidation penalties
- **Revenue in code:** dailyRevenue = protocolOriginationFees + protocolFlashLoanFees + protocolSpreadFees + protocolLiquidationTakeRate, all read as USD from the Save (Solend) API. No split percentages exist in code; the API already returns the protocol portions.
- **Revenue against fees:** dailyFees = (liquidityProviderInterest + protocolSpreadFees) + (host + protocol origination) + (host + protocol flash loan) + protocolLiquidationTakeRate + closeFees. dailyRevenue = the four protocol* fields. dailySupplySideRevenue = LP interest + host fees. closeFees are in fees but in neither revenue nor supply side. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `protocol_api`. https://api.solend.fi/stats/daily-fees?ts={endTimestamp} — fields protocolOriginationFees, protocolFlashLoanFees, protocolSpreadFees, protocolLiquidationTakeRate, hostOriginationFees, hostFlashLoanFees, liquidityProviderInterest, closeFees (USD).
- **Off-chain inputs:** Protocol-run API returning pre-aggregated USD values; no on-chain data in the adapter.
- **Heuristics:** none
- **Negative revenue possible:** false: sum of four API fields, no subtraction (a negative API value would pass through)
- **Dune port:** `no`. All numbers come from api.solend.fi; the adapter has no program or account references to recompute interest spread and liquidation take on-chain.
- **Text against code:** partial: the 20% / 80% / 30% shares in the text are not in code, the code only sums the API's protocol fields
- **Code:** fees/solend.ts:24-26, 48-52. Confidence: high

### 76. Sanctum Infinity

- **Identity:** DefiLlama id `4368`, slug `sanctum-infinity`, parent `parent#sanctum`, sector `DEX`, share 0.04%.
- **Methodology text (Revenue):** Infinity fees going to Sanctum
- **Revenue in code:** SQL returns infv2_fees = minted INF / 1e9 * 20 and infv1_fees = fee-account inflow * 10. dailyRevenue = infv1_fees * 0.1 (as SOL via CoinGecko 'solana') + round(infv2Raw * 0.05) of INF mint 5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm. Net effect for v2: revenue = INF minted by withdrawProtocolFeesV2, booked on the withdrawal day.
- **Revenue against fees:** v2: dailyFees = 20 x minted INF, dailyRevenue = 5% of fees, dailySupplySideRevenue = 95%. v1: fees = 10 x fee-account inflows, revenue 10%, supply side 90%. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `dune_sql`. Live path (startOfDay > 1793836800, 2026-11-05): Dune solana.instruction_calls, executing_account = 5ocnV1qiCgaQR8Jb8xWnVbApfaygJ8tNoZfgPwsgx9kx, data = 0x19 (withdrawProtocolFeesV2), amount = u64 LE at bytes 2-9 of inner_instructions[1].data (INF minted). Legacy v1 leg: solana.account_activity token_balance_change > 0 for addresses in dune.sanctumso.result_infinity_fee_accounts, only block_time < 2026-03-17. Days 2026-03-28..2026-11-05: stored results of saved Dune query 9081359. Days before 2026-03-28 throw.
- **Off-chain inputs:** Hardcoded multipliers 10 / 20 and shares 0.1 / 0.05; user-owned Dune view dune.sanctumso.result_infinity_fee_accounts (now empty per code comment); saved Dune query 9081359 for cached history; DefiLlama price of INF.
- **Heuristics:** Revenue is recognized only when protocol fees are withdrawn, so it is lumpy (0 on days without a withdrawal). No tx_success filter in the v2 leg. Assumes the mint is always inner_instructions[1].
- **Negative revenue possible:** false: sums of positive balance changes and minted amounts
- **Dune port:** `direct`. The v2 leg is already a DuneSQL query over solana.instruction_calls; only the v1 leg depends on a private materialized view and is dead for current dates.
- **Text against code:** yes: 'Infinity fees going to Sanctum'; the generic ProtocolRevenue text 'percentage of swap fees' is looser than the code (5% of total yield, booked at withdrawal)
- **Code:** fees/sanctum-infinity/index.ts:36-41, 47, 50-105, 111-122. Confidence: high

### 77. GeckoTerminal

- **Identity:** DefiLlama id `6724`, slug `geckoterminal`, parent `None`, sector `APPS`, share 0.03%.
- **Methodology text (Revenue):** All fees collected by GeckoTerminal.
- **Revenue in code:** dailyRevenue = dailyFees = every token transfer of any mint into the single wallet 3h5SPEzotUQDznpgCQev8jpDnBCtLkRj4PH997517C5j during the window, priced by DefiLlama. 1 fee wallet, no rate constants.
- **Revenue against fees:** dailyRevenue = dailyProtocolRevenue = dailyFees (same object).
- **Data source:** `allium_sql`. Solana: helpers/token.ts getSolanaReceived -> Allium solana.assets.transfers, SUM(raw_amount) GROUP BY mint WHERE to_address IN ('3h5SPEzotUQDznpgCQev8jpDnBCtLkRj4PH997517C5j'). (EVM chains use a Coinbase Commerce helper, out of scope.)
- **Off-chain inputs:** Hand-maintained single wallet address; DefiLlama token prices.
- **Heuristics:** none (no mint allowlist, no sender or signer blacklist, no self-transfer exclusion)
- **Negative revenue possible:** false: inflows only
- **Dune port:** `rewrite`. Plain wallet-inflow sum; equivalent to tokens_solana.transfers WHERE to_owner = wallet (the repo already has getSolanaReceivedDune with that shape).
- **Text against code:** yes
- **Code:** fees/geckoterminal.ts:6-9; helpers/token.ts:463-572. Confidence: high

### 78. PagCrypto

- **Identity:** DefiLlama id `7428`, slug `pagcrypto`, parent `None`, sector `OTHER`, share 0.03%.
- **Methodology text (Revenue):** Revenue represents fees collected by PagFinance from fiat to crypto settlements.
- **Revenue in code:** dailyRevenue = dailyFees = all transfers of the 9 allowlisted mints into the one Solana treasury wallet 5XvzUs92L7G4picBJchfatM25RcR93oE3h8xGRZe7462. No fee rate; every inflow is treated as a fee.
- **Revenue against fees:** dailyRevenue = dailyProtocolRevenue = dailyFees.
- **Data source:** `allium_sql`. Solana: getSolanaReceived -> Allium solana.assets.transfers WHERE to_address = '5XvzUs92L7G4picBJchfatM25RcR93oE3h8xGRZe7462' AND mint IN (USDT, USDC, PYUSD, USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA, HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr EURC, CWE8jPTUYhdCTZYWPTe1o5DFqfdjzWKc9WKz6rSjQUdG LINK, JUP, SKRbvo6Gf7GondiT3BbTfuRDPqLWei4j2Qy2NPGZhW3, plus ADDRESSES.solana.SOL).
- **Off-chain inputs:** Hand-maintained treasury address and token allowlist; DefiLlama prices.
- **Heuristics:** Mint allowlist of 9 tokens; no sender blacklist, so any deposit of those tokens to the treasury (including non-fee funding) counts as revenue.
- **Negative revenue possible:** false: inflows only
- **Dune port:** `rewrite`. Wallet-inflow sum with a mint filter; maps to tokens_solana.transfers on to_owner and token_mint_address.
- **Text against code:** partial: text says fees from fiat-to-crypto settlements; code counts all allowlisted inflows to the treasury without isolating settlement fees
- **Code:** fees/pagcrypto/index.ts:12-25, 116-124, 126-139; helpers/token.ts:463-572. Confidence: high

### 79. Manifest Trade

- **Identity:** DefiLlama id `5349`, slug `manifest-trade`, parent `None`, sector `DEX`, share 0.03%.
- **Methodology text (Revenue):** All SOL received by the Manifest fee collector is kept by the protocol: per-order wrapper and advanced-order fees, forfeited gas deposits, released account deposits and direct user payments.
- **Revenue in code:** dailyRevenue = dailyFees = sum of positive SOL balance changes of the collector in txs classified as: 'wrapper' (signer = collector and wrapper program wMNFSTkir3HgyZTsB7uqu3i7FA73grFCptPXgrZjksL in keys), 'market' (signer = collector and MNFSTqtC93rEfYHB6hF82sKdZpUDFWkViLByLd1k1Ms in keys), 'direct' (other signer and any of Manifest / wrapper / UI wrapper UMnFStVeG1ecZFc2gc5K3vFy3sMpotq8C91mXBQDGwh in keys). 1 collector, 3 program ids.
- **Revenue against fees:** dailyRevenue = dailyProtocolRevenue = dailyFees (clones).
- **Data source:** `allium_sql`. Allium solana.raw.transactions (signer, account_keys, pre_balances, post_balances, success): lamport balance delta of collector B6dmr2UAn2wgjdm3T4N1Vjd8oPYRRTguByW7AEngkeL6 per successful tx. solana.assets.transfers is used only as an indexing-lag check.
- **Off-chain inputs:** Hardcoded collector and program ids; DefiLlama SOL price.
- **Heuristics:** Only delta > 0; txs containing BPFLoaderUpgradeab1e11111111111111111111111 are excluded (upgrade rent refunds); inflows in txs that touch none of the three programs are dropped; includes released rent deposits as revenue.
- **Negative revenue possible:** false: only positive deltas are summed
- **Dune port:** `rewrite`. Same logic is expressible with Dune solana.account_activity (balance_change of the collector) joined to solana.transactions for signer and account_keys.
- **Text against code:** yes
- **Code:** fees/manifest-trade/index.ts:8-12, 22-55, 61-70. Confidence: high

### 80. CardsIQ

- **Identity:** DefiLlama id `9532`, slug `cardsiq`, parent `None`, sector `CARDS`, share 0.03%.
- **Methodology text (Revenue):** All fees partners pay on card buyback settlements, kept by CardsIQ.
- **Revenue in code:** dailyRevenue = dailyFees = SUM(raw_amount) of USDC transfers into the fee wallet from any sender other than the fee wallet itself and treasury BGx64qJyoNx9GjuPsVLPLKqLeKW9HsXd9THEZ4Wgcv37. 1 fee wallet; no rate constant.
- **Revenue against fees:** dailyRevenue = dailyProtocolRevenue = dailyUserFees = dailyFees.
- **Data source:** `allium_sql`. Allium solana.assets.transfers, mint = USDC, to_address = fee wallet 8zyBnSAbfmUTEPTsdVChxfWxjDkskiZpCMKy6u6T9p4H.
- **Off-chain inputs:** Hardcoded fee wallet and treasury addresses; USDC price.
- **Heuristics:** Sender exclusion list of 2 addresses (fee wallet, treasury); USDC only; settlement defined as (txn_id, from_address) pairs that paid the fee wallet.
- **Negative revenue possible:** false: inflows only
- **Dune port:** `rewrite`. USDC inflow to one wallet with two excluded senders; maps to tokens_solana.transfers on to_owner / from_owner.
- **Text against code:** yes
- **Code:** dexs/cardsiq/index.ts:8-10, 16-34, 36-47. Confidence: high

### 81. Forward Industries SOL

- **Identity:** DefiLlama id `7160`, slug `forward-industries-sol`, parent `None`, sector `STAKING`, share 0.03%.
- **Methodology text (Revenue):** Includes withdrawal fees and management fees collected by fee collector
- **Revenue in code:** dailyRevenue = all LST tokens arriving at the pool's fee token account (mints and transfers, since excludeMintsForRevenue is not set), amount/1e9 re-scaled by 1e9 and added as the LST mint. stakingRevenue is disabled (ratio 0), so no share of staking rewards is imputed.
- **Revenue against fees:** Independent of fees: dailyFees = staking rewards + Jito MEV tips (SOL) + LST 'transfer'-action inflows to the fee account (dailyUserFees row, because addToFees is false). dailyRevenue = fee-account inflows in LST. dailyProtocolRevenue = dailyRevenue. No supply-side or holders fields.
- **Data source:** `dune_sql`. factory/solLst.ts config 'forward-ind-staked-sol' (simpleConfig) + helpers/queries/sol-lst.sql. Revenue row: Dune tokens_solana.transfers WHERE to_token_account = '65Yk58ozpXDEgywHewvP1Z7KWhW4w7aSftwiDrsj48V8' AND token_mint_address = 'cPQPBN7WubB3zyQDpzTK2ormx1BMdAym9xkrYUJsctm'. Fees rows: solana.rewards (reward_type 'Staking') for stake accounts from stake_program_solana.stake_call_delegatestake with stakeAuthority 3ndMuPC9Cz5VC4RJkpoPaZz6Px6eVXtRenw9Yi1o2xnA plus reserve FDjBN7LDysGEDvyy4hgh8sSP9ugVyGAS7spoYBkUnbTb; jito_tip_distribution_solana.jito_tip_distribution_call_claim.
- **Off-chain inputs:** Hardcoded pool addresses (reserve, withdraw authority, fee token account, mint); DefiLlama price of the LST mint.
- **Heuristics:** No action filter on the revenue row, so epoch-fee mints and withdrawal-fee transfers both count; window end is inclusive (block_time <= end).
- **Negative revenue possible:** false: inflows only
- **Dune port:** `direct`. helpers/queries/sol-lst.sql is DuneSQL; substitute the four pool parameters and the time window.
- **Text against code:** yes
- **Code:** factory/solLst.ts:343-352, 624-635, 201-316; helpers/queries/sol-lst.sql:36-48. Confidence: high

### 82. Drift Staked SOL

- **Identity:** DefiLlama id `5046`, slug `drift-staked-sol`, parent `parent#drift`, sector `STAKING`, share 0.02%.
- **Methodology text (Revenue):** Includes withdrawal fees and management fees collected by fee collector
- **Revenue in code:** dailyRevenue = 0.025 * (staking rewards + Jito MEV tips claimed by the pool's stake accounts), in SOL, plus non-mint dSOL transfers into the fee token account valued via CoinGecko id 'drift-staked-sol'. The 2.5% epoch fee is imputed with the constant ratio 0.025, not read from fee-account mints.
- **Revenue against fees:** dailyFees = staking rewards + MEV tips + the same fee-account transfers (addToFees true). dailyRevenue = 2.5% of rewards + those transfers. dailySupplySideRevenue = 0.975 * rewards. dailyProtocolRevenue = dailyRevenue; dailyHoldersRevenue = 0.
- **Data source:** `dune_sql`. factory/solLst.ts config 'drift-staked-sol' + helpers/queries/sol-lst.sql. Dune tokens_solana.transfers to fee token account (5NJUMVJPVxN5huLKQ7tNxBv7LHxHDLwREUym5ekfdSgD when startOfDay <= 1762646400, else 4ipvqrPR7dvkRPJ9iHhAxY7NfcgCSrZw5KLH3K8aAbCM) of mint dSOL (Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ) with action != 'mint'; solana.rewards + stake_program_solana.stake_call_delegatestake (authority 6727ZvQ2YEz8jky1Z9fqDFG5mYuAvC9G34o2MxwzmrUK, reserve 4RjzgujRmdadbLjyh2L1Qn5ECsQ1qfjaapTfeWKYtsC3); jito_tip_distribution_solana.jito_tip_distribution_call_claim.
- **Off-chain inputs:** Hardcoded ratios 0.975 / 0.025, pool addresses, fee-account switch timestamp 1762646400; CoinGecko prices for SOL and dSOL.
- **Heuristics:** excludeMintsForRevenue adds "AND action!='mint'" so minted epoch fees are dropped and replaced by the imputed 2.5%; inclusive end bound; stake-account set is every account ever delegated by the pool authority.
- **Negative revenue possible:** false: sums of rewards and inflows
- **Dune port:** `direct`. Already DuneSQL (helpers/queries/sol-lst.sql); apply the 0.025 ratio and the fee-account switch in the query.
- **Text against code:** partial: text says management fees 'collected by fee collector'; code imputes them as a fixed 2.5% of staking rewards and excludes the actual fee mints
- **Code:** factory/solLst.ts:567-610, 201-316; helpers/queries/sol-lst.sql:11-48. Confidence: high

### 83. Kamino Liquidity

- **Identity:** DefiLlama id `2062`, slug `kamino-liquidity`, parent `parent#kamino-finance`, sector `LENDING`, share 0.02%.
- **Methodology text (Revenue):** Part of fees earned by providing liquidity to pools going to the protocol
- **Revenue in code:** dailyRevenue = KaminoLiquidityRevenueUsd from the Allez Labs API for that day, added as USD. No formula, rates or addresses in code.
- **Revenue against fees:** dailyFees = KaminoLiquidityFeesUsd; dailyRevenue = KaminoLiquidityRevenueUsd; dailySupplySideRevenue = fees - revenue. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `third_party_api`. https://allez-xyz--kamino-fees-api-get-fees-lifetime-kamino.modal.run (Allez Labs endpoint hosted on Modal); the row with day = dateString, fields KaminoLiquidityRevenueUsd and KaminoLiquidityFeesUsd.
- **Off-chain inputs:** Third-party aggregated API (which itself uses the Kamino API per the methodology text); values already in USD.
- **Heuristics:** none
- **Negative revenue possible:** true: API values pass through unchecked, supply side is fees minus revenue, and the adapter sets allowNegativeValue: true
- **Dune port:** `no`. The number is a pre-computed third-party API field; the repo holds no on-chain definition of it.
- **Text against code:** yes: but the share going to the protocol is not defined anywhere in code
- **Code:** fees/kamino-liquidity/index.ts:7, 12-29. Confidence: high

### 84. Smithii

- **Identity:** DefiLlama id `6349`, slug `smithii`, parent `None`, sector `LAUNCH`, share 0.02%.
- **Methodology text (Revenue):** All fees are collected by smithii.io protocol.
- **Revenue in code:** dailyRevenue = dailyFees = every token transfer of any mint into the single wallet 5KgfWjGePnbFgDAuCqxB5oymuFxQskvCtrw6eYfDa7fj. 1 fee wallet, no rate constants.
- **Revenue against fees:** dailyRevenue = dailyProtocolRevenue = dailyFees.
- **Data source:** `allium_sql`. Solana: getSolanaReceived -> Allium solana.assets.transfers WHERE to_address = '5KgfWjGePnbFgDAuCqxB5oymuFxQskvCtrw6eYfDa7fj', all mints. (EVM uses ServicePaid event logs, Sui uses GraphQL RPC; out of scope.)
- **Off-chain inputs:** Hand-maintained wallet address; DefiLlama prices.
- **Heuristics:** none (no mint, sender or signer filters)
- **Negative revenue possible:** false: inflows only
- **Dune port:** `rewrite`. Plain wallet-inflow sum; maps to tokens_solana.transfers WHERE to_owner = wallet.
- **Text against code:** yes
- **Code:** fees/smithii/index.ts:47-57; helpers/token.ts:463-572. Confidence: high

### 85. HawkFi

- **Identity:** DefiLlama id `2511`, slug `hawkfi`, parent `None`, sector `LENDING`, share 0.02%.
- **Methodology text (Revenue):** 8% performance fee on LP yield and rebalance fees, collected by HawkFi protocol treasury.
- **Revenue in code:** dailyRevenue = dailyProtocolRevenue = all token transfers into the fee wallet in transactions signed by the HawkFi keeper. 1 fee wallet, 1 signer. dailyFees is back-computed as revenue * (1 / 0.08).
- **Revenue against fees:** dailyRevenue is the measured quantity; dailyFees = revenue / 0.08; dailySupplySideRevenue = dailyFees * 0.92.
- **Data source:** `allium_sql`. Allium solana.assets.transfers WHERE to_address = '4K3a2ucXiGvuMJMPNneRDyzmNp6i4RdzXJmBdWwGwPEh' AND signer = 'HAWK3BVnwptKRFYfVoVGhBc2TYxpyG9jmAbkHeW9tyKE', SUM(raw_amount) GROUP BY mint.
- **Off-chain inputs:** Hardcoded fee wallet, keeper signer and the 0.08 performance-fee constant (affects fees, not revenue); DefiLlama prices for arbitrary mints.
- **Heuristics:** Signer filter (only txs signed by HAWK3B..); any mint counted.
- **Negative revenue possible:** false: inflows only
- **Dune port:** `rewrite`. Wallet-inflow sum with a signer filter; maps to tokens_solana.transfers on to_owner and tx_signer.
- **Text against code:** yes
- **Code:** fees/hawkfi.ts:25-26, 32-54. Confidence: high

### 86. BONKbot

- **Identity:** DefiLlama id `4227`, slug `bonkbot`, parent `parent#bonkfun`, sector `APPS`, share 0.02%.
- **Methodology text (Revenue):** Trading fees kept by Bonk Bot after referral rewards are paid.
- **Revenue in code:** dailyRevenue = SUM(fee_usd) from bonkbot_solana.bot_trades minus referral rewards: SOL sent from the fee wallet to the reward wallet (since solRewardsStart = 1750896000), or before that BONK sent from the reward wallet to recipients other than fee wallet, reward wallet and 5 internal wallets.
- **Revenue against fees:** dailyFees = bot_trades fee_usd; dailySupplySideRevenue = referral rewards; dailyRevenue = fees - supply side; dailyProtocolRevenue = dailyRevenue.
- **Data source:** `dune_sql`. Dune bonkbot_solana.bot_trades (fee_usd, is_last_trade_in_transaction = true); tokens_solana.sol_transfers (action 'transfer', from_owner = fee wallet ZG98FUCjb8mJ824Gbs6RsgVmr1FhXb2oNiJHa2dwmPd, to_owner = reward wallet 84DGj4Qpypcaa5uxdzphYzkutEUTvxLWSuWq3BoJLxkp, from 2025-06-26); tokens_solana.transfers (BONK out of the reward wallet, before 2025-06-26). Days up to 1782172800 (2026-06-23) read stored results of saved Dune query 7788884; later days run the live SQL.
- **Off-chain inputs:** Fee definition lives in the Dune spellbook table bonkbot_solana.bot_trades (its fee logic is not in this repo); hand-maintained wallet lists (1 fee, 1 reward, 5 internal); hardcoded skipped day inflatedFees = [1712275200]; DefiLlama prices for SOL and BONK.
- **Heuristics:** Whole day 2024-04-05 zeroed out; internal-wallet exclusion for BONK payouts; referral cost is booked when the fee wallet tops up the reward wallet, not when referrers are paid.
- **Negative revenue possible:** true: fees minus referral top-ups, and the adapter sets allowNegativeValue: true
- **Dune port:** `direct`. The adapter is a DuneSQL query over bonkbot_solana.bot_trades and tokens_solana transfer tables.
- **Text against code:** yes
- **Code:** fees/bonk-bot/index.ts:7, 9-25, 35-72, 77-92, 97-107. Confidence: high

### 87. Ave.ai

- **Identity:** DefiLlama id `7626`, slug `ave.ai`, parent `None`, sector `APPS`, share 0.02%.
- **Methodology text (Revenue):** All fees are collected by the protocol.
- **Revenue in code:** dailyRevenue = dailyFees = SOL and wSOL transferred into the single fee wallet in successful transactions that include the Ave program and contain a DEX trade not made by the fee wallet. 1 fee wallet, 1 program id; no fee rate in code.
- **Revenue against fees:** dailyRevenue = dailyProtocolRevenue = dailyFees.
- **Data source:** `dune_sql`. Solana: Dune tokens_solana.transfers (action 'transfer', token_mint_address IN ('So11111111111111111111111111111111111111111', wSOL), to_owner = '2416yFoX5ep69Ae8u4EoWN2b1jRMC8diygQDf4zqNAQG'), filtered by EXISTS in solana.transactions (success, account_keys contains program AveaiuA1emN71q9mS2QQ9BEWNAAHmp8sHSvwLFHQjufM) and EXISTS in dex_solana.trades (same tx_id, trader_id != fee wallet).
- **Off-chain inputs:** Hardcoded fee wallet and program id; DefiLlama SOL price.
- **Heuristics:** SOL / wSOL only; self-transfers excluded (from_owner <> fee wallet); requires the program in account_keys and a dex_solana.trades row in the same tx; fees paid in other tokens are ignored.
- **Negative revenue possible:** false: inflows only
- **Dune port:** `direct`. Already a DuneSQL query; replace TIME_RANGE with explicit block_time bounds.
- **Text against code:** yes: the 0.5% / 0.8% rates in the Fees text are not in code
- **Code:** fees/aveai/index.ts:65-69, 94-139, 141-144. Confidence: high

### 88. Circle CCTP

- **Identity:** DefiLlama id `7714`, slug `circle-cctp`, parent `parent#circle`, sector `OTHER`, share 0.02%.
- **Methodology text (Revenue):** All the fees are revenue
- **Revenue in code:** dailyRevenue = dailyFees = SUM(feeCollected) from MintAndWithdraw events of the CCTP v2 program, grouped by mint token and added in raw token units. 1 program id; no rate constants.
- **Revenue against fees:** dailyRevenue = dailyProtocolRevenue = dailyUserFees = dailyFees. No holders revenue returned.
- **Data source:** `dune_sql`. Solana: Dune solana.instruction_calls WHERE executing_account = 'CCTPV2vPZJS2u2BBsUoscuikbYjnpFmbFsvVuJdgUMQe' AND first 16 bytes of data = 0xe445a52e51cb9a1d4b43e546a27e0047 (Anchor self-CPI MintAndWithdraw event) AND tx_success. Decodes mint_token = bytes 57-88, fee_collected = u64 LE at bytes 89-96.
- **Off-chain inputs:** none beyond the hardcoded program id and event discriminator; DefiLlama price of the mint (USDC).
- **Heuristics:** tx_success = true only; fee attributed to the destination (mint) chain.
- **Negative revenue possible:** false: sum of unsigned fee fields
- **Dune port:** `direct`. Already a DuneSQL query over solana.instruction_calls.
- **Text against code:** yes: the HoldersRevenue text ('all the revenue goes to the protocol') has no counterpart in code
- **Code:** fees/cctp/index.ts:13-14, 118-150. Confidence: high

### 89. Byreal

- **Identity:** DefiLlama id `6368`, slug `byreal`, parent `None`, sector `DEX`, share 0.02%.
- **Methodology text (Revenue):** Amount of 20% (12% before 2025-11-12) swap fees taken as protocol fee (AmmConfig protocol_fee_rate).
- **Revenue in code:** dailyRevenue = data.feeUsd24h * 0.2. The 0.2 is hardcoded (comment: every Byreal CLMM AmmConfig sets protocol_fee_rate = 200000 with fund_fee_rate = 0).
- **Revenue against fees:** Fixed share: dailyRevenue = dailyProtocolRevenue = 0.2 * dailyFees; dailySupplySideRevenue = 0.8 * dailyFees.
- **Data source:** `protocol_api`. https://api2.byreal.io/byreal/api/dex/v2/overview/global — result.data.feeUsd24h and volumeUsd24h (rolling 24h, runAtCurrTime, no date parameter).
- **Off-chain inputs:** Protocol-run API for the 24h fee total; hardcoded 0.2 share; custom User-Agent header to pass the CDN.
- **Heuristics:** none; fetch ignores the requested date, so history cannot be backfilled from this code.
- **Negative revenue possible:** false: fixed positive share of an API fee figure
- **Dune port:** `no`. The adapter only reads the protocol API's rolling 24h fee total; no program id, pool list or fee tiers are in the repo to rebuild it.
- **Text against code:** partial: text says 12% before 2025-11-12, code applies a flat 0.2 with no date switch
- **Code:** dexs/byreal/index.ts:10-24. Confidence: high

### 90. Definitive

- **Identity:** DefiLlama id `4257`, slug `definitive`, parent `None`, sector `DEX`, share 0.02%.
- **Methodology text (Revenue):** Trading fees are split between Definitive and EDGE holders
- **Revenue in code:** dailyRevenue = dailyFees = all token transfers into the one Solana fee address, excluding 6 blacklisted senders (BQ72nSv9f3PRyRKCBnHLVrerrv37CYTHm5h3s9VSGQDV, ByRijnGjExGxNcidASSZcySmrvnB5NwgVK3QQacWXXvM, 9XLonXfbZqBp66WRDScfRp1MJYKd4k4tUDibMQBLJehJ, CapuXNQoDviLvU1PxFiizLgPNQCxrsag1uMeyk6zLVps, 5Dr7kc6U9hrwv1PQz67nyvhUpvXdQibt6L8RHwUrt2L4, A1GC8eqyezWb5gbgaLxzg93LgP84SXhLZymmv7g4t87a).
- **Revenue against fees:** dailyRevenue = dailyFees. From BUYBACK_START_DATE = '2025-10-01': dailyHoldersRevenue = 0.2 * fees (0.1 buyback + 0.1 staking rewards), dailyProtocolRevenue = 0.8 * fees; before that holders 0 and protocol 100%.
- **Data source:** `allium_sql`. Solana: getSolanaReceived -> Allium solana.assets.transfers WHERE to_address = 'Ggp9SGTqAKiJWRXeyEb2gEVdmD6n7fgHD7t4s8DrAqwf' AND from_address NOT IN (6 blacklisted addresses), all mints. (helpers/queries/definitive.sql is the Dune query for EVM chains only.)
- **Off-chain inputs:** Hand-maintained fee address and sender blacklist; hardcoded 20% holders share and start date (the split is asserted, not observed on-chain); DefiLlama prices.
- **Heuristics:** Sender blacklist of 6 addresses (two labeled Jupiter Aggregator Authority, i.e. swap proceeds rather than fees); no mint filter or amount cap on Solana (the 3000 cap exists only in the EVM SQL).
- **Negative revenue possible:** false: inflows only
- **Dune port:** `rewrite`. Wallet-inflow sum with a from-address blacklist; maps to tokens_solana.transfers on to_owner with from_owner NOT IN (...).
- **Text against code:** yes
- **Code:** fees/definitive.ts:9-24, 67-74, 96-106; helpers/token.ts:463-572. Confidence: high

### 91. DEXTools

- **Identity:** DefiLlama id `5006`, slug `dextools`, parent `None`, sector `APPS`, share 0.02%.
- **Methodology text (Revenue):** All fees collected by DexTools.
- **Revenue in code:** dailyRevenue = dailyFees = every token transfer of any mint into the 3 listed Solana wallets. No rate constants.
- **Revenue against fees:** Solana: dailyRevenue = dailyProtocolRevenue = dailyFees; dailyHoldersRevenue = 0 (the DEXT burn split exists only on Ethereum and BSC).
- **Data source:** `allium_sql`. Solana: getSolanaReceived -> Allium solana.assets.transfers WHERE to_address IN ('4sdKYA9NLD1XHThXGPTmFE973mNs1UeVkCH4dFL3Wgho', 'e24SXSTq1AkusXQEKgZW389taxTTzSuGF8JQqjhbTfc', 'Hz77efVEvgUHUN55WAY97BiEEFg3DbgYBiCNo4UrQx9r'), all mints.
- **Off-chain inputs:** Hand-maintained list of 3 wallets; DefiLlama prices.
- **Heuristics:** none (no mint, sender or signer filters; transfers between the three wallets would be double counted)
- **Negative revenue possible:** false: inflows only
- **Dune port:** `rewrite`. Plain wallet-inflow sum; maps to tokens_solana.transfers WHERE to_owner IN (3 wallets).
- **Text against code:** yes: for Solana; note the file's header comment names payment address GZ7GGigCJF5AUDky2kts5GAsHwdfkzuFXochCQy3cxfW, which is not among the 3 tracked wallets
- **Code:** fees/dextools.ts:63-72; helpers/token.ts:463-572. Confidence: high

### 92. Jupiter Offerbook

- **Identity:** DefiLlama id `8076`, slug `jupiter-offerbook`, parent `parent#jupiter`, sector `LENDING`, share 0.02%.
- **Methodology text (Revenue):** Jupiter's protocol fees, and interest on loans Jupiter funds, less losses on those loans.
- **Revenue in code:** API regime: dailyRevenue = netRevenueUsd of subproduct offerbook, dailyFees = grossRevenueUsd. On-chain regime: dailyRevenue = SUM(ProtocolFee.net_amount) for origination, repayment and collateral-claim stages; lender interest is not revenue.
- **Revenue against fees:** API: revenue = net, fees = gross, supply side = gross - net. On-chain: fees = interest + origination and collateral-claim protocol fees; revenue = all protocol fees (repayment fee is taken out of lender interest: added to revenue, subtracted from supply side, not added to fees). dailyProtocolRevenue = dailyRevenue.
- **Data source:** `mixed`. startOfDay >= 1780444800 (2026-06-03), i.e. current: Jupiter API https://api.jup.ag/stats/v1/revenue?breakdown=subproduct&interval=daily, subproduct 'offerbook'. Before that: Dune decoded tables jupiter_solana.offerbook_evt_protocolfee (net_amount, mint), offerbook_evt_loancreated, offerbook_evt_loanrepaid (loan JSON interest), offerbook_evt_loandefaulted. Program offerbkFMvVfpQhL8ZQ5iromnjct5rz3r52B9ewu3ie.
- **Off-chain inputs:** Current regime depends entirely on Jupiter's stats API (two-day lag; per methodology it includes interest on Jupiter-funded loans less losses, which the repo cannot show). Code comment states Dune has decoded no LoanCreated/LoanRepaid/LoanDefaulted events since the 2026-08-06 program upgrade.
- **Heuristics:** On-chain path: fee stage inferred from the lifecycle event sharing the tx; rows without a mint skipped. API path: none visible.
- **Negative revenue possible:** true: API net revenue can include realized loan losses and the adapter sets allowNegativeValue: true
- **Dune port:** `no`. Since 2026-06-03 the number is Jupiter's API net revenue, and the code notes the decoded Dune event tables stopped covering the program after the 2026-08-06 upgrade.
- **Text against code:** partial: text (protocol fees plus interest on Jupiter-funded loans less losses) describes the API regime; the on-chain regime counted protocol fees only
- **Code:** fees/jupiter-offerbook/index.ts:10, 17-80, 82-88; helpers/jupiter-stats.ts:41-60. Confidence: medium: composition of the API's net figure is not visible in the repo

### 93. Phase Delegation

- **Identity:** DefiLlama id `8520`, slug `phase-delegation`, parent `parent#phase`, sector `STAKING`, share 0.02%.
- **Methodology text (Revenue):** 5% epoch fee on staking rewards plus 0.05% withdrawal fees collected by the fee collector
- **Revenue in code:** dailyRevenue = 0.05 * (staking rewards + Jito MEV tips of the pool's stake accounts), in SOL, plus non-mint LST transfers into the fee token account added as the LST mint (amount * 1e9). The 5% epoch fee is imputed via the constant ratio 0.05.
- **Revenue against fees:** dailyFees = staking rewards + MEV tips + the same fee-account transfers (addToFees true). dailyRevenue = 5% of rewards + those transfers. dailySupplySideRevenue = 0.95 * rewards. dailyProtocolRevenue = dailyRevenue. No holders field.
- **Data source:** `dune_sql`. factory/solLst.ts config 'phase-delegation' + helpers/queries/sol-lst.sql. Dune tokens_solana.transfers to fee token account 55Kw1KRAVTjqzNf1ZXoYAJk3o7Q2NifpPh3VtGeiyMpo of mint aeroXvCT6tjGVNyTvZy86tFDwE4sYsKCh7FbNDcrcxF with action != 'mint'; solana.rewards + stake_program_solana.stake_call_delegatestake (authority AKJt3m2xJ6ANda9adBGqb5BMrheKJSwxyCfYkLuZNmjn, reserve aeroivis36SwDvAJpzQCDX9Y7cCLXBdv9vTn1DtDnVC); jito_tip_distribution_solana.jito_tip_distribution_call_claim.
- **Off-chain inputs:** Hardcoded ratios 0.95 / 0.05 and pool addresses; DefiLlama prices for SOL and the LST mint.
- **Heuristics:** "AND action!='mint'" drops minted epoch fees, replaced by the imputed 5%; inclusive end bound.
- **Negative revenue possible:** false: sums of rewards and inflows
- **Dune port:** `direct`. Already DuneSQL (helpers/queries/sol-lst.sql); apply the 0.05 ratio in the query.
- **Text against code:** yes: the 0.05% withdrawal rate in the text is not in code, the transfers are measured
- **Code:** factory/solLst.ts:815-851, 201-316; helpers/queries/sol-lst.sql:11-48. Confidence: high

### 94. Raflux

- **Identity:** DefiLlama id `9091`, slug `raflux`, parent `None`, sector `CARDS`, share 0.02%.
- **Methodology text (Revenue):** Pack purchases minus USDC returned to players, kept by Raflux. No share goes to LPs, referrers or token holders.
- **Revenue in code:** dailyRevenue = dailyFees = spend - (payout + refund) in USDC: spend = USDC into the pool under 2 start_spin discriminators ('c291a268e0402f05', '162c1305c6ac8a9a'); refund = USDC out under 2 refund discriminators; payout = USDC out under 5 payout discriminators excluding transfers to revenue owner 4ypyGqvxFMcvYVnWTHnhjQmcbPpXP86RNFyQnv1if63r.
- **Revenue against fees:** dailyRevenue = dailyProtocolRevenue = dailyFees (pack purchases minus USDC returned to players). No supply side in numbers.
- **Data source:** `allium_sql`. Solana: Allium solana.raw.instructions (program_id = RFLX1rk1Bv4WxWkQPVTaYY6PYZFkmwE7k3ZZTUfHF6f, stack_height = 1, parent_tx_success, data_hex_first16 in 9 Anchor discriminators) joined on (txn_id, instruction_index) to solana.assets.transfers of USDC to or from pool PDA FhbAGTpqG9JaWvVWQgks7dLsZGycGqjDb7vDL2jBpPVX.
- **Off-chain inputs:** Hardcoded program id, pool PDA, revenue owner and discriminator lists. Physical card procurement, grading and vaulting costs are off-chain and undisclosed (helpers/physicalCards.ts), so the figure is gross of them.
- **Heuristics:** Only top-level instructions with listed discriminators; owner withdrawals and plain top-ups match no instruction and are ignored; fee leg to the revenue owner excluded from payouts; USDC only.
- **Negative revenue possible:** true: net of pack spend minus payouts, allowNegativeValue: true
- **Dune port:** `rewrite`. Instruction-attributed USDC flows can be rebuilt from solana.instruction_calls (discriminator filter) joined to tokens_solana.transfers on tx_id and outer_instruction_index.
- **Text against code:** yes
- **Code:** dexs/raflux/index.ts:29-46, 86-122, 124-141. Confidence: high

### 95. Neutral Trade

- **Identity:** DefiLlama id `5548`, slug `neutral-trade`, parent `None`, sector `OTHER`, share 0.02%.
- **Methodology text (Revenue):** All management and performance fees accrue to the vault managers and protocol.
- **Revenue in code:** Per bundle: mgmtFee = aum * (mgmtBps / 10_000) * (timespan / YEAR) with aum = bundleUnderlyingBalance + oracle equity; perfFee = (managerPfeeShares - cached previous) * (aum / totalShares). dailyRevenue = mgmtFee + perfFee in the deposit token. Runs at current time only (runAtCurrTime).
- **Revenue against fees:** dailyFees = mgmt + perf + depositor yield ((pps - prev pps) * shares, can be negative); dailyRevenue = mgmt + perf; dailySupplySideRevenue = depositor yield. dailyProtocolRevenue = dailyRevenue.
- **Data source:** `onchain_rpc`. Vault registry from https://cdn.jsdelivr.net/gh/neutral-trade/sdk@main/src/registry/vaults.json (type 'Bundle'); Solana RPC getMultipleAccounts on each bundle account and its oracle PDA (seeds ['ORACLE', vault] under program BUNDDh4P5XviMm1f3gCvnq2qKx6TGosAGnoUK12e7cXU or BUNDeH5A4c47bcEoAjBhN3sCjLgYnRsmt9ibMztqVkC9), Borsh-parsed by offset; previous-run values from DefiLlama's own cache (getCache 'neutral-trade' / 'pfee-cache').
- **Off-chain inputs:** GitHub-hosted vault registry JSON; off-chain cache of prior managerPfeeShares and price per share; oracle account equity is posted by the protocol's oracle; management fee is an accrual formula, not an observed transfer.
- **Heuristics:** Vaults with aum <= 0 or shares <= 0 skipped; perf fee counted only when pfeeShares grew; first run for a vault books no perf fee; current state is used with no historical lookup.
- **Negative revenue possible:** false: revenue only adds positive mgmt and perf amounts (dailyFees can be negative via depositor yield)
- **Dune port:** `hard`. Needs point-in-time account state of bundle and oracle accounts plus deltas against a previous snapshot; nothing is expressed as transfers or events.
- **Text against code:** yes
- **Code:** fees/neutral-trade/index.ts:7-9, 14-27, 35-45, 62-82. Confidence: high

### 96. BlazeStake

- **Identity:** DefiLlama id `2931`, slug `blazestake`, parent `None`, sector `STAKING`, share 0.02%.
- **Methodology text (Revenue):** Includes 0.1% instant withdrawal fee and 0.1% delayed withdrawal fee and 5% of the staking rewards are collected as fees
- **Revenue in code:** dailyRevenue = 0.05 * (staking rewards + Jito MEV tips of the pool's stake accounts), in SOL, plus non-mint bSOL transfers into the fee token account valued via CoinGecko id 'blazestake-staked-sol'. The 5% is the constant stakingRevenue.ratio.
- **Revenue against fees:** dailyFees = staking rewards + MEV tips + the same fee-account transfers. dailyRevenue = 5% of rewards + those transfers. dailySupplySideRevenue = 0.95 * rewards. dailyProtocolRevenue = dailyRevenue; dailyHoldersRevenue = 0.
- **Data source:** `dune_sql`. factory/solLst.ts config 'blazestake' + helpers/queries/sol-lst.sql. Dune tokens_solana.transfers to fee token account Dpo148tVGewDPyh2FkGV18gouWctbdX2fHJopJGe9xv1 of mint bSOL (bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1) with action != 'mint'; solana.rewards + stake_program_solana.stake_call_delegatestake (authority 6WecYymEARvjG5ZyqkrVQ6YkhPfujNzWpSPwNKXHCbV2, reserve rsrxDvYUXjH1RQj2Ke36LNZEVqGztATxFkqNukERqFT); jito_tip_distribution_solana.jito_tip_distribution_call_claim.
- **Off-chain inputs:** Hardcoded ratios 0.95 / 0.05 and pool addresses; CoinGecko prices for SOL and bSOL.
- **Heuristics:** "AND action!='mint'" drops minted epoch fees, replaced by the imputed 5%; inclusive end bound.
- **Negative revenue possible:** false: sums of rewards and inflows
- **Dune port:** `direct`. Already DuneSQL (helpers/queries/sol-lst.sql); apply the 0.05 ratio in the query.
- **Text against code:** partial: Revenue text agrees; the ProtocolRevenue text's 50% treasury / 50% team split is not in code, and the 0.1% rates are not in code
- **Code:** factory/solLst.ts:452-481, 201-316; helpers/queries/sol-lst.sql:11-48. Confidence: high

### 97. Meteora DAMM V1

- **Identity:** DefiLlama id `385`, slug `meteora-damm-v1`, parent `parent#meteora`, sector `DEX`, share 0.02%.
- **Methodology text (Revenue):** Meteora's cut of swap fees: 20% on volatile pools and 0% on stable pools, sent to the treasury.
- **Revenue in code:** dailyRevenue = SUM over pools of fee_volume * protocolFeeRatio(pool_type), where the ratio is 0 for pool_type 'stable' and 0.2 otherwise (hardcoded).
- **Revenue against fees:** dailyFees = SUM(fee_volume); dailyRevenue = dailyProtocolRevenue = 20% of fees on non-stable pools, 0 on stable pools; dailySupplySideRevenue = the remainder.
- **Data source:** `protocol_api`. https://damm-api.meteora.ag/pools/search?page=N&size=300&hide_low_tvl=10000 — per pool fee_volume, trading_volume, pool_type; paginated until an empty page; runAtCurrTime.
- **Off-chain inputs:** Protocol-run API for per-pool fee totals; hardcoded 0.2 / 0 ratios; the period covered by fee_volume is defined by the API, not the code.
- **Heuristics:** hide_low_tvl=10000 drops pools under that TVL; fetch ignores the requested date (current snapshot only).
- **Negative revenue possible:** false: non-negative share of API fee totals
- **Dune port:** `no`. The adapter reads Meteora's API snapshot of per-pool fees; the repo has no program id, pool list or on-chain fee decoding for DAMM v1.
- **Text against code:** yes
- **Code:** dexs/meteora/index.ts:6, 19, 21-56. Confidence: high

### 98. PancakeSwap AMM V3

- **Identity:** DefiLlama id `2769`, slug `pancakeswap-amm-v3`, parent `parent#pancakeswap`, sector `DEX`, share 0.01%.
- **Methodology text (Revenue):** Pancakeswap collects amount of swap fees for Treasury and buy back CAKE.
- **Revenue in code:** Per pool fee = API volumeFee (recent) or Dune volume_usd * API feeRate (refill). dailyRevenue = fee * (protocolRatio + holdersRatio) with hardcoded ratios by fee tier: 0.0001 -> 0.18 + 0.15, 0.0005 -> 0.19 + 0.15, 0.0025 -> 0.09 + 0.23, 0.01 -> 0.09 + 0.23, any other tier -> 0.
- **Revenue against fees:** Fixed share of fees by tier (33% / 34% / 32% / 32%, else 0). dailyProtocolRevenue = fee * protocolRatio; dailyHoldersRevenue = fee * holdersRatio (CAKE buyback and burn); dailySupplySideRevenue = remainder.
- **Data source:** `mixed`. Solana: pool list and feeRate always from https://sol-explorer.pancakeswap.com/api/cached/v1/pools/info/list?poolType=concentrated... . For days within the last 48h: pool.day.volumeFee from that API. For older days (refill): Dune dex_solana.trades (project = 'pancakeswap', version = 3) SUM(amount_usd) per project_program_id, run through saved query 3996608 with fullQuery.
- **Off-chain inputs:** PancakeSwap explorer API (pool list, fee rates, recent fees); hardcoded tier-to-share table taken from the EVM v3 docs; blacklistPools = ['EbkGwrT4zf7Hczrn23zyoPJHThd2NHguJnyWiJe9wf9D']; Dune USD pricing in dex_solana.trades for refills.
- **Heuristics:** 1 blacklisted pool; pools whose feeRate is not exactly one of the four tiers get zero revenue; refill uses the current pool list and current feeRate for past dates; float equality on feeRate.
- **Negative revenue possible:** false: positive shares of fees
- **Dune port:** `rewrite`. The volume leg is already dex_solana.trades in code, but per-pool fee tiers come from the PancakeSwap API and must be supplied as a lookup or decoded from pool config.
- **Text against code:** partial: text is generic (treasury plus CAKE buyback); code applies EVM fee-tier shares to Solana pools and never observes actual protocol fee collection
- **Code:** dexs/pancakeswap-v3.ts:71-84, 87-101, 292-359, 386-396. Confidence: medium: Solana pool fee tiers returned by the API are not visible in the repo, so the share of pools hitting the 0 branch is unknown

### 99. Jupiter Developer Platform

- **Identity:** DefiLlama id `9360`, slug `jupiter-developer-platform`, parent `parent#jupiter`, sector `OTHER`, share 0.01%.
- **Methodology text (Revenue):** All Developer Platform fees, kept by Jupiter.
- **Revenue in code:** dailyRevenue = netRevenueUsd of subproduct developer_platform; dailyFees = grossRevenueUsd. Code comment: API subscriptions paid on-chain or by card, enterprise agreements, and Jupiter's share of integrator fees.
- **Revenue against fees:** revenue = API net, fees = API gross (supply side computed by the helper but not returned). dailyProtocolRevenue = dailyRevenue.
- **Data source:** `protocol_api`. Jupiter API https://api.jup.ag/stats/v1/revenue?breakdown=subproduct&interval=daily&from=D&to=D, rows with subproduct 'developer_platform' (helpers/jupiter-stats.ts).
- **Off-chain inputs:** Entirely Jupiter's stats API; includes off-chain revenue (card payments, enterprise agreements) per the code comment; published with a two-day lag.
- **Heuristics:** none
- **Negative revenue possible:** false: API net value passed through with no subtraction in code and allowNegativeValue not set
- **Dune port:** `no`. Protocol API figure that includes card and enterprise payments which never touch the chain.
- **Text against code:** yes: assuming API net equals gross for this subproduct, which the code does not enforce
- **Code:** fees/jupiter-developer-platform.ts:6-11; helpers/jupiter-stats.ts:41-60. Confidence: high

### 100. copyfomo

- **Identity:** DefiLlama id `8664`, slug `copyfomo`, parent `None`, sector `APPS`, share 0.01%.
- **Methodology text (Revenue):** Fees minus SupplySideRevenue, i.e. after the EVM bundler gas, the Solana fee payer cost and referral rewards: the service fee plus copyfomo's margin on gas, plus the $COPY creator fees (the 'token fees' figure on copyfomo.com/data). The 'protocol fees, after gas' figure on copyfomo.com/data is the service part before referral rewards.
- **Revenue in code:** Solana dailyRevenue = fees_usd - referral_usd - gas_usd: USDC/USDT amount_usd into the Solana treasury, minus USDC/USDT sent out of the treasury, minus SOL spent by the fee payer in its own transactions (excluding txs where account_keys[2] is the treasury) times the daily SOL price. Creator fees and buybacks apply to Robinhood chain only.
- **Revenue against fees:** dailyFees = dailyUserFees (treasury inflow) + creator fees (0 on Solana); dailySupplySideRevenue = referral + fee-payer cost; dailyRevenue = fees - supply side; dailyProtocolRevenue = revenue - holders revenue (0 on Solana).
- **Data source:** `dune_sql`. helpers/queries/copyfomo.ts FEES_SQL. Solana legs: tokens_solana.transfers amount_usd (to_owner = treasury PRYvrMW7TBLGydidijJviy2oC3nQHP2zAWBbeqVSNAb, mint IN (USDC, USDT)) for inflow and (from_owner = treasury) for outflow; solana.transactions (signer = fee payer 4pF8Qxdu2pDjWdx1tzGn7or3dbyVn1DQpqZKJx7ALGzH, pre_balances[1] - post_balances[1]) priced with prices.day wSOL.
- **Off-chain inputs:** Hardcoded treasury and fee-payer addresses, stablecoin allowlist (USDC, USDT); Dune amount_usd and prices.day pricing.
- **Heuristics:** Every stablecoin inflow to the treasury counts as fee (service fee and billed gas are one transfer); all stablecoin outflows from the Solana treasury are treated as referral rewards (not scoped to user wallets, by design); treasury co-signed top-ups of the fee payer excluded; requires data older than 10 hours.
- **Negative revenue possible:** true: inflows minus referral payouts and fee-payer costs, allowNegativeValue: true
- **Dune port:** `direct`. Already DuneSQL; the Solana CTEs (sol_in, sol_out, fee-payer gas, px) can be lifted out with TIME_RANGE / PARTITION_RANGE replaced by explicit bounds.
- **Text against code:** yes
- **Code:** fees/copyfomo.ts:34-58; helpers/queries/copyfomo.ts:17-22, 86-90, 196-248, 327-329. Confidence: high

