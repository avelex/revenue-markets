# Proposal

## Why

`add-onchain-programs` delivered the two programs without tests, and a review of them found rules left open: the first signer becomes the admin, risk parameters have no bounds, a trader near liquidation can move equity to a second account at the expense of the insurance fund, and a shortfall is a flag without an amount. This change closes them and adds tests that run the code that runs on-chain.

## What Changes

- Both configurations can be created only by the program's upgrade authority, and the collateral mint must have six decimals. A print for a data day that has not ended is rejected.
- Risk parameters are bounded: maintenance margin below the initial margin, taker fee plus the liquidation reward within the maintenance margin, funding cap within the maintenance margin. A parameter change removes all quotes.
- A fill that reduces a position must leave it maintained, or at least not worse off and with equity that is not negative. This closes a transfer of a failing trader's equity to a counterparty at the expense of the insurance fund.
- **BREAKING** What is left of a liquidated trader's collateral after the reward stays with that trader instead of going to the insurance fund.
- A shortfall the insurance fund cannot cover is recorded. Fees and admin top-ups repay it first and the market stays close-only until it is repaid.
- **BREAKING** A trader with no position and no quote can withdraw during a stale print.
- `quote_order` takes the maker's trader account as an optional account and then runs the order exactly as `place_order` does, so the preview reports the maker's backing and the open interest cap too.
- **BREAKING** `init_oracle` and `init_protocol` take the program and program data accounts, `update_market_params` and `set_paused` take the venue account, `Market` gains `deficit`, and `Market` and `TraderAccount` end with reserved bytes. A market or trader account created by the build that is deployed today cannot be read by the new build.
- Every state transition of `perp-market` becomes a method in `engine.rs` over plain account structs, tested on the host, and the compiled programs are driven through every instruction on a local validator.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `perp-market`: initialization, bounds of the market parameters, the rule for reducing fills, rounding, quote backing, the liquidation remainder, the recorded shortfall, the stale print guard.
- `oracle-print`: initialization and the bound on the data day.
- `program-interface`: `quote_order` is exact when given the maker's account.

## Impact

- `onchain/`: both programs. `programs/perp-market/src/engine.rs` holds the state transitions and `tests.rs` the host tests (`cargo test`); `tests/localnet.mjs` drives the compiled programs on `solana-test-validator`, needs Node 20 or later and the Solana CLI and installs nothing. No new dependency.
- `frontend/src/trade/chain/`: not changed by this change and still rendered from the deployed interface. Before the page or the daily run can use the new build, the clients are rendered again with `gen:chain`, `bootstrap.ts` passes the program and program data accounts to both initializations and signs them with the upgrade authority, and the local validator loads both programs as upgradeable. Tasks 3.x stay open for that.
- Devnet: the markets and trader accounts of the running deployment have the previous layout, so the new `perp-market` needs fresh markets and the seed again. `oracle-print` keeps its accounts.
