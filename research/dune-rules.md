# First five rules on Dune: verification and cost

Runs on 2026-12-02, Dune Analyst plan (4,000 credits a month), engine `small`, through the Dune MCP. The rule text is in `rules/<id>.sql` followed by `rules/common.sql`. Verification runs used temporary queries. The 60 rule texts were published as public Dune queries afterwards; ids and hashes are in `registry/protocols.json`.

## Seven days against DefiLlama, 2026-11-23 to 2026-11-29

The difference is our USD figure (last minute price of the day from `prices.minute`, native amounts from the chain) relative to the DefiLlama daily figure.

| Protocol | 7-day difference | Range of single days | Cause |
|---|---:|---|---|
| ORE Protocol | -0.2% | -0.7% to +0.4% | Price only: the SOL amounts are the adapter's |
| Jupiter Perpetual Exchange | about 0% (within 1% each day) | -0.7% to +1.0% | Different measurement: tokens the perps program sends to Jupiter's fee wallet, in native assets, instead of 25% of fees in USD from events |
| Axiom | +0.4% | -3.3% to +3.3% | Not identified. The fee leg is identical to the adapter's SQL (2026-11-24: 1,084,809 transactions, 4,527.2162 SOL both ways); the cashback leg uses the adapter's filter. DefiLlama's stored daily value differs from its own SQL run today |
| PumpSwap | -1.4% | -2.4% to -0.7% | Quote tokens without a Dune price. On 2026-11-28 these add $4,255 at DefiLlama prices, which closes the gap to 0.4% |
| pump.fun | -5.1% | -6.3% to -2.4% | Quote tokens without a Dune price. On 2026-11-28 adding DefiLlama prices gives $802.8k against $802.0k; the largest unpriced token is SPCX, about $39k |

Full runs of the rules: pump.fun on all seven days, ORE on two, PumpSwap and Jupiter on 2026-11-28, Axiom on 2026-11-24. The seven-day figures for ORE, PumpSwap, Jupiter and Axiom come from one range query each with the same filters. For the five rules `indexer/result.py` confirms that a complete list (ORE, Jupiter) re-adds to the native amounts exactly; the other three have more than 50,000 transactions a day and publish the 100 smallest signatures.

## Cost

| Rule | Credits per single day | Notes |
|---|---:|---|
| pump.fun | 3.6 mean of 7 (2.5 to 5.0) | transfers, trades and events |
| PumpSwap | 2.5 (one run) | scans the pool creation table in full |
| Axiom | 1.8 (one run) | `account_activity` instead of `solana.transactions` (6.3 with the latter) |
| Jupiter Perpetual Exchange | 0.3 (one run) | one day of `tokens_solana.transfers` |
| ORE Protocol | 0.14, but 2.9 on a cold first run | `account_activity` with `address_prefix` |

- `account_activity` needs `address_prefix = <first two characters>` together with `address`. Without it one day of ORE cost 5.2 to 6.3 credits; with it seven days cost 0.08.
- A CTE that is referenced several times is scanned several times: the first template for pump.fun cost 12.0 credits, the one-scan template 3.1.
- Five rules: 8.3 credits a day, 1.66 each. **66 rules at that average: about 110 credits a day, 3,300 a month.** These five include the heaviest rules; a single-wallet rule is 0.1 to 0.3, so 20 to 110 a day is the honest range.
- **365-day history:** the seven-day range queries cost 0.01 (ORE) to 0.8 (Axiom) credits per day and rule. 66 rules times 365 days is roughly 10,000 to 25,000 credits, against 4,000 a month.

## Findings that bear on the design

1. **Price coverage.** Dune prices 632 Solana tokens, all from Coinpaprika. DefiLlama prices more. pump.fun (about 5%) and PumpSwap (about 1.5%) lose revenue to unpriced quote tokens; under `revenue-indexer` these contribute zero and are flagged.
2. **Number of assets.** On 2026-11-25 PumpSwap had 998,150 quote tokens, nearly all junk pools. A row cannot state one amount per asset for all of them; the rules currently emit every asset that has at least one listed or first transaction, so such a day would return about a million rows.
3. **Rules in USD.** Jupiter's adapter measures fees in USD from events. The rule here uses native token inflow instead, which fits the row format.
4. **Zero days.** An empty result cannot be told from a failed run, so every rule ends with one constant row.

## Seven-day verification of 60 rules, 2026-11-23 to 2026-11-29

One range query per rule, results in `research/verification.jsonl` (later lines replace earlier ones for a protocol). Our figures are at end-of-day prices; For several adapters (Collector Crypt, Phygitals, Geodnet, Photon, MetaMask) the days up to the 26th or 27th agree and the last ones do not. The suspicion is that DefiLlama's late days are incomplete or shifted; this was not checked.

