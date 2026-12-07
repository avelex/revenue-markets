# Proposal

## Why

The on-chain programs do not exist yet: `/trade` runs on a local simulation, so nothing a visitor does settles on Solana. The frozen contract assumes a virtual pool as the first venue, and that venue is weak for this underlying: the pool never re-pegs, so a lone trader with a correct view of the index cannot profit, the pool is a structural counterparty that pays no funding, and no participant sets a price or can cancel one. A venue where every long is matched with a short on-chain fixes all three and matches what a fully on-chain perp is expected to show: placement, matching, cancellation and settlement in the program, with a two-sided price.

## What Changes

- Add an Anchor workspace `onchain/` with two programs, `oracle-print` and `perp-market`, implementing the existing `oracle-print` spec unchanged and the `perp-market` spec as amended below.
- **BREAKING** Replace the abstract immediate-fill venue (virtual pool) with matched maker quotes: any trader can post one two-sided quote per market, a taker order fills fully against the single best quote that covers it, and both positions change in the same transaction. Long open interest always equals short open interest.
- **BREAKING** Add maker instructions `post_quote` and `cancel_quote`; `place_order` keeps its arguments and takes the maker's trader account as an extra account. `quote_order` returns the maker to pass.
- **BREAKING** Mark price becomes the midpoint of the best bid and best ask. The price band applies to quote prices and fill prices instead of to the post-fill pool price. Quotes stop being live when a new print is published.
- Add a per-market funding divisor (1 reproduces today's rule) and count only time with a two-sided book in the funding average. Funding is exactly zero-sum between longs and shorts; the insurance fund neither pays nor receives it.
- **BREAKING** Liquidation transfers the position to the liquidator at the index instead of closing it against the venue, so a liquidation never depends on book liquidity.
- One collateral rule for orders, quotes and withdrawals: collateral minus unrealized loss at the index must cover the initial margin, including the position either side of the trader's quote would create.
- An order is rejected if it would leave the taker or the maker with negative collateral, so a shortfall can only arise in a liquidation.
- Remove `venue_init_data`, the separate insurance token account, and the split long/short open interest and funding accumulators from the program contract.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `perp-market`: venue (maker quotes, matching, mark price, band), margin rule, funding divisor and zero-sum funding, liquidation by takeover, shortfall rule, withdrawal limit with a quote, market parameters.
- `program-interface`: maker instructions and the maker account on `place_order`, the venue boundary now returns a counterparty, `quote_order` returns the maker, depth tiers come from quotes.

## Impact

- New code: `onchain/` (Rust, Anchor 1.2.2, Solana CLI 4.1.2). New dependencies there only: `anchor-lang`, `anchor-spl`.
- `frontend/src/trade/`: the future on-chain `TradeClient` must pass the maker account returned by `quote_order`; `getPoolCurve` stays absent for this venue; long and short open interest are the same number. The local mock keeps working and is not changed by this change.
- A demo needs at least two funded maker wallets that post quotes after each print. No maker bot is part of this change.
- `openspec/specs/oracle-print` is implemented as written; no requirement changes.
