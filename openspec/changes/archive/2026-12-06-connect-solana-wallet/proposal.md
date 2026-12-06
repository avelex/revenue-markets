# Proposal

## Why

`/trade` connects a fake wallet: one click sets a hard-coded address (`MOCK_WALLET_ADDRESS`) and nothing leaves the page. Visitors cannot try the page with the wallet they will use to trade. The `perp-market` program does not exist yet, so there is nothing to sign. A real wallet connection is still possible now. It gives the visitor their real address, and it puts the wallet boundary where the future on-chain client needs it.

## What Changes

- `/trade` connects a real Solana wallet that the browser has installed (Phantom, Solflare, Backpack, or any other wallet that implements the Wallet Standard), through a wallet picker dialog styled like the rest of the page.
- The header and the order ticket show the address of the connected wallet account. The visitor can disconnect at any time, and disconnecting from inside the wallet is also followed.
- A wallet that has approved the page before reconnects without a prompt when the page loads.
- When the browser has no Solana wallet, the dialog says so and links to the installation pages of Phantom, Solflare and Backpack.
- Trading stays a simulation: no transaction, no message signature, no RPC call. The USDC balance stays simulated, starts at 50,000, and is labelled "Simulated USDC" next to the real address, never as the wallet's own balance.
- An address other than the last connected one starts a fresh simulated trader (initial balance and collateral, no positions, no fills); the previous trader's state is discarded. The pools and the trade tape keep their state. Reconnecting the last connected address keeps its state until the page reloads.
- **BREAKING** (internal API): `TradeClient` no longer owns the wallet. `getWallet()`, `connect()` and `disconnect()` are replaced by `setTrader(address | null)` and `getTrader()`. The wallet connection lives in its own React provider outside the client.

Out of scope: reading the real USDC or SOL balance, any RPC call, signing messages or transactions, Mobile Wallet Adapter on Android, deep links into wallet in-app browsers on iOS, and persisting simulated state across reloads.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `trading-page`: the mock wallet requirement becomes a real wallet connection with simulated balance, with scenarios for the wallet picker, no installed wallet, a declined request, a disconnect from inside the wallet, an account switch and reconnection on load. The collateral scenario now names the simulated USDC balance instead of the mock wallet.
- `program-interface`: the frontend client adapter boundary no longer contains the wallet connection; the client receives the trader address from outside.

## Impact

- Code: `frontend/src/trade/` (`contract.ts`, `mockClient.ts`, `markets.ts`, `types.ts`, `Trade.tsx`, `TradeHeader.tsx`, `OrderTicket.tsx`, `PortfolioPanel.tsx`, `CollateralDialog.tsx`, `errors.ts`, `engine.ts`, `mockClient.test.ts`), a new wallet provider and wallet picker dialog, and `styles.css`.
- Dependencies: adds `@wallet-standard/react` (Wallet Standard discovery and connection; no `@solana/web3.js`, no hosted service, no project key).
- Storage: one `localStorage` key with the name of the last connected wallet, used only for reconnection on load.
- No change to the data pipeline, the published files, or the landing page.