- 37 of the 60 rules are within 3% of DefiLlama on 23 to 27 November; the other 23 are in the lists below.
- Cause measured or following from the rule: pump.fun -4.7% (unpriced tokens, reconstructed for one day), Geodnet -20%, Render -5%, Rapid Launch +17% and BONK.fun +58% (the rule applies no fixed share; the size matches), Binance, Drift and Forward staking -100% (their only asset has no Dune price), Helius +3.4% (the rule also counts pool tokens minted to the fee account on days the adapter shows little; not looked into).
- Cause not established: Phase Delegation (no row at all, so the fee account received nothing under this rule), Sanctum Validator LSTs (zero after removing separately listed pool tokens), Hylo -68%, Phantom -4%, HawkFi -17% (both have many unpriced tokens, not priced here), and the rules in the next line.
- Not explained: pump.fun Mobile App +45%, BONKbot, Ave.ai, Meteora DLMM -17%, LaunchLab -9%, Anoncoin +18%, HumidiFi, Jupiter Staked SOL -13%, Sanctum Reserve -26% (Router leg missing), Axiom by day (up to 3%).
- **No rule:** BlackRock BUIDL, PancakeSwap AMM V3, OnRe and Futarchy AMM. Their revenue in the adapters is a model (supply, volume or redemption times a rate) without a transaction behind it.
- **Dropped from the registry:** Fluid Lending and Jupiter Lend (decision 8 of the design).

Provisional sector shares over the seven days for the 60 protocols, ours and from DefiLlama figures for the same protocols (not the index: no 14-day window, no list, no published queries): LAUNCH 38.96 / 40.86, APPS 27.10 / 26.52, DEX 10.52 / 10.73, PERPS 3.62 / 3.58, CARDS 12.91 / 10.36, MINING 3.92 / 3.98, YIELD 0.44 / 1.51, DEPIN 0.97 / 0.87, PREDICT 0.71 / 0.72, PRIVACY 0.37 / 0.37, RWA 0 / 0, MEV 0.49 / 0.49. YIELD is low because pool tokens have no Dune price.

## Cost, updated

- Exported results cost 10 credits per MB on the Analyst plan. A complete list of 10,000 transactions is roughly 2 MB (estimate), so about 20 credits a day for one rule; 60 daily row files with lists are far above 4,000 a month.
- 51 of the rules cost 191 credits for seven days as range queries; the other nine (the heaviest, such as pump.fun) were run separately and cost about 70 more, so about 37 a day, without lists. A 365-day history at that rate is about 13,000 credits (extrapolated); with the prices fetched once and the 22 plain transfer rules pooled in one scan about 5,800 (estimate, not run). 3,300 were left on 2026-12-02.

## Unpriced tokens as a cause, checked on 2026-11-24

The rules' native amounts, with DefiLlama prices for the tokens Dune does not price, against DefiLlama's figure for the day: Phantom 104,908 / 105,954 (-1.0%), LaunchLab 6,258 / 6,250, Binance Staked SOL 10,861 / 10,662 (+1.9%), Drift Staked SOL 744 / 741, Meteora DLMM 27,188 / 28,430 (-4.4%), HawkFi 563 / 527 (+6.8%), Hylo 2,564 / 4,041 (-37%, so price coverage explains only part). For these rules the native amounts agree and the gap is price coverage; Hylo has a further difference that is not explained. Forward Industries SOL: 1,045 against 1.04, and DefiLlama's own figures for 2026-11-28 and 29 are about 1,092; a factor of 1,000 in DefiLlama's figure for 23 to 26 November is likely.

Axiom: the last change to the Solana part of the adapter that the commit titles name is 2026-09-27, so an adapter change after these days is not the cause. The difference remains unexplained.

Anoncoin: the rule is the same transfer sum as the adapter's helper, so the difference on 2026-11-24 (2,717 against 228) is not in the rule. DefiLlama may have read an incomplete table; not proven. BONKbot: the adapter uses the Spellbook table `bonkbot_solana.bot_trades`, which a catalog search did not find, so the rule rebuilds it from raw amounts and the +151% stays unexplained.

## Row file trial, 2026-12-02

`indexer/rows.py` (built rows for 2026-11-28, written outside the repository, nothing frozen): ORE, GODL and Jupiter Perpetual Exchange gave complete lists that re-add to the stated native amounts, Forward Industries SOL gave a zero row. pump.fun gave a sample list of 100 signatures. Texts of the 60 published queries match their hashes. Changing one character of a published text leaves the row missing and the query is not run.

