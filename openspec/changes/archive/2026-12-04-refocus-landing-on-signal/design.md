# Design

## Context

`index.html` is one static file with nine `<section>` blocks and inline script. It reads `data/<day>/index.json`, `rows.jsonl`, the `tx` lists and `registry/protocols.json` from the repository. The print's `history` holds 365 days of sector shares in millionths; it holds no dollar values. The repository holds no BTC or SOL price series (`registry/prices.json` holds staking-token rates only).

`indexer/index.py` already has `external(entries)`, which returns daily revenue per registered protocol from DefiLlama's public endpoint. Own revenue records exist for 2026-11-17 to 2026-11-30.

See `proposal.md` for motivation and the specs delta for requirements.

## Goals / Non-Goals

**Goals:**

- Two example charts in dollars with no new runtime dependency and no live request from the page.
- Fewer blocks and less script: delete more than is added.

**Non-Goals:**

- No change to `index.json`, to the daily index computation or to the print history format.
- No backfill of own revenue records for the example windows.
- No chart library, no build step, no new visual identity.

## Decisions

### One frozen file: `data/examples.json`

A new script `indexer/examples.py` writes the file once; it is committed and never rewritten by the daily run.

```
{
  "launch":  {"from": "2026-03-01", "to": "2026-08-31",
              "revenue": {"LAUNCH": {"<day>": usd, ...}},
              "price":   {"BTC": {"<day>": usd, ...}, "SOL": {...}}},
  "trend":   {"from": "2026-09-01", "to": "2026-11-30",
              "revenue": {"PREDICT": {...}, "PERPS": {...}},
              "events":  [{"name": "...", "day": "<day>", "url": "..."}]}
}
```

- Why a separate file and not new fields in `index.json`: the examples are a fixed case study; the print is a daily artifact with a Merkle root. Mixing them would change the print format and the `oracle-print` capability for a marketing need.
- Why frozen and not fetched by the page: "No private endpoints" stays trivially true, the page works offline from the repository, and the example cannot drift under the text.
- Alternative rejected: derive dollars from `history` shares. Shares times an unknown daily total gives nothing.

### Revenue values are the 14-day window sum

Each plotted day is the sum of the sector's revenue over the 14 days ending on that day, the same window the index uses. Daily revenue is noisy and would not match what the index measures. The script reuses `external()` and the window helper already in `indexer/index.py`.

### Windows

- Launch example: 2026-03-01 to 2026-08-31. It contains the March high (33.8% share) and the June and July low (25.6%).
- Predict and perps example: 2026-09-01 to 2026-11-30.

Both are constants in `indexer/examples.py`. The owner can move them before the file is frozen; the page reads the dates from the file.

### Prices from DefiLlama's coins endpoint

Daily BTC and SOL prices come from `coins.llama.fi` (chart by `coingecko:bitcoin` and `coingecko:solana`). It needs no key and is the vendor the indexer already calls. The exact query parameters are confirmed when the script is written. Alternative: CoinGecko's public API, which is rate limited and limits free history to 365 days.

### Two stacked panels, not a dual axis

The launch example draws revenue in the upper panel and price in the lower panel on one time axis. BTC and SOL are both rebased to 100 on the first day so two prices of different size share one scale. A dual y-axis invites the reader to compare line heights that mean nothing.

The predict and perps example draws each sector in its own small panel, because `PERPS` revenue is about ten times `PREDICT` revenue and one scale would flatten `PREDICT`.

The existing `chart()` function draws SVG lines by hand. A small shared line helper is extracted from it and used by the board chart and both examples; no second drawing path.

### Example text is computed, not typed

The percentage changes in each example text are computed in the page from the first and last day of the file. The words "bear-market signal" are rendered only when `LAUNCH` revenue and the SOL price both fell. This keeps the claim true if the windows move, and it settles the unchecked summer price question by data rather than by copy.

### One series, no own and external split

`FIRST_OWN_DAY`, the provisional styles, the legend and the double dot on the print day are deleted. The board chart draws `history` as it is. The verify block's day choice holds only the 14 window days, which all have a `rows.jsonl`.

### Short signatures by one helper

One function returns the first four and last four characters with an ellipsis. Every place that prints a signature or an asset address calls it and sets the full value as `title`.

### Verify shows revenue and transactions only

The revenue record shows revenue and transaction count, then the transaction list. The rule hash and its registry check, the query link, the list status, the count of assets without a price, the Merkle root paragraph and the hero's "verified" link are deleted; the hero's secondary action still leads to the block. Protocols are listed by window revenue, largest first, without grouping by list completeness. Visitor-facing text names no query engine or data vendor; the one-pager carries the sources.

### Removed blocks are deleted, not hidden

The `why`, `how`, `differs`, `roadmap` and `faq` sections and their script and styles are removed from `index.html`. Git history keeps them.

## Risks / Trade-offs

- [Summer price did not fall] → The launch text drops the bear-market wording by rule. If the example then has no point, move the window or replace the example before freezing the file.
- [Example values come from DefiLlama, the board from own records] → The examples are in dollars and the board in share, so no figure appears twice with two values. The verify block offers only the published days; the one-pager states the sources.
- [A judge reads unmarked history as own data] → Accepted by the owner. The one-pager states the source of the history.
- [Hackathon start days fall outside the trend window] → The mark is omitted and the link stays in the text; widen the window in the script if both should show.
- [`PREDICT` is one protocol and `LAUNCH` is 94% `pump.fun`] → Accepted by the owner; the board still names the largest protocol and its share.
- [DefiLlama coins endpoint differs from what is assumed] → Fall back to CoinGecko's public chart endpoint; the file format does not change.

## Migration Plan

One commit for the example data and script, one for the page. Rollback is a revert of the page commit; the data file is inert without it.
