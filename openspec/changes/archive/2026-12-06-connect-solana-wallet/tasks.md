# Tasks

## 1. Trader identity in the client

- [x] 1.1 Replace `getWallet()`, `connect()` and `disconnect()` on `TradeClient` with `setTrader(address | null)` and `getTrader()` (`contract.ts`, `types.ts`). In `MockTradeClient`, the same address keeps the trader state, another address resets it to the initial trader state, and `markets` is kept. Delete `MOCK_WALLET_ADDRESS` (`markets.ts`). Verify: `mockClient.test.ts` covers fresh state for a new address, kept state for the same address after `setTrader(null)`, no reset when switching back to the first address, and an unchanged pool price and tape across a switch; `pnpm --dir frontend test` passes.
- [x] 1.2 Rename the user-facing "mock wallet" copy to "Simulated USDC" and "Connect a wallet" (`errors.ts`, `engine.ts`, `CollateralDialog.tsx`, `PortfolioPanel.tsx`, `OrderTicket.tsx`, `TradeHeader.tsx`). Verify: `grep -ri "mock wallet" frontend/src` returns nothing and `errors.test.ts` passes.

## 2. Wallet connection

- [x] 2.1 Add `@wallet-standard/react` with `pnpm --dir frontend add`. Verify: `pnpm --dir frontend build` passes and the bundle has no `@solana/web3.js`.
- [x] 2.2 Write the wallet provider (design decisions 2 and 4): it lists Solana wallets from `useWallets()`, derives `address` from the chosen wallet's first account, handles connect, disconnect, disconnect from the wallet side, and silent reconnection through the `rem.wallet` key. Call `client.setTrader(address)` from `Trade.tsx` and drive `connected` from the trader. Verify: `pnpm --dir frontend typecheck` passes.
- [x] 2.3 Write the picker dialog (design decision 5) with the wallet list, the no-wallet body with install links, the failure line and the pending state, and route every `Connect Wallet` button to it. Add its styles to `styles.css` with the existing tokens. Verify: in the browser at 1440, 390 and 320px the dialog has no overflow, is reachable and closable with the keyboard, and returns focus to the button that opened it.

## 3. Acceptance in the browser

- [x] 3.1 Register a fake Wallet Standard wallet before page load (Playwright init script that dispatches `wallet-standard:register-wallet`; accounts, `standard:connect` with an approve or reject switch, `standard:disconnect`, `standard:events`). Walk every scenario of the `trading-page` delta: connect, several wallets, no wallet, declined request, disconnect from the page, disconnect from the wallet, account switch with a fresh trader, switching back, reconnecting the same address, silent reconnection after reload, no reconnection after `Disconnect`. Verify: each scenario behaves as written, and the network log shows no request other than the page's own files.
- [x] 3.2 Check once by hand with the Phantom extension: connect, approve, account switch inside Phantom, disconnect inside Phantom, reload. Verify: the page follows each step, and Phantom shows only the connection request, never a signature request.

## Workflow follow-up

- On archive, update the `Purpose` of `openspec/specs/trading-page/spec.md`: it still says "connect a mock wallet".
- Archive this change so the deltas merge into `trading-page` and `program-interface`.