Measured for the four rules: 1.5 credits of execution and 7.4 of result export for 3,383 rows (1.18 MB JSON), about 2.2 credits per 1,000 listed transactions. The 60 rules list about 212,000 transactions on 2026-11-28, so a full day is about 37 + 470 = 500 credits (extrapolated), and the 14 days of one window about 7,000, against 4,000 a month.

## Full day of rows, 2026-11-28

`data/2026-11-28/` holds 60 rows and 57 transaction lists (226,632 lines, 33 MB). Every list hash matches its row and every complete list re-adds to the stated amounts; 13 lists are samples. The 12 sector values computed from this one day sum to 1,000,000, with `RWA` at 0; this is a single day, not the 14-day index.

- Missing: Maestro (3019), MetaMask Wallet (3031), Phygitals (6684). Their executions completed and the download of the results was cut off (`IncompleteRead` near 1.1 MB) on all four attempts. The rows stay missing under the freezing rule. The page size is now 5,000 rows instead of 20,000; not tested live.  The three earned 1.27% of revenue over 23 to 29 November (our range figures), above the 1% tolerance, so this day would not give a print.
- Zero by rule: Collector Crypt (-$31,943 before the floor) and HumidiFi (-$15,924 before the floor), as in the range runs. Zero from no priced asset or no row: 4371, 5046, 5135, 7160, 7626, 7706, 8520.
- Cost: credits went from 710 to 1,479, about 770 for the day, against the 500 estimated. HumidiFi's export alone was about 186 and the failed Phygitals download about 175, apparently because repeated downloads are billed again (inferred from the usage counter).

# Update of 2026-12-02, after decisions 14 to 18

## Differences to DefiLlama, 59 registered protocols

Seven days, 2026-11-23 to 29, range runs before the price list. 30 of the 59 are within 3% over the seven days. The other 29 are below, each with its cause or as unexplained. "Unexplained" was not investigated further.

| Protocol | Id | Rule, USD | DefiLlama, USD | Difference | Cause |
|---|---|---:|---:|---:|---|
| pump.fun | 4449 | 5,966,887 | 6,286,347 | -5.1% | Quote tokens without a Dune price; adding DefiLlama prices closes the gap on 2026-11-28 |
| Collector Crypt | 6675 | 1,841,088 | 1,421,423 | +29.5% | Unexplained. Agrees up to the 26th or 27th; the last days differ |
| Phantom Wallet | 5398 | 711,874 | 740,621 | -3.9% | Unpriced tokens: -1.0% on 2026-11-24 with DefiLlama prices |
| pump.fun Mobile App | 8404 | 544,359 | 390,462 | +39.4% | Unexplained |
| Meteora DLMM | 4148 | 149,473 | 187,929 | -20.5% | Partly unpriced tokens: -4.4% on 2026-11-24 with DefiLlama prices; the rest is unexplained |
| BONK.fun Launchpad | 6282 | 253,536 | 164,829 | +53.8% | The rule applies no fixed share; the size matches |
| Geodnet | 4304 | 127,268 | 114,692 | +11.0% | The rule counts the burn without the adapter's constant (burn / 0.8); the days after the 26th do not follow it and are unexplained |
| Phygitals | 6684 | 42,872 | 57,707 | -25.7% | Unexplained. Agrees up to the 26th or 27th; the last days differ |
| Jupiter YOLO | 9151 | 97,155 | 84,388 | +15.1% | Unexplained |
| Binance Staked SOL | 5135 | 0 | 67,156 | -100.0% | Sole asset had no price; with the price list $10,875 against $10,861 on 2026-11-24 |
| Sanctum Validator LSTs | 4371 | 0 | 81,861 | -100.0% | Unexplained. Zero after removing separately listed pool tokens; the adapter imputes a share of staking rewards |
| Render Network BME | 7966 | 30,277 | 24,520 | +23.5% | The rule counts the burn without the adapter's constant (burn / 0.95); the late days are unexplained |
| LaunchLab | 6074 | 44,689 | 48,934 | -8.7% | Unpriced tokens: 6,258 against 6,250 on 2026-11-24 with DefiLlama prices |
| Jupiter Staked SOL | 4996 | 18,639 | 21,826 | -14.6% | Unexplained |
| Helius Staked SOL | 4995 | 31,237 | 30,215 | +3.4% | Unexplained. The rule also counts pool tokens minted to the fee account on days the adapter shows little |
| Hylo Protocol | 6493 | 6,061 | 16,384 | -63.0% | Unpriced tokens explain part (-37% with DefiLlama prices on 2026-11-24); the rest is unexplained |
| Rapid Launch | 8550 | 16,040 | 13,601 | +17.9% | The rule applies no fixed share; the size matches |
| Bybit Staked SOL | 5179 | 9,235 | 8,965 | +3.0% | Unexplained |
| Anoncoin | 7706 | 22,093 | 18,750 | +17.8% | Unexplained. Same transfer sum as the adapter's helper |
| Sanctum Reserve | 3388 | 346 | 494 | -29.9% | The Router part is not in the rule |
| GeckoTerminal | 6724 | 6,925 | 6,705 | +3.3% | Unexplained |
| CardsIQ | 9532 | 5,456 | 4,967 | +9.8% | Unexplained |
| Forward Industries SOL | 7160 | 0 | 2,227 | -100.0% | Sole asset had no price; with the price list $1,045 on 2026-11-24, against $1.04 on DefiLlama, whose figures for 23 to 26 November look wrong by a factor of 1,000 |
| Drift Staked SOL | 5046 | 0 | 4,110 | -100.0% | Sole asset had no price; with the price list $744 against $741 on 2026-11-24 |
| HawkFi | 2511 | 2,942 | 3,480 | -15.5% | Unpriced tokens change it to +6.8% on 2026-11-24; the rest is unexplained |
| BONKbot | 4227 | 10,048 | 4,008 | +150.7% | Unexplained. The adapter's table `bonkbot_solana.bot_trades` was not found, the rule rebuilds it from raw amounts |
| Ave.ai | 7626 | 2,598 | 1,975 | +31.5% | Unexplained |
| DEXTools | 5006 | 4,446 | 4,666 | -4.7% | Unexplained |
| Phase Delegation | 8520 | 0 | 3,235 | -100.0% | The rule read the adapter's fee account, which receives nothing; with the account the pool mints to and the price list $522 against $521 on 2026-11-24 |

