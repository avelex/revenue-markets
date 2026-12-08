<h1>
  <img alt="REM" src="assets/wordmark-badge.svg" height="36">
</h1>

REM measures the daily revenue of major Solana protocols, groups it into 11 sectors, and publishes each sector's share of the total as a daily index. Each index can be traded as a perpetual market on Solana: a trader goes long or short a sector's share of protocol revenue, and funding pays the side that was right about the published number.

![REM — Solana revenue, unlocked for trading. 11 sectors, verifiable revenue records, built on Solana.](assets/readme-banner.webp)

The short description of the idea is in the [one-pager](One-Pager.md). This file describes what is built: how the index is calculated, how the parts fit together, where the programs are deployed, and how to check each claim.

## Contents

- [Status](#status)
- [Architecture](#architecture)
- [How the daily index is calculated](#how-the-daily-index-is-calculated)
- [Flows](#flows)
- [Market mechanics](#market-mechanics)
- [Devnet deployment](#devnet-deployment)
- [On-chain proof](#on-chain-proof)
- [Verify it yourself](#verify-it-yourself)
- [Run it](#run-it)
- [Trust assumptions and limits](#trust-assumptions-and-limits)
- [Glossary](#glossary)
- [Repository map](#repository-map)

## Status

| Part | State |
|---|---|
| Registry | 59 protocols in 11 sectors, each with a revenue rule published as a public Dune query |
| Revenue records | 20 days, 2026-11-17 to 2026-12-06: 1,180 records, none missing |
| Daily index | Data day 2026-12-03, Merkle root `1ccc5e8d…8cce`; four data days are on-chain (2026-11-30 to 2026-12-03) |
| Programs | `oracle-print` and `perp-market` deployed on Solana devnet on 2026-12-07; `test-faucet` hands out test USDC there |
| Markets | 7 of the 11 sectors have a perpetual market on devnet |
| Web application | Landing page at `/`, trading page at `/trade` (Devnet or Simulation mode), published at https://rem-kohl.vercel.app/ |
| Daily run | `indexer/daily.py`, started every day at 02:00 UTC by GitHub Actions |

Nothing is deployed on mainnet. Test USDC on devnet has no value.

## Architecture

Data moves in one direction. Each stage reads only the files of the stage before it, and the web application reads the same public files that anyone can read.

```mermaid
flowchart LR
  subgraph pipeline["Pipeline (Python, standard library only)"]
    REG["registry/protocols.json<br/>59 protocols, 11 sectors"]
    RULES["rules/&lt;id&gt;.sql<br/>one revenue rule per protocol"]
    ROWS["indexer/rows.py"]
    RECORDS[("data/&lt;day&gt;/rows.jsonl<br/>data/&lt;day&gt;/tx/&lt;id&gt;.jsonl")]
    IDX["indexer/index.py<br/>indexer/merkle.py"]
    INDEX[("data/&lt;day&gt;/index.json")]
  end
  DUNE[("Dune<br/>public queries over chain tables")]
  subgraph solana["Solana devnet"]
    OP["oracle-print<br/>one print account per data day"]
    PM["perp-market<br/>markets, quotes, positions"]
    VAULT[("USDC vault per market")]
  end
  subgraph web["frontend (Vite, React), published by Vercel"]
    LAND["/ landing page"]
    TRADE["/trade trading page"]
  end
  WALLET(["Wallet"])
  DAILY["indexer/daily.py<br/>GitHub Actions, 02:00 UTC"]

  RULES -- "published by indexer/publish.py" --> DUNE
  REG --> ROWS
  DUNE -- "revenue of one protocol and day" --> ROWS
  ROWS --> RECORDS --> IDX --> INDEX
  INDEX -- "index values and Merkle root" --> OP
  OP -- "latest print and its age" --> PM
  PM --- VAULT
  RECORDS -- fetch --> LAND
  INDEX -- fetch --> LAND
  INDEX -- fetch --> TRADE
  TRADE -- "RPC reads, view simulations" --> PM
  DAILY -. "runs each due data day" .-> ROWS
  DAILY -. "publish_print, then keeper" .-> OP
  TRADE -- "transaction to sign" --> WALLET -- "signed transaction" --> PM
```

| Component | Where | What it does |
|---|---|---|
| Registry | `registry/protocols.json`, `registry/check.py` | Lists the protocols, their sector, their public source and their rules (`query_id`, `sha256`, `effective_from`) |
| Rules | `rules/<id>.sql`, `rules/common.sql` | The SQL that defines a protocol's revenue from chain tables; published as a public Dune query |
| Row builder | `indexer/rows.py`, `indexer/dune.py` | Runs the rule of each protocol for one day and appends one revenue record |
| Index builder | `indexer/index.py`, `indexer/merkle.py` | Computes the sector indexes, the Merkle root and the weekly-move statistic |
| `oracle-print` | `onchain/programs/oracle-print` | Stores one immutable print per data day: index values and Merkle root |
| `perp-market` | `onchain/programs/perp-market` | Collateral, maker quotes, orders, funding and liquidation against the print |
| `test-faucet` | `onchain/programs/test-faucet` | Devnet only: one instruction, `claim`, tops a wallet up to 10,000 test USDC. No admin, no state; it takes no part in trading |
| Web application | `frontend/` | Shows the index and its records, and trades through the wallet |
| Daily run | `indexer/daily.py`, `.github/workflows/daily.yml` | Takes each due data day through records, index, print, pointer and keeper, in that order |

The page holds no key. In Devnet mode the Solana code is loaded with `import()`, so the landing page and the Simulation mode never download it.

## How the daily index is calculated

The index of a sector is its share of the revenue that all registered protocols earned in the last 14 days. The calculation is in `indexer/index.py` and is fixed by the [`sector-index`](openspec/specs/sector-index/spec.md) spec.

**1. One revenue record per protocol and UTC day.** `indexer/rows.py` takes the rule in force for the day, checks that the text Dune returns for the rule's query has the SHA-256 hash stored in the registry, and runs it for that day. The query reads only chain tables. A record states the native amount of each asset, the USD price applied to it (the price at the end of that UTC day), the transaction count, and the hash of the list of transactions. If the query fails or its text does not match the hash, the record is marked missing; no value is taken from another source.

**2. Window revenue.** For data day `D`, the window revenue of a protocol is the sum of its records over the 14 days that end on `D`. A single negative day is counted in full. A negative sum over the window is counted as zero.

**3. Missing records.** If the window holds missing records, the protocols concerned are measured by their share of revenue in the window of the previous index. Below 1% the index is computed with each missing record as zero. At 1% or more no index is computed for that day.

**4. Sector share.** The window revenue of a sector's protocols is divided by the window revenue of all registered protocols.

```
index(sector, D) = window revenue of the sector's protocols / window revenue of all protocols
```

**5. Published precision.** A share is published as a whole number of millionths, so one unit is 0.0001 percentage point: `313508` is 31.3508%. Rounding uses the largest-remainder method, with ties broken in the fixed sector order, so the 11 values always sum to exactly 1,000,000.

**6. Merkle root.** Every revenue record of the window is a leaf, byte for byte as it stands in `rows.jsonl`. The tree is a flat binary SHA-256 tree: leaf `H(0x00 || record)`, node `H(0x01 || left || right)`, leaves ordered by day and then by protocol id as byte strings, and a node without a sibling carried up unchanged. Because a record's bytes are a leaf, a record that exists is never rewritten.

**7. Weekly-move statistic and leverage.** For each sector the statistic is the largest relative change of its index between two days that are 7 days apart, within the 365 data days ending on `D`. A sector gets a market at leverage `L` only if the statistic times `L` is below 95%. Days before the project's own records are taken from the DefiLlama daily revenue series for the same protocols, and a statistic that uses them is marked provisional. That series is never used for an index value.

The index for data day 2026-12-03 (window 2026-11-20 to 2026-12-03, 826 revenue records, $31.89M of window revenue):

| Sector | Position | Protocols | Index, % | Weekly move (provisional) | Market on devnet | Highest leverage |
|---|---:|---:|---:|---:|---|---|
| `LAUNCH` | 0 | 7 | 38.4690 | 14.7% | yes, id 0 | 2x |
| `APPS` | 1 | 17 | 27.0829 | 24.8% | yes, id 1 | 2x |
| `DEX` | 2 | 5 | 10.1560 | 16.6% | yes, id 2 | 2x |
| `PERPS` | 3 | 3 | 6.6747 | 127.6% | no | none |
| `CARDS` | 4 | 5 | 9.5580 | 83.0% | yes, id 4 | 1x |
| `MINING` | 5 | 3 | 3.9077 | 44.0% | yes, id 5 | 2x |
| `YIELD` | 6 | 12 | 1.3164 | 65.4% | yes, id 6 | 1x |
| `DEPIN` | 7 | 2 | 1.2037 | 103.8% | no | none |
| `PREDICT` | 8 | 1 | 0.6161 | no statistic | no | none |
| `PRIVACY` | 9 | 2 | 0.4844 | 369.3% | no | none |
| `MEV` | 10 | 2 | 0.5311 | 58.3% | yes, id 10 | 1x |

The market and leverage columns are what is deployed on devnet; the statistic is recomputed with every data day.

The position is the sector's place in `SECTORS` of `registry/check.py`. That list is append-only: its order is the tie-break of the rounding, the order of the values in a print, and the `market_id` of a single-sector market. `PERPS`, `DEPIN` and `PRIVACY` fail the listing rule at every leverage, and `PREDICT` has no statistic because its index was zero on a day of the period.

## Flows

### Daily publication

```mermaid
sequenceDiagram
  autonumber
  participant R as indexer/rows.py
  participant D as Dune
  participant F as data/<day>/
  participant I as indexer/index.py
  participant P as Publisher key
  participant O as oracle-print
  participant M as perp-market

  loop each registered protocol
    R->>D: GET query text of the rule in force
    D-->>R: text
    R->>R: SHA-256 of the text equals the registry hash?
    R->>D: run the text for the day
    D-->>R: amounts per asset, prices, transactions
    R->>F: append one revenue record, write its transaction list
  end
  I->>F: read the records of the 14-day window
  I->>I: window revenue, sector shares, rounding to 1,000,000
  I->>I: Merkle root over the window's records
  I->>F: write index.json
  P->>O: publish_print(data_day, indexes, merkle_root)
  O->>O: day is later than the latest print, values sum to 1,000,000
  O->>O: no guarded sector moved more than 30%
  O-->>P: print account created, never changed again
  Note over M: quotes posted under the previous print stop being live
  M->>O: settle_funding reads the new print
  M->>M: funding between longs and shorts, once per print
```

### One trade

```mermaid
sequenceDiagram
  autonumber
  actor T as Trader
  participant UI as /trade
  participant W as Wallet
  participant M as perp-market
  participant O as oracle-print
  participant V as Market vault

  T->>UI: deposit test USDC
  UI->>W: transaction to sign
  W->>M: deposit_collateral
  M->>V: USDC from the trader's token account
  T->>UI: size and side
  UI->>M: quote_order (simulated, no transaction)
  M->>O: latest print and its age
  M-->>UI: fill price, fee, required margin, estimated liquidation index
  T->>UI: confirm
  UI->>W: transaction to sign
  W->>M: place_order with a limit price
  M->>M: fill in full against one maker quote, or reject
  M-->>UI: TradeFilled
  Note over M,O: each new print, settle_funding moves funding between longs and shorts
  Note over M,O: equity below maintenance margin at the index, anyone can liquidate
  T->>UI: close
  UI->>W: transaction to sign
  W->>M: place_order on the other side
  T->>UI: withdraw
  W->>M: withdraw_collateral
  M->>V: USDC back to the trader
```

## Market mechanics

The full contract is the [`perp-market`](openspec/specs/perp-market/spec.md) spec. In short:

- **Contract.** One contract is worth $1,000 per 1 percentage point of index. The smallest position is 0.01 contracts. Notional is size times $1,000 times price.
- **Margin.** USDC, isolated per trader and per market. Opening or increasing a position needs collateral of at least notional divided by the market's maximum leverage, after any unrealized loss at the index.
- **Maker quotes.** A trader with an account in a market can post one two-sided quote. A market holds at most eight live quotes. A quote must be backed by collateral for both of its sides and must lie within the price band around the index. Quotes end when a new print is published.
- **Orders.** An order fills immediately and in full against one maker quote (lowest ask for a buy, highest bid for a sell) or is rejected with no state change. Orders carry a limit price. The taker pays the fee; it goes to the market's insurance fund. Long open interest always equals short open interest.
- **Mark price.** The midpoint of the best live bid and ask. It carries the traders' expectation; the print carries the measured fact.
- **Funding.** Once per print, on the difference between the time-weighted average mark price since the previous print and the index in the new print. Longs pay when the average was above the index, shorts when it was below. Funding is zero-sum between the two sides and capped per print.
- **Liquidation.** Decided on the index, never on the mark price: a position is liquidatable when its equity at the index falls below the maintenance margin. Anyone with an account in the market can take the position over at the index and receives 1% of its notional.
- **Insurance fund.** One per market. It covers a shortfall of a liquidated position. If a shortfall exceeds it, the market becomes close-only until the admin adds USDC; losses are not passed to other traders.
- **Guards.** A market rejects new exposure and withdrawals when the latest print is older than its maximum print age, and new exposure while paused by the admin. Reducing and closing stay possible.

Parameters of the devnet markets, read from the market accounts on 2026-12-07:

| Market | Max leverage | Maintenance margin | Taker fee | Price band | Funding cap | Open interest cap | USDC in vault |
|---|---:|---:|---:|---:|---:|---:|---:|
| `LAUNCH` | 2x | 5% | 0.1% | 10% | 2% | $600,000 | 645,548.00 |
| `APPS` | 2x | 5% | 0.1% | 10% | 2% | $500,000 | 508,744.87 |
| `DEX` | 2x | 5% | 0.1% | 10% | 2% | $300,000 | 269,844.00 |
| `CARDS` | 1x | 5% | 0.1% | 10% | 2% | $220,000 | 422,648.00 |
| `MINING` | 2x | 5% | 0.1% | 10% | 2% | $180,000 | 161,472.00 |
| `YIELD` | 1x | 5% | 0.1% | 10% | 2% | $120,000 | 143,408.00 |
| `MEV` | 1x | 5% | 0.1% | 10% | 2% | $80,000 | 89,376.00 |

On devnet the maximum print age is 30 days and the funding divisor is 1 in every market. The 30 days exist so that one seeded daily index keeps the devnet markets tradable; it is not a production value.

## Devnet deployment

Read from chain on 2026-12-07. Addresses and signatures in this section and the next go stale if devnet is reset or the programs are redeployed.

| What | Address |
|---|---|
| `oracle_print` program | [`9AKbeNmqgMnF1PM89yfcEt95hWMJAHdBwgwxLbDzxjRz`](https://explorer.solana.com/address/9AKbeNmqgMnF1PM89yfcEt95hWMJAHdBwgwxLbDzxjRz?cluster=devnet) |
| `perp_market` program | [`HmZ3W5CotNBypskazggsqRsSnArNdkFLWj9B6rEpmKeP`](https://explorer.solana.com/address/HmZ3W5CotNBypskazggsqRsSnArNdkFLWj9B6rEpmKeP?cluster=devnet) |
| `test_faucet` program | [`9z7s3U7DBnSswMFfmb9KZbSHQDniu5GteFcYJpygJrUP`](https://explorer.solana.com/address/9z7s3U7DBnSswMFfmb9KZbSHQDniu5GteFcYJpygJrUP?cluster=devnet) |
| `oracle_print` program data | [`D1bsXKkyKnAcr8XB2uKKuUiYPtTEZ9ncnDkqTv64Fdiy`](https://explorer.solana.com/address/D1bsXKkyKnAcr8XB2uKKuUiYPtTEZ9ncnDkqTv64Fdiy?cluster=devnet) |
| `perp_market` program data | [`HqBmyK1CY2StoFai64tCov4ra3jKBnjzxtPU5wnVUP8p`](https://explorer.solana.com/address/HqBmyK1CY2StoFai64tCov4ra3jKBnjzxtPU5wnVUP8p?cluster=devnet) |
| `test_faucet` program data | [`GvKiFM25sVV8tAN8FiSiX6sRNjSooACG6nbgw1aK7kDx`](https://explorer.solana.com/address/GvKiFM25sVV8tAN8FiSiX6sRNjSooACG6nbgw1aK7kDx?cluster=devnet) |
| Deployer, upgrade authority of the three programs, oracle admin, market admin, holder of the test USDC reserve | [`CtxvsRZQQVbESUCFbNu6uATrqexH7DqfKLF1RvVo3dbx`](https://explorer.solana.com/address/CtxvsRZQQVbESUCFbNu6uATrqexH7DqfKLF1RvVo3dbx?cluster=devnet) |
| Oracle publisher | [`FSGwC6M3mDZrAeAk91WRfe2hTdc9GdRm76V7MJJ2ZEoz`](https://explorer.solana.com/address/FSGwC6M3mDZrAeAk91WRfe2hTdc9GdRm76V7MJJ2ZEoz?cluster=devnet) |
| Test USDC mint (6 decimals, mint authority is the address below) | [`5BCHabUUzLc6hu82zSuu6oXg5L5aXNNw1749mq1h7gim`](https://explorer.solana.com/address/5BCHabUUzLc6hu82zSuu6oXg5L5aXNNw1749mq1h7gim?cluster=devnet) |
| Mint authority of test USDC: `test_faucet`, seed `"authority"`; no key signs for it | [`GSWc6ArbTRbZ5X4EKkU1SKpUyrZekgDtcX5JG9HEkfhF`](https://explorer.solana.com/address/GSWc6ArbTRbZ5X4EKkU1SKpUyrZekgDtcX5JG9HEkfhF?cluster=devnet) |

Program accounts, each derived from fixed seeds and owned by its program:

| Account | Seeds | Address |
|---|---|---|
| Oracle configuration | `"oracle_config"` | [`4mXNnfUKFVCsuPfgXhiqgzYjGNtwSRq7Uhzdwwk4bWfU`](https://explorer.solana.com/address/4mXNnfUKFVCsuPfgXhiqgzYjGNtwSRq7Uhzdwwk4bWfU?cluster=devnet) |
| Print of data day 2026-11-30 | `"print"`, `data_day` as `u32` LE (days since 1970-01-01: 20787) | [`ALdxqfnBzPEJbVHcX3aR6PAkwmYv2DdYE68MRzh5RycT`](https://explorer.solana.com/address/ALdxqfnBzPEJbVHcX3aR6PAkwmYv2DdYE68MRzh5RycT?cluster=devnet) |
| Protocol configuration | `"config"` | [`HBJdXErxiHQ8d6rMeRpUbLMqCugQ3ofBKHWmRmeF5tce`](https://explorer.solana.com/address/HBJdXErxiHQ8d6rMeRpUbLMqCugQ3ofBKHWmRmeF5tce?cluster=devnet) |

Markets. Seeds: market `"market"`, `market_id` as `u16` LE; venue `"venue"`, market address; vault `"vault"`, market address. A trader account is `"trader"`, market address, owner address.

| Market | `market_id` | Market account | Venue (maker quotes) | USDC vault |
|---|---:|---|---|---|
| `LAUNCH` | 0 | [`HriBXdB8YhUdFeMjLQCnfB9VVBrSievUavJ8XUX8m1LU`](https://explorer.solana.com/address/HriBXdB8YhUdFeMjLQCnfB9VVBrSievUavJ8XUX8m1LU?cluster=devnet) | [`8aj4DmYh2LhBzpdBmfCnm6CXCeetXNU9uhExymHq9k1D`](https://explorer.solana.com/address/8aj4DmYh2LhBzpdBmfCnm6CXCeetXNU9uhExymHq9k1D?cluster=devnet) | [`9QiuP7848uZBTNiTvfxRZNvnMmjqSue7xwXK19Su7vS8`](https://explorer.solana.com/address/9QiuP7848uZBTNiTvfxRZNvnMmjqSue7xwXK19Su7vS8?cluster=devnet) |
| `APPS` | 1 | [`Uf9dskVSgcKdbTqtMGMUrRy1vXQ2yQnTemXdJNMb9SV`](https://explorer.solana.com/address/Uf9dskVSgcKdbTqtMGMUrRy1vXQ2yQnTemXdJNMb9SV?cluster=devnet) | [`5YmfvZP9GyesyYCeUcrdwfVJWJbif1M1m3dYRH8rX8tX`](https://explorer.solana.com/address/5YmfvZP9GyesyYCeUcrdwfVJWJbif1M1m3dYRH8rX8tX?cluster=devnet) | [`87N7RBcKkvbqC2UxfCF1KBBxBvnUB9t5tQbZdf1jb7Qq`](https://explorer.solana.com/address/87N7RBcKkvbqC2UxfCF1KBBxBvnUB9t5tQbZdf1jb7Qq?cluster=devnet) |
| `DEX` | 2 | [`7aDe6bJX8WxoJokbkoAiyHfqs6DBbyHNKcYwGB4saBti`](https://explorer.solana.com/address/7aDe6bJX8WxoJokbkoAiyHfqs6DBbyHNKcYwGB4saBti?cluster=devnet) | [`Fu1sjXmwSiwYX2uDgq9YpFrYm6ZTQp6RP69nS22QWL2D`](https://explorer.solana.com/address/Fu1sjXmwSiwYX2uDgq9YpFrYm6ZTQp6RP69nS22QWL2D?cluster=devnet) | [`5dkS5xGDtLYMA4ewpxnw1AV7geRAYTsAqHoUGxaHFuLx`](https://explorer.solana.com/address/5dkS5xGDtLYMA4ewpxnw1AV7geRAYTsAqHoUGxaHFuLx?cluster=devnet) |
| `CARDS` | 4 | [`P1k7EcmPGf2zHnHCVH3NwoecVB3xqy5vioCo85JBJ5z`](https://explorer.solana.com/address/P1k7EcmPGf2zHnHCVH3NwoecVB3xqy5vioCo85JBJ5z?cluster=devnet) | [`2eujCY9wnAGnqSfgrqdAcPms4JNsFky4BSfz9BXbcKmi`](https://explorer.solana.com/address/2eujCY9wnAGnqSfgrqdAcPms4JNsFky4BSfz9BXbcKmi?cluster=devnet) | [`4DLvkANG59GRUgjXLWhzSLW6GmVjGJ7GdktfXCL8SBvm`](https://explorer.solana.com/address/4DLvkANG59GRUgjXLWhzSLW6GmVjGJ7GdktfXCL8SBvm?cluster=devnet) |
| `MINING` | 5 | [`B35FnsG1UrbfT8hWPVE3FtnzDydqj5ocaDkpybetyFGn`](https://explorer.solana.com/address/B35FnsG1UrbfT8hWPVE3FtnzDydqj5ocaDkpybetyFGn?cluster=devnet) | [`HnZNETSzKtdFASp1fBZVmZ7hyLRJBYtpDL48bgbzTsmf`](https://explorer.solana.com/address/HnZNETSzKtdFASp1fBZVmZ7hyLRJBYtpDL48bgbzTsmf?cluster=devnet) | [`6F8Cueyx2rMBTsUNHcG33NKPr6wkqo84GpagP31m4sFM`](https://explorer.solana.com/address/6F8Cueyx2rMBTsUNHcG33NKPr6wkqo84GpagP31m4sFM?cluster=devnet) |
| `YIELD` | 6 | [`CLdmCS5jxqABa4nkCSooLVYCndS6RoGZfk2UfhBaLxMt`](https://explorer.solana.com/address/CLdmCS5jxqABa4nkCSooLVYCndS6RoGZfk2UfhBaLxMt?cluster=devnet) | [`3xwDpkH616LWjaZZJxUZpdB5hyGEBd2YMMveMBP7LiX9`](https://explorer.solana.com/address/3xwDpkH616LWjaZZJxUZpdB5hyGEBd2YMMveMBP7LiX9?cluster=devnet) | [`CnaGbgVwgXr1PxfK5MmtWvS3tQzH7tiwR4QncdavL75S`](https://explorer.solana.com/address/CnaGbgVwgXr1PxfK5MmtWvS3tQzH7tiwR4QncdavL75S?cluster=devnet) |
| `MEV` | 10 | [`H15XvfHevh5wdVLj67cXpBwoLeUTUGjk3YozC4y4VtSG`](https://explorer.solana.com/address/H15XvfHevh5wdVLj67cXpBwoLeUTUGjk3YozC4y4VtSG?cluster=devnet) | [`B5wjQATNmfGSYtGrako2TKE2vQQxZPKkUsPi6P9xBete`](https://explorer.solana.com/address/B5wjQATNmfGSYtGrako2TKE2vQQxZPKkUsPi6P9xBete?cluster=devnet) | [`8BWKak4fmHapwe7H6JNkXsDHbCXhX5vRe5Gj2AjxRwui`](https://explorer.solana.com/address/8BWKak4fmHapwe7H6JNkXsDHbCXhX5vRe5Gj2AjxRwui?cluster=devnet) |

The seven guarded sectors in the oracle configuration (`guarded_mask` 1143) are exactly the sectors of these seven markets.

## On-chain proof

The first five subsections list every transaction of both programs up to the first trades on 2026-12-07: 6 for `oracle_print` and 45 for `perp_market`, all successful. The sixth lists what the first daily run added the same day. Each link opens the transaction in Solana Explorer.

### The print equals the published file

The print account [`ALdxqfnBzPEJbVHcX3aR6PAkwmYv2DdYE68MRzh5RycT`](https://explorer.solana.com/address/ALdxqfnBzPEJbVHcX3aR6PAkwmYv2DdYE68MRzh5RycT?cluster=devnet) was read from chain and compared with `data/2026-11-30/index.json`:

| Field | On chain | `index.json` |
|---|---|---|
| Data day | 20787 (2026-11-30) | `2026-11-30` |
| Merkle root | `ec3ade5c810094f887ed648bf2bed1616ed9b82dcc8f4981e89fb0d898a76305` | `ec3ade5c810094f887ed648bf2bed1616ed9b82dcc8f4981e89fb0d898a76305` |
| Published at | 2026-12-07 05:22:53 UTC | |
| Override | no | |

| Sector | On chain | `index.json` |
|---|---:|---:|
| `LAUNCH` | 353,987 | 353,987 |
| `APPS` | 313,508 | 313,508 |
| `DEX` | 101,997 | 101,997 |
| `PERPS` | 55,694 | 55,694 |
| `CARDS` | 94,655 | 94,655 |
| `MINING` | 39,474 | 39,474 |
| `YIELD` | 11,668 | 11,668 |
| `DEPIN` | 12,977 | 12,977 |
| `PREDICT` | 6,062 | 6,062 |
| `PRIVACY` | 4,571 | 4,571 |
| `MEV` | 5,407 | 5,407 |

The values sum to 1,000,000 and positions 11 to 31 of the print are zero. [Verify it yourself](#verify-it-yourself) has the command that repeats this comparison and the one that rebuilds the root from the records.

### Oracle

| Step | Signer | Transaction |
|---|---|---|
| Program deployment | deployer | [`63AXzksv…iGsC`](https://explorer.solana.com/tx/63AXzksvfiuQVDHHFHPbaKg5pTpEHar2FgAT5Mjn5TSYDEEDMBy4ZLH9bJuD9KESga9CQ6EspMuf27Z3Wg89iGsC?cluster=devnet), [`2HmKSvGm…JqK7`](https://explorer.solana.com/tx/2HmKSvGmNkG91BwmsRXZjpzsBJi4eQHzidmu1WzL8L97S725QV9GS6zGUcvAUxhwW9cwrsDJH5C9WheDf1dHJqK7?cluster=devnet), [`FpFvpBLy…Z4qS`](https://explorer.solana.com/tx/FpFvpBLyVsky1itj4GJW8P3N9TFTeQj8YN7xS6AtgwJHefjCKkTz5BHsrH1Qfj5ZgSNenU4eVztHv1JXbeqZ4qS?cluster=devnet) |
| `init_oracle`: sets admin and publisher | deployer | [`4d3XWoKj…bT5S`](https://explorer.solana.com/tx/4d3XWoKjMnspLnGTpEZzEeHCsF23VmDAxthL5mLAnuTyVa9J8WwBJPDvPhfLgtyKqJjDadFdUSz2EYDFnGfJbT5S?cluster=devnet) |
| `set_guarded` for the seven market sectors | deployer | [`jSFjENdp…NRfm`](https://explorer.solana.com/tx/jSFjENdpqzZgsSiM7rZyw4m6fg2vbCHBZsF9t7SDqfqcNMBgZzJyRyByBx1QXMuzgMYHPE8WSj547bBm3rxNRfm?cluster=devnet) |
| `publish_print` for data day 2026-11-30 | publisher | [`2RTb6dDh…mif7`](https://explorer.solana.com/tx/2RTb6dDhQtmahJfTVbcnJ4UoJ15u1cnHcPB7y146xP5XpREsuoyPVuR8RfbJ4x4UkndhFaPxPY1nKeo8bbB1mif7?cluster=devnet) |

### Protocol and markets

| Step | Signer | Transactions |
|---|---|---|
| Program deployment | deployer | [`251avtEo…eZ7H`](https://explorer.solana.com/tx/251avtEoMuojrCB1K8m6oibNwZied32nuaZwb7MnjRkHkNmAB1x7vtcSGeTJ595Z7sGvERbBh7agjYA6NckLeZ7H?cluster=devnet), [`4efLRNPU…WjXk`](https://explorer.solana.com/tx/4efLRNPUSz3214VxDHvHjPpjeXj7VW6f5sRTtqBxwrCmYCx1QefXD6faShh7kw999bVcZaGMbFA5ACWd1sbXWjXk?cluster=devnet), [`ANhsnwrN…jpUA`](https://explorer.solana.com/tx/ANhsnwrNybYnfHeTWtFbuJjAne7HtfdjPjrGu3xcw8m6RQzvWjvY4hdwbRFeVEg7EwtghtHjbNgyNRtcPg6jpUA?cluster=devnet) |
| `init_protocol`: sets admin and USDC mint | deployer | [`5u7vK3t9…WPgx`](https://explorer.solana.com/tx/5u7vK3t9mYFS8ZH7jWUowKbp4hrPC4SgT2FpYbrFZSNEwzXTcNkqCP2jaJRbZKUH2QLvmfTvpCYnfHKxiTDoWPgx?cluster=devnet) |
| `create_market` × 7 | deployer | APPS [`52JrnELL…ePJK`](https://explorer.solana.com/tx/52JrnELLbBDrZMqQnYEtuRmUkfrm2Ggqs2Dk3YUWorEBQLD2JZ3Pno3ry5czpcJN4JWCYUCA9zadk9xtzFPyePJK?cluster=devnet), LAUNCH [`4vQPL57g…KduJ`](https://explorer.solana.com/tx/4vQPL57g4JoGCzfqUvPn8LEYfePExPcXCeCdDd7QevUtb3iHG9LQpDcVES6Z9b4f7TapCgDcfuMSXtmaEEY4KduJ?cluster=devnet), DEX [`5GkLZYrL…LttQ`](https://explorer.solana.com/tx/5GkLZYrLe8LjkFkA3QVj9GRA7y12NHwVJKgLnGF8yhw18NWibyZyoiPvkvBNrh1Ry6kpF7aLYq9QmoEYnasuLttQ?cluster=devnet), MINING [`L3jnVFo5…S6Er`](https://explorer.solana.com/tx/L3jnVFo5ghUEHS5mWj1nyr6C6hsmrsSY2uaf5s8M4QwNbsbg1JbiNXW4X1yjFxyTsjJAL2KnCFka8YC5KLYS6Er?cluster=devnet), CARDS [`3Sx62AcA…K8Pa`](https://explorer.solana.com/tx/3Sx62AcAEZ3g6CJApXwcbsYuJTidwXrvRYH2QG9K8pHiavhzJydebqGkJDbFCmHX64UkV1qtdpw5CX9S16CHK8Pa?cluster=devnet), YIELD [`5QDBK3Dd…nLFb`](https://explorer.solana.com/tx/5QDBK3DdYH5UGeKTqPBGfcZBknjcDPctPWiGGStPxWWWRPPMp3SwNUX91VUUsNCqVf5Xyw7M4GioJ58v1TK5nLFb?cluster=devnet), MEV [`2F8r6JPW…yamq`](https://explorer.solana.com/tx/2F8r6JPWWCgwG9LjfuQAE1fWxVkyPZ2yQ4R4bnzJ9yJFjLFjoKz4Eyj3vUtfkVQxwTmnn8HBCEGRby9FAiF1yamq?cluster=devnet) |

### Makers

Two makers, [`Cdbe6KkzjfX7eSUXmHCedmJet8U2E5o1y7uUtshYiubU`](https://explorer.solana.com/address/Cdbe6KkzjfX7eSUXmHCedmJet8U2E5o1y7uUtshYiubU?cluster=devnet) and [`3utepM6z4nFNzSLRqr4NG5PD9zboFp3pWotzksmcDWsw`](https://explorer.solana.com/address/3utepM6z4nFNzSLRqr4NG5PD9zboFp3pWotzksmcDWsw?cluster=devnet), each deposited collateral and posted one two-sided quote in every market.

| Step | Maker | Transactions |
|---|---|---|
| `deposit_collateral` × 7 | first | APPS [`4g3WoXmy…NAzk`](https://explorer.solana.com/tx/4g3WoXmyu8irfMKx1W8J64HEyMdtd8C2K5R3iGvz5jxMFvRHFguPewCebhEND6Tiv2EcFmd2ezh91gHdpKJDNAzk?cluster=devnet), LAUNCH [`awWd6fEf…9cM5`](https://explorer.solana.com/tx/awWd6fEfknmJtAjoJiYrMoMvB7dxKpunpd9UQzWWAxZco5phjb6Yaqs5FjbiNCZeehb4A2WPvTANdB2Nsc89cM5?cluster=devnet), DEX [`4cPpxW9c…i5Du`](https://explorer.solana.com/tx/4cPpxW9ckaMAyL3BQCBrsdPe3QVRwLoSsDtAYv7d4e3yXBYjCeVWrmNSA8pCL4cwYYzxcLMTmzqjWLEW1bXFi5Du?cluster=devnet), MINING [`2KikSW5H…DPnS`](https://explorer.solana.com/tx/2KikSW5HH5gK85WN2rggBMUsCd74LrPZiNh42KYLEYwUcuPqt5tBZGouxYotCCxsh4FTiVzCqonKCtuBvt19DPnS?cluster=devnet), CARDS [`tPJzn4qe…neDT`](https://explorer.solana.com/tx/tPJzn4qeGVuze7Zx8rzTuSfTdgB1Zky9zPFDEHyk2umioRJ2fgyvQJLqgLUNFG8qqhhYu5xak5L5Ra9jnpwneDT?cluster=devnet), YIELD [`3dmEXoDd…Ztbt`](https://explorer.solana.com/tx/3dmEXoDdRWZvJxXAyPjYxiPJZGVXUvMfChN1c7zeEHWueCg9cFtihnTQZp1NKMPZTEaL3ayAHfYnZH2qDoAWZtbt?cluster=devnet), MEV [`4WCDv85P…D26k`](https://explorer.solana.com/tx/4WCDv85Pru7Jf687emqpwuPz1GLLGJKZxZSFhDWtYkVy61rrDcAs7aH73xar18tWtXqTJWi3A82eSYeRhYSvD26k?cluster=devnet) |
| `deposit_collateral` × 7 | second | APPS [`5SPN2jsr…6ac7`](https://explorer.solana.com/tx/5SPN2jsrA5urekPJDLQsHQgqwqnfPofpu23cEvXke8men4jZMtn8diMmytuny387Ggro4Et7WFPQZFZuHgad6ac7?cluster=devnet), LAUNCH [`5jG79rjB…ni21`](https://explorer.solana.com/tx/5jG79rjBYWndVHqTbUM7pywP7ShQtNeXFshCFbkwT7bjusDBhER1oK3uim5JedZWSxebMWoLH1zcEfV5TvF1ni21?cluster=devnet), DEX [`356e5cmm…xUDv`](https://explorer.solana.com/tx/356e5cmmVBGmwJ9FdYPqUSKysXBmevacM3gpubDX9Zc5U7dfEWroQ19Gwy44gSE9g3ChMH6RMY5Fy6YYX6CSxUDv?cluster=devnet), MINING [`55fywqdE…m7Fi`](https://explorer.solana.com/tx/55fywqdE8EPUzrGXTRA2MPdY44H3Kh3ur8PhzWpQDh8qoTGKsW36zgrdZAMmpSCwLSU3KU87HVWPM2dLJXwdm7Fi?cluster=devnet), CARDS [`4vVNKWxW…JKmL`](https://explorer.solana.com/tx/4vVNKWxWX6bS3SF1Rf2m87N4tTsJKg1o8B29tqrobd6F3FZ1Sw1EvANRzZTZm39FiU58QwAnTXog3rLQ8zagJKmL?cluster=devnet), YIELD [`eXNWsq8X…2Ynd`](https://explorer.solana.com/tx/eXNWsq8Xm9wL9fA1gXBvGkWHQVZd8VzFFe62Lt5QzrSbwvsqoUqLRFo1A7a5DMtVR5JQupRMaFsmyciRpFk2Ynd?cluster=devnet), MEV [`4xeookB6…fj3r`](https://explorer.solana.com/tx/4xeookB6qLKm4xmkgxSmuduNwDfNSD16WqKVvrsdHVF4YsTQvCCwmviMuyJP489tic4TQ7xR4JXBnWvBbYg8fj3r?cluster=devnet) |
| `post_quote` × 7 | first | APPS [`CkTU44sX…LouK`](https://explorer.solana.com/tx/CkTU44sXzbjXXJ9EhgqntFgVyXgoPhVsR1zgtMgzEXgLfn5F6w5tCXVvyQ8EdusezYjNGBc84o1HB3DDqejLouK?cluster=devnet), LAUNCH [`5aYoXpBN…cgg1`](https://explorer.solana.com/tx/5aYoXpBNQmVpzRR8WVDcYvPQsXq8dc6hTJqhcXsNSef3JxYcoyxqr2YLYQ5Pvj9ytQnd6jQnrTwQrrVr4KnKcgg1?cluster=devnet), DEX [`J4xgGJfm…FmBj`](https://explorer.solana.com/tx/J4xgGJfmcc5EkwqqWZKgswwtxs1VEtrYfc9wJPJJ1jR9RxkmKZGdGUJH6DVMejwx1ymgqDeBM9okpGmsQZRFmBj?cluster=devnet), MINING [`42p8qJgJ…RAet`](https://explorer.solana.com/tx/42p8qJgJTpKkB8uPhzR6kZAzncdvjSoSPYiWm4J3Uu1Yu3zbj5Wo7eB1dXXRHd15AJ7r8nRkdFBoEFZV8WBxRAet?cluster=devnet), CARDS [`5sxGySgP…w4Vi`](https://explorer.solana.com/tx/5sxGySgP1G1gEjRMmjfEA89r9kYdmEQzZ6Vv3nwn6MAi2Evr1NShfaRnf1KzMdTRC3k7qayFEGCdcqC5GQSw4Vi?cluster=devnet), YIELD [`57HeQUU1…BxNS`](https://explorer.solana.com/tx/57HeQUU1PDU2DESyF1HspycKMkt7BHnpj7iUw1LC13LmnsnMSmnQ9qjjE8DEwL4QusM8AbNannKWHSqSGrHbBxNS?cluster=devnet), MEV [`4siSRMM7…Svma`](https://explorer.solana.com/tx/4siSRMM7eh5JuweQPZC98CCRVhsss6mXBZSGDycrMz9vuGHn5sPTEJ2WuMWsUtvZZNyGi9vhWpYpZM8iA5MiSvma?cluster=devnet) |
| `post_quote` × 7 | second | APPS [`2YvkLWg7…G8Bw`](https://explorer.solana.com/tx/2YvkLWg7yStadMdMtCegurumBExva3dmHu2gTi8aAuPtaQGMkbHRhUFo8nkmV57zCSoah7khD3v78R8g3JWoG8Bw?cluster=devnet), LAUNCH [`VHBitSHf…8pnG`](https://explorer.solana.com/tx/VHBitSHfC69TeDwj2cD6vURFMsZr3bYKLrAnbufUGh7fuGJyriiwu4aXtmWUaV5UL6G6r9SgqHx9MYcqt9e8pnG?cluster=devnet), DEX [`9Wt2seys…HZ5p`](https://explorer.solana.com/tx/9Wt2seysARNhe9SiAY3VtJQ4WCuwQ7JX1Z6KUrQdcAsp21hNoctrGHznfw8e2AkJv79wRTXLEfvUgYbHfLiHZ5p?cluster=devnet), MINING [`5hoV9nWA…668n`](https://explorer.solana.com/tx/5hoV9nWAG6gd3dAMXDNf5KeowSR3BBpXDFfQAa1gDe2ecMaHZrjuQDnjuaoGWBE2LMMGkzFNtXoRVhtvZo96668n?cluster=devnet), CARDS [`3Z22TLce…diYB`](https://explorer.solana.com/tx/3Z22TLce4YSrcm9QL64eivNJCKpdFMMqRWNtiwVLr2yz5CETp428chL9aYBU1quHSkHtCqi2cgKFSnNFvqy2diYB?cluster=devnet), YIELD [`5stta4Sv…5bax`](https://explorer.solana.com/tx/5stta4Svv9V4B7nasWNYHQiFf4roYfUcDjwdFNaXcxpPHngL2hjtoB6TyimAFPtuVi8a7w2fsEBXBdJwQwot5bax?cluster=devnet), MEV [`ZaiWfgNh…ZAc9`](https://explorer.solana.com/tx/ZaiWfgNh8pwzMESgeuCg41SnrvWuoDNKtzrEeYCpDESqrfYgpaKvnT8WvVgdhUx16Y21WgWVhgiaLJzAF8xZAc9?cluster=devnet) |

### One trader, start to finish

Trader [`8iWGk4PKGa7wJ2cFGuH6QeT21DApfRYW961WXAdEd8aN`](https://explorer.solana.com/address/8iWGk4PKGa7wJ2cFGuH6QeT21DApfRYW961WXAdEd8aN?cluster=devnet) in the `APPS` market, through the trading page and a wallet. The values are decoded from the `CollateralChanged` and `TradeFilled` events of each transaction; prices are in index units (315075 is 31.5075%).

| # | Instruction | What happened | Transaction |
|---:|---|---|---|
| 1 | `deposit_collateral` | 5,000 test USDC into the market vault | [`6Q66WCn8…cwvm`](https://explorer.solana.com/tx/6Q66WCn8MZcMJAwoBqxHkxpGERpe33a3uBXSfRYX6sJ6nXdfaCNiT1WnfzPF33g1vTEwfvrqHEn7B1p4fWkcwvm?cluster=devnet) |
| 2 | `place_order` | Buy, opens a long of 0.15 contracts at 315075; notional $4,726.13, fee $4.73 | [`4ndtJxzz…Q6WW`](https://explorer.solana.com/tx/4ndtJxzzyyuV2uQ9eJADGC4hu2oHQSiTU6NprxwehLHe45K3XucBV64AiYN2GUxJy3XPpVS8iBZ8YN4Fr9TvQ6WW?cluster=devnet) |
| 3 | `place_order` | Sell, closes the long at 311940; fee $4.68, realized loss $47.03 | [`3JUbdqTf…kU6B`](https://explorer.solana.com/tx/3JUbdqTfMDNjFR4U4xafS6YYX3kGYVshLU5CMzBBBJAXNTE9Dn2Cq8C4HF8k2vxXozUWVbjv6fBusYEtG5zLkU6B?cluster=devnet) |
| 4 | `place_order` | Sell, opens a short of 0.15 contracts at 311940; fee $4.68 | [`y5wwTAfi…4QDh`](https://explorer.solana.com/tx/y5wwTAfi6UtvS9QHRWgtAWM42MaJkkfNsi1ipR8WKceQxNPAUR5RZNY34pGkBEYSxvU5D8EsdXC9vhWPmqQ4QDh?cluster=devnet) |
| 5 | `place_order` | Buy, closes the short at 315075; fee $4.73, realized loss $47.03 | [`4ig5Cs9c…zsiu`](https://explorer.solana.com/tx/4ig5Cs9ctUJ71v76oEhnBqEEpxrpsnZjvRaTZccFszZZQsi6kqLLyHS7xUFuWPCZH7VZQF9ZcPJSsonyVRehzsiu?cluster=devnet) |
| 6 | `withdraw_collateral` | 4,887.13 test USDC back to the wallet | [`21SerZqq…euvj`](https://explorer.solana.com/tx/21SerZqqgrmA4WCr5emcmNNHJ8ai3Vyojgy7XNjYXvfRi1qW3EAdRPyaswDPmW9nJRP2qDEFpHnzjhzk9m6jeuvj?cluster=devnet) |

The numbers close: 5,000 less two losses of $47.025 (the maker spread, both ways) less $18.81 of taker fees is $4,887.14, and the insurance fund of the `APPS` market holds exactly the $18.81045 of fees. Each fill emitted two `TradeFilled` events, one for the trader and one for the maker, with the same size and price on opposite sides.

### The first daily run

On 2026-12-07 the scheduled workflow was started by hand ([run 47782669079](https://github.com/avelex/revenue-markets/actions/runs/47782669079)) and took three data days from the records to the page in 3 minutes 41 seconds: 66 transactions, none failed. For each day the print account was read back from devnet and its index values and Merkle root equal `data/<day>/index.json`.

| Data day | Print account | `publish_print` | `settle_funding` in the seven markets |
|---|---|---|---|
| 2026-12-01 | [`3uWcPcC311DYaKZrBHPYXTDdXZhG5K3EB1CFuPAw1d48`](https://explorer.solana.com/address/3uWcPcC311DYaKZrBHPYXTDdXZhG5K3EB1CFuPAw1d48?cluster=devnet) | [`4unb6moh…QwDv`](https://explorer.solana.com/tx/4unb6moh51ZyPBtQMtcyeMsnH3rG7PivBwBiStmhtv6SrZ2wvj8Rp8vbE5qHuYpruXdePT7ZcW5qCRAsfNDLQwDv?cluster=devnet) | APPS [`2uZRrFdp…oZxN`](https://explorer.solana.com/tx/2uZRrFdpU5Qd8y9SkXESywWCfwNC47WiWjDJ4RHdQHqX2yEVwdQivxjW82QdifTAoJ8hUkkbK1Mds8jUS3PaoZxN?cluster=devnet), LAUNCH [`4PiF3GnA…VoLm`](https://explorer.solana.com/tx/4PiF3GnAYmWdkoh3KJ7GQ2sXnmHKAUTmHBKBzWP9UeeyEUe1dCv72unMJfeRYTZaurdkAxFFpJwqf4sd53zSVoLm?cluster=devnet), DEX [`2gjt5W3R…2YTw`](https://explorer.solana.com/tx/2gjt5W3RaqsKT6XmGUhA1kYAUyNskZRE8wMcY9GrhkEW7Ptb7z8vXihBTB28mtaveW8EwZn5Y4wxLEisjfie2YTw?cluster=devnet), MINING [`4dGtqQY5…rRkU`](https://explorer.solana.com/tx/4dGtqQY5qS5u2aennopnpxpSqXqcA2w1CAwoJy8rzTf4qV3Aj7GsoNxFeYa9ETf6NSrx37cx7ntKNMD7182VrRkU?cluster=devnet), CARDS [`45QdidXL…Vr1q`](https://explorer.solana.com/tx/45QdidXLbJdqgYNmSz7RW3SFCqaWpAs5CwPeQohGNUuoZQ6mgmgNXDtaxAVTPQr13ZGS8RQWxanwiyZRSgXSVr1q?cluster=devnet), YIELD [`4cArDA56…hnLt`](https://explorer.solana.com/tx/4cArDA56X7xeCje6yHGstTV8tKwJJwvjLjxsawRUg7LRJwz8dMJsEu5zVY5vj2RfJzdJhMLcfHiRMY9g3cWrhnLt?cluster=devnet), MEV [`3FJrxhbK…tZP4`](https://explorer.solana.com/tx/3FJrxhbKeoZPULromuhoXjNztFL6j7u7avVZcudFWx5UtwWwqPMcgL63GmquBd9VKdu7MuoNiW82zknShqrptZP4?cluster=devnet) |
| 2026-12-02 | [`FUkx6h9Xd6Ns6g589EaKMenAE6WYxznQWrc8gDZgvAGm`](https://explorer.solana.com/address/FUkx6h9Xd6Ns6g589EaKMenAE6WYxznQWrc8gDZgvAGm?cluster=devnet) | [`iqyeKzFx…vL94`](https://explorer.solana.com/tx/iqyeKzFxZmnpGiyt2zwrPT4NBn5WCXbMtb518QAPkDHCHaoEyxW9c2M2iU8mAU1kjRJqWqbRd9vWFGiWT6KvL94?cluster=devnet) | APPS [`5HZNiDoM…hZ7p`](https://explorer.solana.com/tx/5HZNiDoMsJ9smdbtkC8FBVg4z2QLp343PuNxMgPqfAZPrnrH5gKZaC461QaNG68WXK2PDiDMfFePD9o8cBz3hZ7p?cluster=devnet), LAUNCH [`X7JMENVW…BwBn`](https://explorer.solana.com/tx/X7JMENVWtWAyk7QvtgBwCuY4a31bqh4zgrQ74pNdWbeC19TQnnPKAknmmxR3mrG8xm4Cg22Xa28eeyWZCykBwBn?cluster=devnet), DEX [`uZbotW23…gsH3`](https://explorer.solana.com/tx/uZbotW23Y3yNimDuJ1DDHb4Q9yxNNVzDBA1vUWXvugrw8zfFb8tDKn4WsT1nPwvtTivPQGENuFaj7LUDw6jgsH3?cluster=devnet), MINING [`2oVGUkHH…KmNC`](https://explorer.solana.com/tx/2oVGUkHHz94sRRupAQxPyiL4bQLZZL1AEBFcvKhP8P1R7LURUQFjBHGRTVhjWADPKZfPrVvGrz6bNX8iWViKKmNC?cluster=devnet), CARDS [`3Rw92XuN…ytjr`](https://explorer.solana.com/tx/3Rw92XuNYEdzrtWnjs5pgznMce11vqfvfr5GySzkeSFkdQ6SA7kV7vy1ZJgANgVJJA7rk9SJczbKvWmv8r2qytjr?cluster=devnet), YIELD [`32dRwGZg…JuG5`](https://explorer.solana.com/tx/32dRwGZgyxBNNFUYwXDN9wdN5Xde8UREyabeyFBEvuWwvhrpPpohFXJ332T8ccxPksnak1WMMf39pYAoc2EDJuG5?cluster=devnet), MEV [`mirvg8VH…kx9W`](https://explorer.solana.com/tx/mirvg8VHzzD27c991rkRpRkQEeYS25EPPcDEQRm4PXq1ejRGNL25WZK43s9YKx75XZcKMPwa42mtUvj54vmkx9W?cluster=devnet) |
| 2026-12-03 | [`DxNjmGG3tvcboYvRe9GjCdrAeSyEzrbonb5LTTCRn2cb`](https://explorer.solana.com/address/DxNjmGG3tvcboYvRe9GjCdrAeSyEzrbonb5LTTCRn2cb?cluster=devnet) | [`65rCNEMB…AGSk`](https://explorer.solana.com/tx/65rCNEMBypmQFqy8b8miEKpfi79Pig9vhjfqTzHwk35PHyrbVqAhB3tbTZ7mz1pSA7VSVa68xBeqoTRza3YNAGSk?cluster=devnet) | APPS [`Qz5Bg89z…nv3b`](https://explorer.solana.com/tx/Qz5Bg89zj3JhHuWFaehbT5NNUAo697ReTA4GhjbnhAxzZ9XjiCNdjpW8YsPNeVk2eUX64kgadCKm5Ff2mbcnv3b?cluster=devnet), LAUNCH [`betste54…oZb4`](https://explorer.solana.com/tx/betste54Pd8RuFfAbQBh2qqoQbYPyMUjDSQkEm3NmTjeudAwktGDTQn8CryvydwvFEZq2cknTM97ZtwS7YuoZb4?cluster=devnet), DEX [`oaUTkFDf…AmEi`](https://explorer.solana.com/tx/oaUTkFDfGRkGxtK4hF7iBeVKM2TMeiFG7cKomxS9RGEECfGcRBqdhth5HyQGm52ZYoaWLBA1JETe22tKLgcAmEi?cluster=devnet), MINING [`xEHYeub9…PFET`](https://explorer.solana.com/tx/xEHYeub9MktDUMVo2CQWdHrmrKZkdj55mYyJAYiALce8A9aLLpgLrMcihqMYVjeb6J4i9WrBYHg13XLJXZAPFET?cluster=devnet), CARDS [`2eg2bKJv…1egK`](https://explorer.solana.com/tx/2eg2bKJvw6nzQCSh1TuqB57Ly61Z8MGW6zqFwKvpTQwSW8kb5EC9bkScDtCSkYkDGZkLujczWaZNvGzszLGv1egK?cluster=devnet), YIELD [`4DrpS39P…UZM4`](https://explorer.solana.com/tx/4DrpS39PJtN292igY6C9kP2vsp4SsoByvAiRJ9SEQS4xQk7hTJU6jRqJbonkffQtHeGxgJwRs6dNkXnK9FUPUZM4?cluster=devnet), MEV [`3Gn6PN1g…rxDS`](https://explorer.solana.com/tx/3Gn6PN1gRgABnCjk8FdW4MZvaWepDSFGvTVtbwt61C8hjG58SpmDay4WT4jFzThaNcXfbEidDZ59X7GjWxJYrxDS?cluster=devnet) |

After each print both makers posted their quotes again in every market: 14 `post_quote` transactions per day. These are the first `settle_funding` transactions on devnet. No position was open across these prints, so each settlement closed a funding period without moving money.

The same order is in the repository's history: for each day a commit `data: revenue records and index of <day>` before the print, and a commit `data: latest data day is <day>` after it, both made by the workflow.

### What has no devnet transaction yet

`liquidate`, `cancel_quote`, `set_paused`, `update_market_params`, `fund_insurance` and `publish_print_override` have not been executed on devnet, and no funding payment has moved money there, because no position was open across a print. The local-validator scenario in [Run it](#run-it) covers deposit, quote, open, reduce, close and withdraw, then a long held across a second print that is published, settled and quoted by the operator's commands, with the funding the long receives equal to what the makers pay. Liquidation in the programs has no automated test in this repository; the same rules are implemented a second time, in TypeScript, for the Simulation mode and are tested there (`frontend/src/trade/engine.test.ts`).

## Verify it yourself

All commands run from the repository root and need only Python 3 and `curl`. None of them spends Dune credits.

**Rebuild the Merkle root from the published revenue records.** It must print `ec3ade5c810094f887ed648bf2bed1616ed9b82dcc8f4981e89fb0d898a76305`.

```sh
python3 -c "
import sys; sys.path.insert(0, 'indexer')
from index import own_rows, days_back, WINDOW
from merkle import root
rows = own_rows()
print(root([(r['day'], r['protocol'], b) for d in days_back('2026-11-30', WINDOW) for r, b in rows[d]]).hex())"
```

**Read the print from devnet.** It must print the data day, the 11 index values of the table above, and the same root.

```sh
curl -s https://api.devnet.solana.com -H 'Content-Type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"getAccountInfo","params":["ALdxqfnBzPEJbVHcX3aR6PAkwmYv2DdYE68MRzh5RycT",{"encoding":"base64"}]}' |
python3 -c "
import sys, json, base64, struct, datetime
b = base64.b64decode(json.load(sys.stdin)['result']['value']['data'][0])
print(datetime.date(1970, 1, 1) + datetime.timedelta(struct.unpack_from('<I', b, 8)[0]), struct.unpack_from('<11I', b, 20), b[148:180].hex())"
```

**Check one revenue record against its transaction list.** The example is DEX Screener (`4990`) on 2026-11-30: 343 transactions, a complete list. The command checks the list hash, that the list re-adds to the stated native amounts, and that amounts times prices give the stated revenue.

```sh
python3 -c "
import sys, json; sys.path.insert(0, 'indexer')
from decimal import Decimal
from rows import check_row, usd
day, pid = '2026-11-30', '4990'
row = next(r for r in map(json.loads, open(f'data/{day}/rows.jsonl')) if r['protocol'] == pid)
check_row(row, open(f'data/{day}/tx/{pid}.jsonl').read().split('\n'))
assert sum(usd(a['raw'], a['decimals'], a['price_usd']) for a in row['assets']) == Decimal(row['revenue_usd'])
print('ok', row['revenue_usd'], 'USD from', row['tx_count'], 'transactions')"
```

A record with at most 1,000 transactions has a complete list. A larger one lists the 100 transactions with the smallest signatures, so its list proves the sample and not the total. On 2026-11-30, 25 of the 59 lists are complete.

**Recompute the index from the records.** `python3 indexer/index.py 2026-11-30` rewrites `data/2026-11-30/index.json`; `git diff` shows whether anything changed. It fetches the DefiLlama series for the provisional history, so the `history` and `statistic` fields can differ when that series changes; `index`, `root` and `window_revenue` come only from the records.

**Recompute a record from chain data.** Each rule is a public Dune query: `https://dune.com/queries/<query_id>` with the `query_id` from `registry/protocols.json`. Running it for a day needs a Dune account and spends credits. `python3 indexer/rows.py --check-texts` confirms that every published query text still has the hash the registry states.

**Self-checks of the pipeline code**, all offline:

```sh
python3 registry/check.py && python3 registry/check.py --test
python3 indexer/rows.py --test && python3 indexer/index.py --test && python3 indexer/merkle.py
```

## Run it

### The page

Needs Node and `pnpm`.

```sh
pnpm --dir frontend install
pnpm --dir frontend dev          # http://127.0.0.1:5173/
```

The landing page is at `/`, the trading page at `/trade`. The application reads `data/` and `registry/` from the repository root through the symlinks `frontend/public/data` and `frontend/public/registry`.

![The trading page at /trade in Devnet mode, before a wallet is connected: the APPS market with its daily index of 27.08 pp read from the devnet print, the 90-day index chart with the ±10% price band, the depth of the two maker quotes on each side, the insurance fund of $28.6, and the order ticket asking to connect a wallet.](assets/readme-trade.webp)

`/trade` has two modes, chosen by the `mode` query parameter and otherwise by `TRADE_MODE` in `frontend/src/config.ts`:

| Mode | URL | What it does |
|---|---|---|
| Devnet (default) | `/trade` or `/trade?mode=devnet` | Reads the programs on Solana devnet; orders and transfers are devnet transactions the wallet signs |
| Simulation | `/trade?mode=simulation` | A local simulation with a simulated USDC balance; no network request beyond the data files |

**Trading on devnet** needs a wallet switched to devnet, some devnet SOL for fees (from [faucet.solana.com](https://faucet.solana.com/)), and test USDC of the mint above. The deposit dialog hands test USDC out: `Get test USDC` sends one `test-faucet` claim that tops the wallet up to 10,000, and is offered again whenever the wallet holds less. Without a wallet, markets, quotes and depth are still readable, and Simulation mode shows the full trading flow.

Other commands:

```sh
pnpm --dir frontend test         # unit tests, no network request
pnpm --dir frontend typecheck
pnpm --dir frontend build        # typecheck, then frontend/dist
pnpm --dir frontend preview
```

### The pipeline

Python 3, standard library only, from the repository root.

```sh
python3 registry/check.py                 # validate the registry
python3 indexer/rows.py 2026-11-30        # revenue records of one day (runs Dune queries)
python3 indexer/index.py 2026-11-30       # index, Merkle root and statistic for a data day
```

`rows.py <day>` needs `DUNE_API_KEY` in the environment or in `.env` and spends Dune credits: one day of 59 protocols measured 60 to 71 credits and takes about 16 minutes. It writes only the records that do not exist yet, so an interrupted run can be started again. The page shows the data day that `data/latest.json` names and holds no day of its own; `python3 indexer/index.py --latest <day>` moves that pointer once the day's index file equals its records, and never to an earlier day.

### The programs

Rust, Anchor 1.2.2, Solana CLI 4.1.2.

```sh
cargo check --manifest-path onchain/Cargo.toml   # type-check the three programs
cd onchain && anchor build                       # target/deploy/*.so and target/idl/*.json
pnpm --dir frontend gen:chain                    # program clients from the IDL into frontend/src/trade/chain/generated
```

End to end on a local validator: create the oracle and the markets, mint the test USDC reserve and hand the mint to the faucet, then claim, deposit, quote, open, reduce, close and withdraw through the same client the page uses. A long is then held across a second print that the operator's commands below publish, settle and quote again.

```sh
cd onchain && anchor localnet --skip-build       # terminal 1: validator with the three programs on 127.0.0.1:8899
REM_LOCALNET=1 pnpm --dir frontend exec vitest run src/trade/chain/localnet.test.ts   # terminal 2
```

The scenario needs a fresh validator, because the oracle and the markets exist once per cluster. `VITE_RPC_URL`, `VITE_TEST_USDC_MINT` and `VITE_VIEW_PAYER` point a development server at a local validator.

### Each data day

After `rows.py` and `index.py` have written a later data day, these commands bring it on-chain, in this order:

```sh
python3 indexer/index.py --check 2026-12-01                        # index, window revenue and root equal the records; offline
REM_DAY=2026-12-01 REM_DRY_RUN=1 pnpm --dir frontend ops:publish   # what would be sent; sends nothing
REM_DAY=2026-12-01 pnpm --dir frontend ops:publish                 # publish_print, signed by the publisher key
pnpm --dir frontend ops:keep                                       # settle_funding and settle_trader in every market, then both makers' quotes
python3 indexer/index.py --latest 2026-12-01                       # the page shows the new day from its next load
```

`ops:publish` sends nothing when the day is already the latest print. It refuses an earlier day, and a day in which a guarded sector moves more than 30%, naming the sector with both values; publishing past the move limit is an admin override that neither command can do. `ops:keep` settles funding and posts the makers' quotes around the indexes of the latest print. A market that fails does not stop the others; the command names it and exits non-zero. Run `ops:keep` after every print: a market that nobody touches between two prints loses a funding period.

The commands read `publisher.json`, `maker-a.json` and `maker-b.json` from `onchain/.keys/` (or `REM_KEYS`), never create a key and never read the admin key. `REM_RPC` replaces the devnet endpoint and `REM_DRY_RUN=1` works for both commands. A maker whose collateral no longer covers its quote needs test USDC transferred from the deployer's reserve and deposited, by hand: since the faucet holds the mint, nobody can mint test USDC outside a claim.

### The daily run

One command does all of the above for every data day that is due, oldest first: the days after the one `data/latest.json` names, up to two days before the current UTC day.

```sh
python3 indexer/daily.py --dry-run             # the due days and their steps; no query, no transaction, no file
python3 indexer/daily.py                       # run them; needs DUNE_API_KEY and the operator keys
python3 indexer/daily.py --from 2026-12-03     # start at that day and give up the days before it
```

Per day, in this order: revenue records, index file, check, commit and push of `data/<day>`, `publish_print`, pointer, commit and push of `data/latest.json`, keeper. So the records are public before the print commits to them, and the page moves to a day only after its print is on-chain. The run stops at the first step that fails and says which day and step; every step is safe to repeat, so the next run continues from there. It handles at most three days (`--max-days`) and does not start a day that needs queries when more than 3,600 Dune credits are used in the billing period (`--credit-cap`). `--no-push` commits without pushing.

`.github/workflows/daily.yml` starts it every day at 02:00 UTC and by hand, with a dry-run switch and a first day. It takes the Dune key and the publisher and maker keys from the secrets of the repository's `Publisher` environment and writes the key files outside the checkout. The site is published by Vercel on every push to `main`, so the run's push of the pointer is what shows a new day.

In the daily run a query service that cannot be reached writes no revenue record (`rows.py --strict`): the day stays incomplete and the next run creates what is absent. A record is marked missing only when the service ran the query and reported it failed, or when the query text does not match the rule's hash.

A day that cannot be finished blocks the days after it, because prints are published in increasing order and a skipped day is never published later. The ways out are a person's decision: the admin override for a refusal of the daily move guard, `--from <later day>` to give the day up, or `python3 indexer/rows.py <day>` without `--strict` to accept unreachable queries as missing.

## Trust assumptions and limits

- **Devnet only.** Test USDC has no value. The programs are upgradeable and the upgrade authority is a single key.
- **Automation holds hot keys.** The scheduled run signs with the publisher key and the two maker keys, kept as GitHub environment secrets. They are devnet keys. The admin key is not available to automation, so nothing scheduled can override the move guard, change a market or upgrade a program.
- **One publisher.** A print is whatever the publisher key signs, within the on-chain checks: one print per data day, increasing days, values summing to 1,000,000, and no guarded sector moving more than 30% in a day. The admin key can override the move limit. The program does not verify the Merkle root; the root makes a wrong print detectable by anyone who rebuilds it from the records, not impossible.
- **One admin.** The admin creates markets, changes their risk parameters, pauses them and funds the insurance funds. The listing rule (weekly move times leverage below 95%) is applied by the admin and is not checked by the program.
- **Dune is the data source.** A revenue record is the result of a public query over Dune's chain tables. The rule's text is pinned by hash, the tables are not: a third party can rerun the query, and can check the transactions of a list against the chain independently of Dune.
- **Large records are sampled.** Above 1,000 transactions a record lists 100 of them.
- **Coverage is major Solana protocols, not all.** A protocol is registered only if its revenue can be computed from public chain data, and it counts only from its effective-from day.
- **History is provisional.** The project's own records start on 2026-11-17. The weekly-move statistic uses the DefiLlama series for earlier days and is marked provisional until 365 days of own records exist.
- **The faucet does not limit a person.** A claim tops a wallet up to 10,000 test USDC, and a wallet that deposits can claim again; a new wallet is free. What bounds a market is its open interest cap and the admin's pause. The deployer minted a reserve of 100,000,000 test USDC before handing the mint to the faucet; the handover cannot be undone.
- **Devnet state is a seed.** Two makers run by the project quote every market, and the maximum print age is 30 days. Funding has been settled only with no open interest, and liquidation has not run on devnet.
- **Not audited**, and liquidation in the programs has no automated test yet.

### Known errors in published records

Records and prints are not rewritten. A record known to be wrong stays as published and is listed here.

**Axiom (6049), 2026-12-03 to 2026-12-06.** On 2026-12-03 Axiom moved 7,982 SOL from its two cashback wallets to a third, `AxiomRM2kX8uUAw3R5ZqKvvgnkN8uwvTTZw5BvYNs5uY`, in two transfers: 7,211.76 SOL from `AxiomRXZ…` and 770.24 SOL from `AxiomRYA…` ([Dune query 9258316](https://dune.com/queries/9258316)). The first rule (query 9232001) knew only the two wallets. It counted the move as cashback paid to users, and from that day it did not deduct the cashback that the third wallet pays.

| Data day | Our record, USD | DefiLlama, USD |
|---|---:|---:|
| 2026-12-03 | -334,783 | 169,955 |
| 2026-12-04 | 231,406 | 120,652 |
| 2026-12-05 | 229,552 | 144,830 |
| 2026-12-06 | 224,472 | not published on 2026-12-07 |

The print of 2026-12-03 is on-chain with an `APPS` index of 27.08 (270829). With DefiLlama's figure for Axiom's 2026-12-03, the index would be 28.22 (282189). While 2026-12-03 is in the window (data days up to 2026-12-16), `APPS` reads about 1.1 percentage points low. The overstated days that follow offset part of this. The second rule ([query 9258349](https://dune.com/queries/9258349)) adds the third wallet and is in force from 2026-12-07, the first day without a record.

## Glossary

| Term | Meaning |
|---|---|
| Daily index | The 11 sector shares for one data day, in units of 0.0001 percentage point, summing to 1,000,000 |
| Data day | The UTC day whose 14-day window an index covers |
| Revenue record | One protocol's revenue for one UTC day with its inputs; one line of `rows.jsonl` and one leaf of the Merkle tree. The code and the specs call it a row |
| Rule | The SQL that defines a protocol's revenue, identified by the hash of the text Dune returns for its query |
| Window | The 14 days ending on the data day |
| Print | The on-chain account that holds the daily index and the Merkle root of one data day |
| Guarded sector | A sector whose daily move the oracle limits to 30%; a market can only be created on guarded sectors |
| Mark price | Midpoint of the best live bid and ask in a market |
| Maker quote | A trader's standing bid and ask in a market, backed by collateral |

## Repository map

```
registry/     protocols.json (the universe), prices.json (staking token price list), check.py
rules/        one .sql per protocol, common.sql shared by all rules
indexer/      rows.py, index.py, merkle.py, dune.py, publish.py, ranges.py, verify.py
data/<day>/   rows.jsonl, tx/<id>.jsonl, index.json
onchain/      Anchor workspace: programs/oracle-print, programs/perp-market, programs/test-faucet
frontend/     the web application; src/trade/chain is the on-chain client
openspec/     specs (the behavior contract) and changes
research/     measurements behind the rules and their cost
```

The project uses OpenSpec: a spec is the behavior contract of a capability, and work arrives as a change under `openspec/changes/`.

| Spec | Covers |
|---|---|
| [`protocol-registry`](openspec/specs/protocol-registry/spec.md) | The universe, the sectors, the rules |
| [`revenue-indexer`](openspec/specs/revenue-indexer/spec.md) | Revenue records and transaction lists |
| [`sector-index`](openspec/specs/sector-index/spec.md) | Index formula, precision, tolerance, statistic |
| [`oracle-print`](openspec/specs/oracle-print/spec.md) | The on-chain print and the Merkle tree |
| [`perp-market`](openspec/specs/perp-market/spec.md) | Margin, quotes, orders, funding, liquidation |
| [`program-interface`](openspec/specs/program-interface/spec.md) | The contract between the trading client and the programs |
| [`test-faucet`](openspec/specs/test-faucet/spec.md) | The devnet program that hands out test USDC |
| [`trading-page`](openspec/specs/trading-page/spec.md) | `/trade` in both modes |
| [`landing-page`](openspec/specs/landing-page/spec.md) | `/` |
| [`web-app`](openspec/specs/web-app/spec.md) | Which address serves which page, navigation, the not-found page |

## License

Apache License 2.0, see [LICENSE](LICENSE).
