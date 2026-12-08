# Design

## Context

`add-onchain-programs` delivered `oracle-print` and `perp-market` as specified and verified them by building. Both are deployed on devnet and the trading page talks to them through `frontend/src/trade/chain/`. This change touches the programs only: rules that protect the admin role and the insurance fund, and tests of the arithmetic and of the compiled programs. Decisions 1 to 11 of the archived design stand unless a decision below names them.

## Goals / Non-Goals

**Goals:**
- No account other than the upgrade authority can take the admin role.
- Parameters, fills and liquidations cannot be combined to move money out of the insurance fund.
- The vault always holds exactly the collateral of every trader, the insurance fund and the settlement pool, also after a shortfall larger than the fund.
- Every state transition is a function over plain account structs in `engine.rs`, so `cargo test` exercises the code that runs on-chain.
- The compiled programs are driven through every instruction on a local validator by a test that installs nothing.

**Non-Goals:**
- Sharing a loss among traders, partial liquidation, admin key rotation, a bot that settles accounts.
- The trading page, its client and the daily run; a migration of the accounts that exist on devnet.

## Decisions

### 1. Initialization by the upgrade authority
- **Choice:** `init_oracle` and `init_protocol` take the program account and its program data account and require the signer to be the upgrade authority. `init_protocol` also requires a mint with six decimals.
- **Alternative:** an admin key written into the source (a rebuild per deployment and a key in the repository); first signer wins (anyone who sees the deployment can take the configuration).
- **Rationale:** the deployer already holds that authority, so no new key appears. Putting the authority behind a multisig before initialization makes that multisig the admin without code.

### 2. Risk parameter bounds
- **Choice:** `maint_margin_bps * max_leverage < 10_000`, `taker_fee_bps + 100 <= maint_margin_bps`, `funding_cap_bps <= maint_margin_bps`, checked at creation and on every change.
- **Alternative:** fixed maximum values for the fee and the cap.
- **Rationale:** each bound is a relation the engine relies on: a position that meets the initial margin is not liquidatable, a position at the maintenance threshold can pay the reward and a closing fee, and one funding payment cannot make such a position insolvent.

### 3. A parameter change clears the book
- **Choice:** `update_market_params` empties the quote slots.
- **Alternative:** let anyone cancel a quote that the new parameters no longer admit; skip such quotes when matching.
- **Rationale:** a narrower band could leave the best quote unfillable and, being backed, uncancellable by others. Clearing needs no rule per parameter and makers post again as they do after a print.

### 4. A print is for a finished day
- **Choice:** `publish` requires `(data_day + 1) * 86_400 <= now`, with `data_day` as the number of days since 1970-01-01 UTC, the value the publisher sends today.
- **Alternative:** no bound; `YYYYMMDD`, which needs calendar arithmetic on-chain to compare with the clock.
- **Rationale:** without a bound one print for a far day blocks every day before it for good, for the admin override too.

### 5. Reducing fills and the maker's leg (extends archived decision 8)
- **Choice:** a taker leg that shrinks a position without closing it must end with `surplus = equity_at_index - maintenance_margin >= 0`, or with a surplus that did not fall and an equity that is not negative. The maker's leg is accepted exactly when the maker's quote has `free >= 0` before the fill.
- **Alternative:** no check on a shrinking leg; a separate margin check of the maker after every fill.
- **Rationale:** without the rule a trader near liquidation could sell part of the position to their own second account at the edge of the band, move the equity there and leave the rest to the insurance fund. Checking the maker through the quote keeps one property: a quote is either fillable or removable by anyone. With a check per fill, the rounding of an average entry could fail a partial fill of a quote that is backed in full, and nobody but its owner could remove it.

### 6. The liquidation remainder stays with the trader (replaces the remainder rule of archived decision 7)
- **Choice:** after the reward, what is left of the liquidated trader's collateral stays on their account.
- **Alternative:** the remainder goes to the insurance fund, as before; a partial liquidation.
- **Rationale:** the reward already pays for the takeover, and taking the rest would turn a 1% penalty into the whole maintenance margin. A partial liquidation needs a sizing rule and the remainder rule removes most of its benefit.