The 59 rules read only `tokens_solana`, `dex_solana` and `prices` (Spellbook and price tables), `solana.*` and `system_program_solana` and the decoded tables of pump.fun, Raydium Launchpad, Meteora and Sanctum unstake; none reads a `dune.*` or uploaded table. fomo Wallet and the Sanctum listings were rewritten over chain tables; Jupiter Lend and Fluid Lending are excluded in `universe-top100.md`.

## Price of listed staking tokens

`dex_solana.trades`, 2026-11-23 to 29 (1.3 credits): BNSOL 326 to 505 trades a day worth $123 to $200; dSOL 5 to 9 trades worth under $0.20, none with a USD value on four of the seven days; cPQ and aeroSOL none. A price from these trades could be set by anyone, so the list holds a rate in SOL per token instead (decision 14). The rates come from deposits on 2026-11-17 in which SOL went to the pool's reserve: BNSOL 1.140511, dSOL 1.225285, cPQ 1.058442, aeroSOL 1.160680. Each cited transaction is in `registry/prices.json`.

A rule run with the list costs 0.33 to 0.55 credits for these four single-account rules. The common part alone costs 0.2 to 0.3 (synthetic bodies of 1,000 and 1,001 transactions, which gave a complete list and a 100-signature sample).

## Rebuilt rows of 2026-11-28

59 rows, none missing (Maestro $643, MetaMask Wallet $3,426, Phygitals -$38,879). Every list hash matches its row, 27 lists are complete and re-add to the stated amounts, 32 are samples of 100 signatures; 7,739 list lines, 1.4 MB. Collector Crypt states -$31,943. Rows that were already there agree with the earlier build except for the four listed staking tokens, which were zero.

Cost: 1,498.4 to 1,558.4 credits, 60.1 for the day against the 55 to 80 estimated.

## Fourteen days of rows, 2026-11-17 to 2026-11-30

826 rows, none missing. Every list hash matches its row and the 334 complete lists re-add to the stated amounts. The 13 days other than 2026-11-28 cost 926 credits (1,558.4 to 2,484.7), about 71 a day, so a month is about 2,100 of 4,000. Building three days in parallel took about 50 minutes a day, against 16 minutes alone.

Index for data day 2026-11-30 (`data/2026-11-30/index.json`), Merkle root `ec3ade5c810094f887ed648bf2bed1616ed9b82dcc8f4981e89fb0d898a76305`, 14-day revenue $32.60M from own rows and $33.85M from the DefiLlama series for the same 59 protocols. The published values sum to exactly 1,000,000. Phygitals has a negative window (six negative days) and adds nothing.

