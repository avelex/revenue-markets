# Design

## Context

See `proposal.md` for motivation. The handoff contract in `openspec/changes/archive/2026-12-05-program-interface-contract/design.md` stays the base: two programs, fixed-point units, PDAs, canonical events and errors, views through `simulateTransaction`. This document records only what differs from it and the choices made while implementing.

Constraints: one developer, a devnet demo with team-run maker wallets, no production users. The index prints once a day and the next two prints can be computed from public data, so a quote is stale the moment a print lands.

## Goals / Non-Goals

**Goals:**
- Both programs build from one workspace and expose the instructions, accounts, events and errors below.
- Every long is matched with a short; the vault never owes more than traders deposited plus the insurance fund, except after a liquidation shortfall larger than the fund.
- A taker order touches exactly one counterparty account, so a transaction has a fixed account list and bounded compute.
- `quote_order` and `place_order` run the same code and return the same error for the same input.

**Non-Goals:**
- Sweeping several quotes, partial fills, price-time priority across sizes, per-order accounts.
- A maker bot, a liquidation bot, the on-chain `TradeClient` adapter, devnet deployment.
- Automated tests. This change is verified by building the programs and reading the IDL; behavioural tests are a separate decision of the owner.
- Upgrade and migration tooling for program accounts.

## Decisions

### 1. Venue: matched maker quotes
- **Choice:** makers post one two-sided quote each; a taker fills against one quote; both legs settle in the same instruction.
- **Alternatives:** virtual pool as frozen (no counterparty risk in code, but no re-peg, no funding payer on the pool side, no two-sided price, no cancel); full order book (multi-level sweeps need a variable list of writable maker accounts and partial-fill accounting); request-for-quote with a window (two transactions per trade and a stranded request when makers stay silent); periodic batch auction (no immediate fill, which the trading page is built around).
- **Rationale:** it is the smallest design in which a participant sets the price and long open interest equals short open interest, while `place_order` keeps its arguments.

### 2. One quote covers the whole order
- **Choice:** the venue picks the best-priced live quote whose remaining size covers the order; a better-priced but smaller quote is skipped.
- **Alternative:** fill the best quote first and continue down the book.
- **Rationale:** one writable maker account per fill and no partial fills. The price shown for a size is the price paid for that size.

### 3. Eight quote slots inside `VenueState`
- **Choice:** a fixed array of eight slots; a slot is free when it is empty or its quote is not live. Posting takes the owner's slot, else a free one, else fails with `BookFull`.
- **Alternative:** whitelisted maker keys (reads as permissioned); one account per quote (more accounts per transaction and a rent lifecycle).
- **Rationale:** scanning eight records is cheap and needs no extra accounts. Known limit: eight funded wallets can hold all slots until the next print.

### 4. Quotes end with the print
- **Choice:** a quote stores the data day it was posted under and is live only while that is the latest day.
- **Alternative:** an expiry timestamp chosen by the maker.
- **Rationale:** the print is the only scheduled information event; ending quotes there removes stale-quote sniping at publication with one comparison and no crank.

### 5. Mark is the quote midpoint; the funding average counts two-sided time only
- **Choice:** after every change of the book the mark becomes the midpoint of best bid and best ask when both are live. `Market` accumulates `mark * seconds` only while the book is two-sided, and closes the window at the print's `published_at`, because quotes ended there.
- **Alternative:** last fill price (stale when trades are sparse; a single wash trade sets it).
- **Rationale:** makers move quotes as public revenue data arrives, so the midpoint carries the expectation without trades. The minimum quote size and the margin reserve make a midpoint cost capital to hold.

### 6. Funding: once per print, divided by a market parameter, settled lazily
- **Choice:** `per_contract = clamp((twap - index) / funding_divisor, +-funding_cap * index)`, added to one cumulative value. Every instruction that reads a market first runs the same sync step, which settles funding if a new print exists; `settle_funding` is that step alone and fails with `FundingAlreadySettled` when there is nothing to do. A trader's share is applied the next time their account is touched.
- **Alternatives:** full premium per print as in the current spec (divisor 1 is exactly that); a rate fixed at the print and accrued by holding time until the next one (removes the incentive to enter just before a print, at the cost of time-based accrual in every instruction).
- **Rationale:** with the full premium charged daily and two prints computable in advance, the mark is almost a known number. A divisor of 7 moves the weight of the price to about a week ahead. Charging at a snapshot is what the current spec and the funding history panel already assume.

### 7. Liquidation is a takeover at the index
- **Choice:** the liquidator's trader account receives the position at the index through the same fill routine; the liquidated trader realizes at the index.
- **Alternative:** close against the venue as in the current spec.
- **Rationale:** a liquidation must not wait for a quote of the right size, and the trigger and the exit now use the same price. The remainder after the reward still goes to the insurance fund, as the current spec says.

### 8. One collateral rule
- **Choice:** `free = collateral + min(0, pnl_at_index) - initial_margin`. For a trader with a quote, `free` is the smallest of that value for the current position and for the position after each side of the quote fills in full, with the profit or loss realized by that fill added to the collateral. Orders that grow a position, quotes and withdrawals all require `free >= 0`. A fill that would make either leg's collateral negative is rejected.
- **Alternative:** the three separate formulas of the current spec.
- **Rationale:** one function, and a trader cannot realize a loss larger than their collateral against a colluding counterparty to drain the insurance fund.