### 7. A shortfall is an amount (extends archived decision 9)
- **Choice:** `Market.deficit` and `Market.pnl_pool` are numbers next to `insurance_balance`. A shortfall moves what `insurance_balance` has into `pnl_pool` and adds what is left to `deficit`; every fee and top-up reduces `deficit`, into `pnl_pool`, before it reaches `insurance_balance`; `close_only` is true exactly while `deficit` is above zero.
- **Alternative:** the flag without the amount, which let a top-up of $1 reopen a market that was still $149 short.
- **Rationale:** the vault always equals the sum of all collateral, the insurance fund and the settlement pool (decision 13).

### 8. Rounding (replaces archived decision 11)
- Entry prices round against the trader (up for a long, down for a short), realized profit rounds down, funding owed rounds up. Initial margin, maintenance margin and the fee are each one division of the exact product, rounded up. Rounding dust stays in the vault.

### 9. A flat trader can withdraw during a stale print
- **Choice:** the stale print guard blocks a withdrawal only for a trader with a position or a quote.
- **Alternative:** block every withdrawal, as before.
- **Rationale:** the guard exists because an old index misprices a position; collateral with no position and no quote behind it has nothing to misprice, and an oracle that stops for good would otherwise lock it.

### 10. State transitions in `engine.rs`, tests on the host and on a local validator
- **Choice:** deposit, withdrawal, quote, cancel, fill, liquidation, funding and parameter change are methods of `Market` over `VenueState`, `OracleConfig` and `TraderAccount` values; instruction handlers load accounts, call one method and move tokens. `tests.rs` drives the same methods with a simulated vault balance: the scenarios of the spec, and seeded random sequences that check after every step that long and short sizes match the open interest, that the vault equals collateral plus insurance plus pool, that the vault plus the deficit covers all equity and the insurance fund, and that once every account is settled a gain waits only for the deficit or for a loss with no collateral behind it. `tests/localnet.mjs` starts `solana-test-validator` with both compiled programs and sends every instruction built from the IDL: initialization by the upgrade authority and by others, substituted accounts, token movements, both previews, a print with its funding in one transaction, a funding credit that waits until a third party settles the payer, a liquidation, a parameter change, a pause, and a last check that the vault holds exactly the insurance fund once everyone has left.
- **Alternative:** an embedded runtime in a Rust test, or a client SDK in the validator test (each a new dependency); the scenario of the page's client alone, which covers the paths the page uses and not the rejections.
- **Rationale:** the arithmetic and the order of state changes are where the money is; they are covered without a dependency in seconds. Account constraints and token transfers exist only in the compiled program, so they get one end-to-end path; the transaction encoding it needs is about a hundred lines on the Node standard library.

### 11. Room to grow
- `Market` and `TraderAccount` end with 56 reserved bytes, so a later field does not need a migration of every trader account.

### 12. The preview runs the order on copies
- **Choice:** `quote_order` takes the maker's `TraderAccount` as an optional account. With it the view calls the `place_order` method on copies of the market, the venue and both trader accounts. Without it the view checks the taker's side and names the maker.
- **Alternative:** a taker-only preview and a client that simulates the `place_order` transaction (pass or fail, without the fields of `OrderQuote`); a maker account that is always required (the client would have to pick the best quote, which the interface spec rules out).
- **Rationale:** with one code path the preview cannot disagree with the execution about the maker's backing or the open interest cap, and the first call still needs no knowledge of the book.

### 13. Gains are paid from a settlement pool
- **Choice:** realized profit, funding received and the liquidation reward go to `TraderAccount.pending_usdc`; realized losses, funding paid and what the insurance fund pays for a shortfall go to `Market.pnl_pool`; a pending balance becomes collateral only out of the pool. Every settle of an account also moves its unrealized loss at the index from collateral into the pool and into its own pending balance, and `settle_trader` lets anyone settle any account. One function, `Market::book`, does all of it: it adds the profit or loss to the pending balance, then moves the difference between the open loss and that balance between collateral and the pool, limited by what each holds. The formulas of archived decision 8 become `free = collateral + min(0, pending + pnl_at_index) - initial_margin` and `equity = collateral + pending + pnl_at_index`, and what a quote's fill would realize counts as pending balance.
- **Alternative:** credit a gain to collateral at once (the deployed version: a winner can withdraw before a bankrupt loser is liquidated, and the last trader to withdraw carries the deficit, a depositor who never traded included); hold a gain until the loser closes (a solvent loser who never acts blocks the winner for good); mark every position to the index and move its entry price (the initial margin and the interface are defined on the entry); share the loss among open positions (the spec forbids it).
- **Rationale:** the vault always equals collateral plus insurance plus pool, so no collateral is owed by somebody else. A deficit stays, as pending balance, with gains that the bankrupt side owed, until fees and top-ups repay it; no position, entry price or equity of another trader changes. Moving an open loss early changes neither equity nor any margin formula, because a pending balance first offsets the trader's own loss. A pending balance does not count toward initial margin, so an unpaid gain cannot back a new position.