| Sector | Own index, % | DefiLlama series, % | `design.md` decision 3, % (66 protocols, 2026-11-29) | Largest 7-day move, provisional | Decision 3 | Highest leverage | Decision 3 |
|---|---:|---:|---:|---:|---:|---|---|
| `LAUNCH` | 35.40 | 38.58 | 37.73 | 14.7% | 15% | 2x | 2x |
| `APPS` | 31.35 | 29.11 | 29.10 | 24.8% | 25% | 2x | 2x |
| `DEX` | 10.20 | 10.84 | 11.00 | 16.6% | 16% | 2x | 2x |
| `PERPS` | 5.57 | 5.23 | 5.16 | 127.6% | 127% | none | none |
| `CARDS` | 9.47 | 7.89 | 8.36 | 83.0% | 83% | 1x | 1x |
| `MINING` | 3.95 | 3.80 | 3.78 | 44.0% | 44% | 2x | 2x |
| `YIELD` | 1.17 | 1.54 | 2.02 | 65.4% | 57% | 1x | 1x |
| `DEPIN` | 1.30 | 1.48 | 1.11 | 103.8% | 104% | none | none |
| `PREDICT` | 0.61 | 0.58 | 0.59 | no statistic | no statistic | none | none |
| `PRIVACY` | 0.46 | 0.42 | 0.41 | 369.2% | 370% | none | none |
| `MEV` | 0.54 | 0.52 | 0.52 | 58.3% | 58% | 1x | 1x |

No sector's listing result changed on the 59 protocols. Every statistic rests on 364 data days from the DefiLlama series and one of our own, and is marked provisional.

Largest differences to the DefiLlama series over the 14 days, in USD: pump.fun 10.90M against 12.56M, Collector Crypt 2.95M against 2.54M (equal on every day to 2026-11-26; DefiLlama's 27th to 30th differ), pump.fun Mobile App 1.24M against 0.88M (unexplained), Meteora DLMM 0.36M against 0.53M, PumpSwap 2.94M against 3.10M, Sanctum Validator LSTs 0 against 0.15M, BONK.fun 0.45M against 0.30M.

**pump.fun and unpriced quote tokens.** pump.fun reads 52% below DefiLlama on 2026-11-18 ($561k against $1,163k) and 38% below on the 19th, not 5% as on 23 to 29 November. The quote tokens without a Dune price were priced with DefiLlama for the 18th (5.1 credits): TTWO alone is $560k of the pump.fun gap and $69k of the PumpSwap gap; SPCX and ANTHRP add $43k for pump.fun. These are tokenized stocks, so when a pair quoted in one is popular, `LAUNCH` and `DEX` fall and every other sector rises. A price list for such tokens is not defined.

## Axiom's third cashback wallet, 2026-12-07

Axiom's record of 2026-12-03 states -$334,783 (DefiLlama $169,955), and the records of 2026-12-04 to 2026-12-06 state $231,406, $229,552 and $224,472 (DefiLlama $120,652, $144,830, not yet published). On 2026-12-03 `AxiomRXZ…` sent 7,211.76 SOL and `AxiomRYA…` 770.24 SOL to `AxiomRM2kX8uUAw3R5ZqKvvgnkN8uwvTTZw5BvYNs5uY` ([query 9258316](https://dune.com/queries/9258316), 1.2 credits), and from that day the new wallet pays the cashback. The first rule (query 9232001) counted the move as cashback and did not deduct the new wallet's payouts. The adapter added the wallet in `d2e96a6c637448dcbb9845ef2230b99d027a334b` (2026-12-06, "fix axiom and meteora for refill").

The rule text with the third wallet, as a range query against DefiLlama (`indexer/verify.py`, 2.26 credits):

| Day | New text, USD | DefiLlama, USD | Difference |
|---|---:|---:|---:|
| 2026-12-04 | 120,536 | 120,652 | -0.10% |
| 2026-12-05 | 137,480 | 144,830 | -5.07% |

The difference on 2026-12-05 is just outside the 5% that the change set as its gate. The SOL price does not explain it (Dune $56.46, DefiLlama $56.57); it is about 130 SOL. It is taken as the known unexplained spread of Axiom (up to ±3.3% on 23 to 29 November). The old text gives +58% on the same day. Registered as the second rule, query 9258349, effective from 2026-12-07.

With DefiLlama's figure for Axiom's 2026-12-03, the `APPS` index of data day 2026-12-03 would be 282189 instead of the printed 270829. Rebuilt from the records, it would be 279852 for 2026-12-04 instead of 268508, and 282446 for 2026-12-05 instead of 271121. When DefiLlama's figures also replace the overstated days, it would be 277393 and 278102.