### 9. One USDC vault per market, insurance as a ledger balance
- **Choice:** a single token account owned by the `Market` PDA; `insurance_balance` is a number inside `Market`.
- **Alternative:** a second token account for the insurance fund.
- **Rationale:** no token transfer per fill for the fee.

### 10. Workspace and oracle access
- **Choice:** `onchain/` at the repository root with `programs/oracle-print` and `programs/perp-market`, Anchor 1.2.2, Solana CLI 4.1.2. `perp-market` depends on the `oracle-print` crate for the `OracleConfig` type and reads the account at the oracle's fixed PDA.
- **Alternative:** a separate repository; a CPI into the oracle.
- **Rationale:** specs and code stay in one place; reading an account is cheaper than a CPI and the owner check comes with the type.

### 11. Rounding
- Entry prices round against the trader (up for a long, down for a short), realized profit rounds down, fees and funding owed round up. Rounding dust stays in the vault.

## Program contract (differences from the frozen one)

**Accounts**
- `ProtocolConfig` `["config"]`: `admin`, `usdc_mint`.
- `Market` `["market", market_id]`: `market_id`, `sector_count`, `sectors[8]`, `params`, `paused`, `close_only`, `open_interest` (contracts on each side), `usdc_vault`, `insurance_balance`, `venue_state`, `mark_price`, `mark_live`, `twap_price_cum`, `twap_time_cum`, `last_mark_ts`, `last_funding_day`, `cum_funding` (USDC `1e-6` per contract, positive when longs pay).
- `RiskParams`: `max_leverage`, `maint_margin_bps`, `oi_cap_usdc`, `price_band_bps`, `taker_fee_bps`, `funding_cap_bps`, `funding_divisor`, `min_quote_size`, `max_print_age_secs`.
- `TraderAccount` `["trader", market, owner]`: unchanged.
- `VenueState` `["venue", market]`: `next_seq`, eight `Quote { owner, bid_price, bid_size, ask_price, ask_size, day, seq }`.
- Vault token account `["vault", market]`.

**Instructions**
- Admin: `init_protocol()` with the USDC mint as an account, `create_market(market_id, sectors, params)`, `update_market_params(params)`, `set_paused(paused)`, `fund_insurance(amount)`.
- Trader: `deposit_collateral(amount)`, `withdraw_collateral(amount)`, `post_quote(bid_price, bid_size, ask_price, ask_size)`, `place_order(side, size, limit_price, reduce_only)` with the maker's `TraderAccount`.
- Anyone: `cancel_quote()`, `settle_funding()`, `liquidate()` with the liquidator's `TraderAccount`.
- Views: `quote_order(side, size, limit_price, reduce_only)` returning `OrderQuote` with `maker`, `get_depth(sizes)`.

**Events:** unchanged. A fill emits `TradeFilled` twice, once for the taker and once for the maker with the opposite side and a zero fee. `PositionLiquidated.exit_price` is the index.

**Errors added after the canonical ones:** `InvalidQuote`, `QuoteCrossesBook`, `BookFull`, `QuoteNotFound`, `QuoteStillBacked`, `WrongMaker`, `InvalidParams`, `Unauthorized`. No covering quote is `VenueLiquidityExhausted`. Arithmetic overflow aborts the transaction through the release profile's overflow checks.

## Risks / Trade-offs

- [No quote, no exit] A trader can only close against a live quote of sufficient size. → Stated as a limit; liquidation does not depend on quotes; makers may quote in a paused or close-only market because a reducing taker cannot raise open interest.
- [Unbacked best quote blocks takers] A fill against a maker who can no longer back the quote reverts. → Anyone can remove that quote with `cancel_quote`.
- [Midpoint set by a small pair of quotes] → Minimum quote size, margin reserve on both sides, band around the index, and exposure to being filled.
- [Funding snapshot] A trader can enter just before a print and collect the whole period's funding. → Accepted for v1; the alternative is recorded in decision 6.
- [Two prints before any transaction] The sync step settles once against the latest print and closes the average at its publication time, so a print that nobody synced is skipped. → The publisher calls `settle_funding` for every market right after `publish_print`.
- [First caller becomes admin] `init_oracle` and `init_protocol` record their first signer. → The deployer sends both in the deployment transaction batch; binding them to the upgrade authority is a follow-up.
- [Preview sees only the taker] `quote_order` does not load the maker's account, so it cannot report a maker margin failure and treats the maker as flat for the open interest cap. → `place_order` is the authority; the client shows its error.
- [Padding of the print] The oracle does not know how many sectors are defined, so it cannot reject weight in an unused position. → The publisher is trusted for values already; a sector count in `OracleConfig` is a follow-up.
- [No automated tests] Arithmetic and state transitions are unverified beyond compilation. → A localnet run of deposit, quote, fill, print, funding, liquidation and withdrawal is the first follow-up.
- [Close-only after a shortfall] Withdrawals are paid first come, first served from what the vault holds. → As in the current spec.
