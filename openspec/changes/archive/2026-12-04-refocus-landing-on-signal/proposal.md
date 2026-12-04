# Proposal

## Why

The landing page sells the perp in nine blocks and carries many numbers, provisional marks and full hashes. The idea that should reach a judge or a trader first is simpler: the project reads real market signals out of social noise by counting the revenue of major Solana protocols. The page needs fewer blocks, two concrete examples of the signal, and less visual load.

## What Changes

- **BREAKING** Page structure goes from nine blocks to six: hero, how the index is calculated, markets, index examples, verify, final call to action.
- Purpose names two audiences: hackathon judges and crypto traders.
- Hero leads with the signal-against-noise idea and carries a "Built on Solana" mark.
- New block "How the index is calculated": three short steps from protocol revenue to a sector's share, with one worked line from the latest daily index.
- New block "Index examples" with two cases:
  - `LAUNCH` in summer 2026: sector revenue in dollars falls (share went from 33.8% in March to 25.6% in June) next to a BTC and SOL price chart, read as a bear-market signal.
  - `PREDICT` and `PERPS` in autumn 2026: revenue rises (`PREDICT` from 0 to 0.61% of tracked revenue, `PERPS` from 1.5% to 5.6%), read as the current trend, next to the two Solana hackathons on the same themes ([Perps and Prediction Markets](https://hackathons.solana.com/hackathons/perps-and-prediction-markets), [Stocklana](https://hackathons.solana.com/hackathons/stocklana)).
- Example charts show revenue in dollars, not only the share.
- **BREAKING** Provisional marks and the visual split between own and external values are removed. Charts draw one continuous series. The verify block offers only the days whose revenue records trace down to transactions (2026-11-17 to 2026-11-30 for the current index), so the traceability claim stays scoped to data a judge can check.
- **BREAKING** The perp explanation shrinks to one line plus the trade button. The static example with profit and minimum lot is removed; the trading page owns it.
- **BREAKING** The why-revenue, landscape ("how it differs"), roadmap and FAQ blocks are removed. The one-pager link stays as the long form.
- The markets board drops the leverage tier; it keeps the index and the largest protocol of each sector.
- Coverage wording becomes "major Solana protocols". The page does not say "all".
- **BREAKING** The verify drill-down shows revenue and transactions only. The rule hash and its registry check, the query link, the list status, the count of assets without a price, the Merkle root and the hero's "verified" link are removed. Protocols are listed by window revenue.
- The page names no query engine or data vendor.
- Every signature is shown in short form; the full value stays in the link target and the hover title.

Out of scope: the trading page, the daily index computation, the registry, a backfill of own revenue records before 2026-11-17, and the visual redesign options in `research/landing-options.md`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `landing-page`:
  - Purpose rewritten for two audiences and the signal idea.
  - Modified: "Page structure", "Hero shows the latest print", "Sector board", "Claims match the published state", "Headings carry the pitch", "Reader-facing text uses plain terms", "Drill-down from a sector to a revenue row", "No private endpoints".
  - Added: "Hero carries a Built on Solana mark", "Index calculation block", "One-year chart", "Index examples block", "Launch example", "Predict and perps example", "Example data is a published frozen file", "Traceability claim names its days", "Perp explanation is one line", "Hashes are shown in short form".
  - Removed: "One-year chart separates own and external values", "Provisional statistics are marked", "Provisional mark is explained once", "Perp explanation with a static example", "Example leads with the profit and shows the minimum lot", "Why revenue block", "Landscape", "Roadmap", "FAQ answers the first objections", "Rule hash check".

## Impact

- `index.html`: blocks removed and added, hero, board, chart drawing, signature rendering, verify drill-down.
- New frozen data file for the examples: daily sector revenue in dollars for the two example windows, daily BTC and SOL prices, and the two hackathon dates. The published history holds shares only and the repository holds no price series. The page reads the file from the repository, so "No private endpoints" still holds.
- New small script in `indexer/` that writes that file.
- `One-Pager.md` becomes the only place for limitations, landscape and roadmap.
- Risks accepted by the owner: `LAUNCH` is about 94% `pump.fun` and `PREDICT` is one protocol; values before 2026-11-17 come from an external series and are shown without a mark or a named source.
- Not yet checked: the BTC and SOL price move in summer 2026 and the hackathon dates. The example texts are computed from the data, so a window where price did not fall cannot be shown as a bear signal.
