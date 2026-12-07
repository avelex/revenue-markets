# Design

## Context

`add-onchain-programs` delivered `oracle-print` and `perp-market` as specified and verified them by building. Both are deployed on devnet and the trading page talks to them through `frontend/src/trade/chain/`. This change touches the programs only: rules that protect the admin role and the insurance fund, and tests of the arithmetic and of the compiled programs. Decisions 1 to 11 of the archived design stand unless a decision below names them.

## Goals / Non-Goals

**Goals:**
- No account other than the upgrade authority can take the admin role.
- Parameters, fills and liquidations cannot be combined to move money out of the insurance fund.
- Every state transition is a function over plain account structs in `engine.rs`, so `cargo test` exercises the code that runs on-chain.
- The compiled programs are driven through every instruction on a local validator by a test that installs nothing.

**Non-Goals:**
- Sharing a loss among traders, holding back realized profit until the losing side has paid, partial liquidation, admin key rotation.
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
- **Choice:** `Market.deficit` is a number next to `insurance_balance`. A shortfall takes from `insurance_balance` and adds what is left to `deficit`; every fee and top-up reduces `deficit` before it reaches `insurance_balance`; `close_only` is true exactly while `deficit` is above zero.
- **Alternative:** the flag without the amount, which let a top-up of $1 reopen a market that was still $149 short.
- **Rationale:** the vault always holds what traders and the fund are owed minus the recorded deficit.

### 8. Rounding (replaces archived decision 11)
- Entry prices round against the trader (up for a long, down for a short), realized profit rounds down, funding owed rounds up. Initial margin, maintenance margin and the fee are each one division of the exact product, rounded up. Rounding dust stays in the vault.

### 9. A flat trader can withdraw during a stale print
- **Choice:** the stale print guard blocks a withdrawal only for a trader with a position or a quote.
- **Alternative:** block every withdrawal, as before.
- **Rationale:** the guard exists because an old index misprices a position; collateral with no position and no quote behind it has nothing to misprice, and an oracle that stops for good would otherwise lock it.

### 10. State transitions in `engine.rs`, tests on the host and on a local validator
- **Choice:** deposit, withdrawal, quote, cancel, fill, liquidation, funding and parameter change are methods of `Market` over `VenueState`, `OracleConfig` and `TraderAccount` values; instruction handlers load accounts, call one method and move tokens. `tests.rs` drives the same methods with a simulated vault balance: the scenarios of the spec, and seeded random sequences that check after every step that long and short sizes match the open interest and that the vault plus the deficit covers all equity and the insurance fund. `tests/localnet.mjs` starts `solana-test-validator` with both compiled programs and sends every instruction built from the IDL: initialization by the upgrade authority and by others, substituted accounts, token movements, both previews, a print with its funding in one transaction, a liquidation, a parameter change, a pause, and a last check that the vault holds exactly the insurance fund once everyone has left.
- **Alternative:** an embedded runtime in a Rust test, or a client SDK in the validator test (each a new dependency); the scenario of the page's client alone, which covers the paths the page uses and not the rejections.
- **Rationale:** the arithmetic and the order of state changes are where the money is; they are covered without a dependency in seconds. Account constraints and token transfers exist only in the compiled program, so they get one end-to-end path; the transaction encoding it needs is about a hundred lines on the Node standard library.

### 11. Room to grow
- `Market` and `TraderAccount` end with 64 reserved bytes, so a later field does not need a migration of every trader account.

### 12. The preview runs the order on copies
- **Choice:** `quote_order` takes the maker's `TraderAccount` as an optional account. With it the view calls the `place_order` method on copies of the market, the venue and both trader accounts. Without it the view checks the taker's side and names the maker.
- **Alternative:** a taker-only preview and a client that simulates the `place_order` transaction (pass or fail, without the fields of `OrderQuote`); a maker account that is always required (the client would have to pick the best quote, which the interface spec rules out).
- **Rationale:** with one code path the preview cannot disagree with the execution about the maker's backing or the open interest cap, and the first call still needs no knowledge of the book.

## Program contract (differences from the deployed one)

- `OracleConfig` and `DailyPrint`: unchanged.
- `Market`: `deficit` after `insurance_balance`, `reserved` at the end.
- `TraderAccount`: `reserved` at the end.
- Oracle: `init_oracle(publisher)` with the program and program data accounts; the rest unchanged.
- Admin: `init_protocol()` with the USDC mint, the program and the program data as accounts; `update_market_params(params)` and `set_paused(paused)` with the oracle and venue accounts.
- Views: `quote_order(side, size, limit_price, reduce_only)` with the taker's and the maker's `TraderAccount` as optional accounts.
- Errors: the oracle adds `DataDayNotFinished`. Arithmetic overflow and a value that does not fit its field abort the transaction, so no state is written.

## Risks / Trade-offs

- [Accounts of the running deployment] `Market` and `TraderAccount` changed their layout, so the new build cannot read the markets and trader accounts on devnet. → Devnet holds test balances only; the seed creates the markets and the makers again, and the oracle keeps its prints.
- [Two prints before any transaction] The sync step settles once against the latest print and closes the average at its publication time, so a print that nobody synced is skipped. → The daily run settles funding in every market after each print; a publisher that puts `settle_funding` into the transaction that carries `publish_print` closes the gap, and the local validator test publishes that way.
- [Preview without the maker is partial] A first `quote_order` call has no maker account, so it cannot see a quote that lost its backing or the open interest cap. → It names the maker; the second call with that account is exact (decision 12).
- [Profit leaves before the loss arrives] A winner who closes against a new counterparty can withdraw the profit while the loser is still open; if the loser ends below zero and the insurance fund cannot cover it, the last traders to withdraw carry the deficit. → The deficit is recorded and repaid first. Until more is done the cover is sizing: a guarded index moves at most 30% per print, so a position at a 5% maintenance margin can end 25% of its notional below zero, and the insurance fund has to hold that share of the open interest cap or the maintenance margin has to approach the guard.
- [One admin key, no rotation] The admin is the upgrade authority at initialization and no instruction changes it; the same key can override a print and change parameters at once. → Put the upgrade authority behind a multisig before initialization; a program upgrade can rotate the key.
- [Guard can be removed] `set_guarded` can unguard a sector after a market on it exists. → The admin can already publish any value through the override, so this adds no power; it is an operator mistake to avoid.
- [One path on a fresh ledger] The validator test walks one scenario with five signers; many traders at once, a full book under load and the behaviour of a public RPC are not covered. → The random sequences on the host cover the state space.
