# Tasks

## 1. Workspace

- [x] 1.1 Create `onchain/` with `Anchor.toml`, the Cargo workspace and two program crates `oracle-print` and `perp-market` pinned to Anchor 1.2.2, and verify `anchor keys list` run in `onchain/` prints both program ids

## 2. oracle-print

- [x] 2.1 Implement `OracleConfig`, `DailyPrint`, `init_oracle`, `set_guarded`, `publish_print`, `publish_print_override`, the `PrintPublished` event and the six oracle errors, and verify `anchor build -p oracle_print` succeeds and `target/idl/oracle_print.json` lists the four instructions, two accounts, one event and six errors

## 3. perp-market state and math

- [x] 3.1 Implement the accounts, `RiskParams`, events and errors in `state.rs` as listed in `design.md`, and verify the crate compiles with `cargo check -p perp-market`
- [x] 3.2 Implement position, margin, funding and liquidation-price math in `engine.rs` with the rounding rules of design decision 11, and verify `cargo check -p perp-market` passes
- [x] 3.3 Implement the quote book in `venue.rs` (post, cancel, best quote for a size, consume, midpoint, depth) and verify `cargo check -p perp-market` passes

## 4. perp-market instructions

- [x] 4.1 Implement `init_protocol`, `create_market`, `update_market_params`, `set_paused`, `fund_insurance` and verify they appear in `target/idl/perp_market.json` after `anchor build -p perp_market`
- [x] 4.2 Implement `deposit_collateral`, `withdraw_collateral`, `post_quote`, `cancel_quote` and verify they appear in the IDL with the accounts of `design.md`
- [x] 4.3 Implement `place_order` and the `quote_order` view on one shared computation, and verify both appear in the IDL and `quote_order` returns `OrderQuote` with `maker`
- [x] 4.4 Implement the sync step, `settle_funding` and `liquidate`, and verify they appear in the IDL
- [x] 4.5 Implement the `get_depth` view and verify it returns `DepthSnapshot` in the IDL

## 5. Integration

- [x] 5.1 Run `anchor build` in `onchain/` and verify both `.so` files and both IDL files exist, the perp IDL lists 12 write instructions, 2 views, 5 events across the two programs and the canonical error names in their original order
- [x] 5.2 Update the "What this is" and "Commands" sections of the repository guide in the root for `onchain/` and verify the build command written there runs as written
- [x] 5.3 Run `openspec validate add-onchain-programs --strict` and verify it passes

## Workflow follow-up

- Change the Purpose line of `openspec/specs/perp-market/spec.md` from "pool price" to "mark price" when archiving.
- Archive the change after review.
