# Tasks

## 1. Dependencies and generated program client

- [x] 1.1 Add `@solana/kit`, `@solana-program/token` and `@solana/react` with `pnpm --dir frontend add`. Verify: `pnpm --dir frontend build` passes; `@solana/react` installed without `swr` or `@tanstack/react-query` being required at build time (if it requires them, drop it and note in `design.md` decision 2 that the direct `solana:signAndSendTransaction` feature call is used); the built chunk for `/` contains no `@solana` code.
- [x] 1.2 Add `codama`, `@codama/nodes-from-anchor` and `@codama/renderers-js` as dev dependencies and a `gen:chain` script in `frontend/package.json` that renders `onchain/target/idl/oracle_print.json` and `perp_market.json` into `frontend/src/trade/chain/generated/`. Verify: after `cd onchain && anchor build`, `pnpm --dir frontend gen:chain` writes instruction builders for `deposit_collateral`, `withdraw_collateral`, `place_order`, `post_quote`, `quote_order`, `get_depth`, decoders for `OracleConfig`, `Market`, `TraderAccount`, `OrderQuote`, `DepthSnapshot`, `TradeFilled`, `CollateralChanged`, and the error tables of both programs; `pnpm --dir frontend typecheck` passes. If Codama cannot render this IDL, write those codecs by hand with `@solana/kit` in the same folder and record it in `design.md` decision 2.
- [x] 1.3 Add the regeneration command to the "Commands" section of `CLAUDE.md`. Verify: the command runs as written from the repository root.

## 2. Client contract, mock and messages

- [x] 2.1 Change `contract.ts` per design decisions 1, 5 and 7: `placeOrder`, `depositCollateral`, `withdrawCollateral` return promises; `markPrice`, `twapMarkPrice`, `fundingRate` are `number | null`; `OrderQuoteResult` gains `pending`; `setTrader(address, signer?)`; the snapshot flags `stale` and `unreachable`; the eight missing `perp-market` error names and `WalletRejected`, `NetworkError`, `OutcomeUnknown`. Adapt `mockClient.ts` (resolved promises, flags always false, signer ignored). Verify: `mockClient.test.ts` and `contract.test.ts` are updated and `pnpm --dir frontend test` passes.
- [x] 2.2 Add messages for the new codes in `errors.ts`, and make the `InsufficientWalletBalance` message mode-neutral. Add a test that compares the error names of the generated tables of both programs with the messages. Verify: the test passes, and fails when one name is removed from `errors.ts`.
- [x] 2.3 Update `Trade.tsx`, `OrderTicket.tsx`, `CollateralDialog.tsx` and `PortfolioPanel.tsx` to await the three writes: a pending state on the control that started the write, no second submission while pending, the result announced through the existing status region. Render `null` mark, basis and funding as "No quotes" in `MarketTicker.tsx`, `PoolPanel.tsx`, `PortfolioPanel.tsx` and `TradeChart.tsx`. Verify: with the mock client the page behaves as before in the browser (open, reduce, close, deposit, withdraw on `APPS`), and `pnpm --dir frontend typecheck` passes.

## 3. On-chain client

- [x] 3.1 Write the snapshot mapping in `frontend/src/trade/chain/` (design decisions 3, 4, 5): pure functions from decoded `OracleConfig`, `Market`, `TraderAccount` and token balance to `MarketView`, `TraderAccountView` and `TraderSnapshot`. Verify: unit tests cover a market with and without a mark price, a composite sector list, a trader with no account, a long and a short position against the reference math of `contract.ts`.
- [x] 3.2 Write the on-chain `TradeClient` reads: the refresh loop (two requests, 5 seconds, paused while the tab is hidden), `stale` and `unreachable`, `get_depth` through simulation, and the `quoteOrder` cache with its debounce and pending answer. Verify: unit tests with a fake RPC transport cover a first-load failure, a later refresh failure keeping the last snapshot, a cache hit that does not bump the version, a cache cleared by a refresh, and an error number decoded to its name.
- [x] 3.3 Write the three writes (design decision 6): fresh quote, transaction build, signer call, confirmation with the 60-second limit, event decoding into the session fill, the single write in flight. Verify: unit tests with a fake transport and a fake signer cover success, a wallet refusal, a program error, an unknown outcome and a second call while one is in flight.
- [x] 3.4 Write `bootstrap.ts` and the gated local-validator test (design decision 9), and add `onchain/.keys/` to `.gitignore`. Verify: with `anchor localnet` running, `REM_LOCALNET=1 pnpm --dir frontend exec vitest run src/trade/chain/localnet.test.ts` passes through deposit, quote, open, reduce, close and withdraw; without the variable `pnpm --dir frontend test` skips it and makes no network request. If a step fails because of program behavior, stop and report the defect instead of working around it.
- [x] 3.5 Document the local-validator test in the "Commands" section of `CLAUDE.md` and replace the sentence that the programs have no tests. Verify: both commands run as written.

