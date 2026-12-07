# Proposal

## Why

Both programs build, but `/trade` still runs on the local simulation, so nothing on the public page touches Solana. The page needs a `TradeClient` that reads the programs on devnet and sends the owner's transactions, so that a visitor sees a live market and the demo shows real fills.

## What Changes

- Add an on-chain `TradeClient` for devnet next to the mock client. It reads `oracle-print` and `perp-market` accounts, gets quotes and depth from the `quote_order` and `get_depth` views, and sends `deposit_collateral`, `withdraw_collateral` and `place_order`.
- `/trade` gets two execution modes, `Devnet` and `Simulation`, with a visible switch. `Devnet` is the default. `Simulation` keeps today's behavior unchanged.
- **BREAKING** (`TradeClient` interface): `placeOrder`, `depositCollateral` and `withdrawCollateral` return a promise; a market's mark price can be absent; a quote can be pending. The mock client and the components that call it are updated.
- The wallet layer gains transaction signing. In `Devnet` mode an order or a collateral transfer asks the wallet to sign; in `Simulation` mode the page still asks the wallet for nothing but the account.
- New page states in `Devnet` mode: the network cannot be reached, a market has no quotes, a transaction is waiting for the wallet or for confirmation, the wallet holds no test USDC.
- The client knows all 23 `perp-market` error names; today it knows 15.
- A local-validator scenario (deposit, quote, order, withdraw through the client) becomes the first executed test of the programs. The same bootstrap code brings up devnet once: test USDC mint, protocol, seven markets, one daily index, maker quotes.
- `CLAUDE.md`: the frontend rule "no API, no RPC, no key" becomes "no key; RPC only on `/trade` in Devnet mode", and the new commands are listed.

Out of scope, each a later change:

- A service that publishes the daily index every day and a maker bot that re-posts quotes after it. Until they exist, the devnet markets keep the one seeded daily index and go stale when it passes the market's maximum age.
- A faucet for test USDC. Only wallets funded by the owner can deposit.
- History from on-chain events of other traders. `Devnet` mode shows the fills and collateral changes of the current session only.
- A maker interface (`post_quote`, `cancel_quote`) and `liquidate` on the page.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `trading-page`: execution modes and their disclosure, `Devnet` market data, signed transactions and their states, the no-quotes and network-failure states, test USDC balance, history scope in `Devnet` mode.
- `program-interface`: the client boundary (synchronous reads from a snapshot, asynchronous writes, signing supplied by the frontend), and a client message for every program error name. All added; no existing requirement changes.

## Impact

- New code: `frontend/src/trade/chain/` (generated program client, on-chain `TradeClient`, bootstrap), a local-validator test.
- Changed code: `frontend/src/trade/contract.ts`, `mockClient.ts`, `errors.ts`, `wallet.tsx`, `Trade.tsx`, `OrderTicket.tsx`, `CollateralDialog.tsx`, `TradeHeader.tsx`, `MarketTicker.tsx`, `PoolPanel.tsx`, `PortfolioPanel.tsx`, `TradeChart.tsx`, `frontend/src/config.ts`, `styles.css`.
- New frontend dependencies: a Solana RPC and transaction library and a wallet signing adapter (design decision 2). The first Solana dependencies of the frontend; the bundle of `/` must not grow.
- Systems: both programs deployed to devnet with the ids in `onchain/Anchor.toml` (about 4 SOL of devnet rent from the owner's wallet), a test USDC mint, seven markets. The public page calls a public devnet RPC endpoint from the visitor's browser.
- `onchain/` program code is not changed.