## Program contract (differences from the deployed one)

- `OracleConfig` and `DailyPrint`: unchanged.
- `Market`: `deficit` and `pnl_pool` after `insurance_balance`, `reserved` at the end.
- `TraderAccount`: `pending_usdc` after `collateral_usdc`, `reserved` at the end.
- Anyone: `settle_trader()` with the market, the oracle configuration and the trader account.
- Oracle: `init_oracle(publisher)` with the program and program data accounts; the rest unchanged.
- Admin: `init_protocol()` with the USDC mint, the program and the program data as accounts; `update_market_params(params)` and `set_paused(paused)` with the oracle and venue accounts.
- Views: `quote_order(side, size, limit_price, reduce_only)` with the taker's and the maker's `TraderAccount` as optional accounts.
- Errors: the oracle adds `DataDayNotFinished`. Arithmetic overflow and a value that does not fit its field abort the transaction, so no state is written.

## Risks / Trade-offs

- [Accounts of the running deployment] `Market` and `TraderAccount` changed their layout, so the new build cannot read the markets and trader accounts on devnet. → Devnet holds test balances only; the seed creates the markets and the makers again, and the oracle keeps its prints.
- [Two prints before any transaction] The sync step settles once against the latest print and closes the average at its publication time, so a print that nobody synced is skipped. → The daily run settles funding in every market after each print; a publisher that puts `settle_funding` into the transaction that carries `publish_print` closes the gap, and the local validator test publishes that way.
- [Preview without the maker is partial] A first `quote_order` call has no maker account, so it cannot see a quote that lost its backing or the open interest cap. → It names the maker; the second call with that account is exact (decision 12).
- [A gain can wait] A realized gain is collateral only after the losing side has been settled, and a gain that a bankrupt trader owed waits for the insurance fund, fees or a top-up. → `settle_trader` is open to anyone, so a winner or a keeper collects from solvent losers at once and the only wait left is the deficit; no keeper is part of this change. Sizing still decides how often that happens: a guarded index moves at most 30% per print, so a position at a 5% maintenance margin can end 25% of its notional below zero, and the insurance fund has to hold that share of the open interest cap or the maintenance margin has to approach the guard.
- [Collateral moves before a loss is realized] A trader with an open loss sees part of the collateral as pending balance, and gets it back from the pool when the index returns; if the side that then loses is bankrupt, that part waits like any other gain. → Equity, the withdrawal limit and every margin rule are unchanged by the move; the client shows collateral plus pending as the balance.
- [Fee needs collateral] The taker fee is taken from collateral after the gain of the fill went to the pending balance, so a trader with less collateral than the fee cannot close at a gain while the pool is empty. → Collateral falls only through funding, fees and realized losses, a withdrawal cannot take it below the initial margin, and decision 2 keeps the fee below the maintenance margin; such a trader deposits the fee.
- [Pool is paid first come, first served] When the pool holds less than the pending balances, the accounts settled first are paid first. → Only gains stand in that queue; collateral is always in the vault.
- [One admin key, no rotation] The admin is the upgrade authority at initialization and no instruction changes it; the same key can override a print and change parameters at once. → Put the upgrade authority behind a multisig before initialization; a program upgrade can rotate the key.
- [Guard can be removed] `set_guarded` can unguard a sector after a market on it exists. → The admin can already publish any value through the override, so this adds no power; it is an operator mistake to avoid.
- [One path on a fresh ledger] The validator test walks one scenario with five signers; many traders at once, a full book under load and the behaviour of a public RPC are not covered. → The random sequences on the host cover the state space.