## 4. Page modes and Devnet states

- [x] 4.1 Add the constants of design decision 8 to `config.ts` with `TRADE_MODE = "simulation"`, the `mode` query parameter, the header mode control, and the dynamic import of the on-chain client in `Trade.tsx`. Verify: `/trade?mode=simulation` sends no request to an RPC endpoint (network log), `/trade?mode=devnet` with `VITE_RPC_URL` pointing at the local validator shows the seeded markets, and the chunk for `/` is unchanged in size.
- [x] 4.2 Extend `wallet.tsx` with the transaction signer of the connected account and pass it to `client.setTrader` in `Devnet` mode only. Make the wallet dialog note, the header badge and the balance label depend on the mode (`Mode disclosure`, `Balance label follows the mode`). Verify: `grep -rn "Simulated USDC" frontend/src` shows only mode-dependent uses, and in `Simulation` mode a fake wallet records no signing request.
- [x] 4.3 Build the Devnet states with the existing tokens in `styles.css`: unreachable with `Retry` and `Simulation`, out-of-date notice with disabled submits, "No quotes" ticket and depth, the collateral dialog without test USDC, pending and unknown-outcome results with an explorer link, session-only notes on `Trades` and `Trade History`, the `Funding History` empty state, no leverage control. Verify: each state is reached in the browser against the local validator (stop the validator, cancel the maker quotes, use a wallet without test USDC) at 1440, 390 and 320px with no horizontal overflow, and every control is reachable with the keyboard.
- [x] 4.4 Update the "Frontend" section and the architecture diagram of `CLAUDE.md`: the frontend reads files with `fetch` and, on `/trade` in `Devnet` mode, a Solana RPC endpoint; still no key. Verify: the text matches `config.ts` and names the mode constant.

## 5. Devnet

- [x] 5.1 Copy `onchain/target/deploy/*-keypair.json` to a location outside `target/` chosen by the owner, then deploy both programs with `anchor deploy --provider.cluster devnet` after the owner confirms the wallet holds enough devnet SOL. Verify: `solana program show <id> --url devnet` prints both programs with the ids of `onchain/Anchor.toml` and the owner's wallet as upgrade authority.
- [x] 5.2 Run the seed (`REM_SEED=devnet`) and write the test USDC mint, the view payer address and `TRADE_MODE = "devnet"` into `config.ts`. Verify: `/trade` on the production build shows seven markets with a mark price and depth tiers from devnet without a wallet.

## 6. Acceptance

- [x] 6.1 Extend the fake Wallet Standard wallet of the Playwright checks with transaction signing backed by a local keypair, and walk every scenario of the `trading-page` delta against the local validator. Verify: each scenario behaves as written, including the double submission (one transaction in the validator log) and the hidden-tab pause (no request while hidden).
- [x] 6.2 Check once by hand with Phantom on devnet: connect, deposit test USDC, open a `Long` on `APPS`, close it, withdraw, then reject one request in the wallet. Verify: each transaction is visible in a devnet explorer under the owner's address, and the rejected request changes nothing on the page.
- [x] 6.3 Run `pnpm --dir frontend test`, `pnpm --dir frontend build` and `openspec validate add-onchain-trade-client --strict`. Verify: all three pass.

## Workflow follow-up

- On archive, rewrite the `Purpose` of `openspec/specs/trading-page/spec.md`: it describes a simulation-only page.
- Archive the change after review.
- Later changes named in `proposal.md`: daily index publisher, maker bot, event history, test USDC faucet.
