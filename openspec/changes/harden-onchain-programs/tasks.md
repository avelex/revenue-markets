# Tasks

## 1. Programs

- [x] 1.1 Bind `init_oracle` and `init_protocol` to the upgrade authority, require six decimals of the mint, bound the data day in `publish`, and verify `cargo test -p oracle-print` passes
- [x] 1.2 Move deposit, withdrawal, quote, cancel, fill, liquidation and parameter change into `engine.rs` as methods of `Market`, with the rounding, parameter bounds, reducing-fill rule, liquidation remainder, recorded deficit, stale-print withdrawal and book reset of `design.md`, and verify `cargo check` passes for the workspace
- [x] 1.3 Give `quote_order` the maker's trader account as an optional account and run the `place_order` method on copies when it is present, and verify the IDL lists `maker` as optional in `quote_order`
- [x] 1.4 Add `pending_usdc` to `TraderAccount` and `pnl_pool` to `Market`, route every profit, loss, funding payment and insurance payment through `Market::book`, add `settle_trader`, and verify `cargo test` passes with the vault equal to collateral plus insurance plus pool after every random step

## 2. Tests

- [x] 2.1 Add `programs/perp-market/src/tests.rs` with the spec scenarios and the seeded random sequences of design decision 10, and verify `cargo test` passes for the workspace
- [x] 2.2 Run `anchor build` and verify the perp IDL lists `deficit` in `Market`, the program data account in `init_protocol` and the venue account in `update_market_params`, then run `openspec validate harden-onchain-programs --strict`
- [x] 2.3 Add `onchain/tests/localnet.mjs` on the Node standard library: start `solana-test-validator` with both programs, send every instruction built from the IDL, check the rejections of design decision 10 and that the vault ends with exactly the insurance fund, and verify `node onchain/tests/localnet.mjs` passes after `anchor build`
- [x] 2.4 Add the `settle_trader` step to `onchain/tests/localnet.mjs`, run `anchor build` and verify the perp IDL lists 13 write instructions and the test passes

## 3. Client and deployment

- [x] 3.1 Render the program clients again with `gen:chain`, pass the program and program data accounts to both initializations in `bootstrap.ts`, load both programs as upgradeable on the local validator, and verify `localnet.test.ts` passes
- [x] 3.2 Show `collateral_usdc + pending_usdc` as the balance on the trading page and send `settle_trader` for the trader accounts from the keeper, and verify the frontend tests pass
- [ ] 3.3 Deploy the new build to devnet with fresh markets, seed it, and verify the daily run publishes and keeps against it
