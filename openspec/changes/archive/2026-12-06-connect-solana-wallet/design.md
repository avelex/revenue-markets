# Design

## Context

The wallet is part of the simulation today. `MockTradeClient` keeps `connected`, `walletAddress` (the constant `MOCK_WALLET_ADDRESS`) and `walletUsdc` in its store. `TradeClient` exposes synchronous `getWallet()`, `connect()` and `disconnect()`. `Trade.tsx` calls them and passes `connected`, `walletAddress` and `walletUsdc` down to `TradeHeader`, `OrderTicket`, `PortfolioPanel` and `CollateralDialog`. The store is in memory only. Its trader part is `collateral`, `positions`, `userFills`, `walletUsdc`; its shared part is `markets` (pools, tape, insurance fund, open interest).

A real wallet connection is asynchronous. It can be declined, it can be missing, and the wallet can change it from outside the page. None of that fits a synchronous `void connect()`.

## Goals / Non-Goals

**Goals:**
- One wallet module that the mock client and a future on-chain client can both use without change.
- No new network traffic: Wallet Standard discovery is in-page events, not requests.

**Non-Goals:**
- Choosing a Solana chain (`solana:devnet` or `solana:mainnet`). Nothing is signed, so the chain is irrelevant until the program exists.
- A shared wallet button on the landing page. Only `/trade` connects.

## Decisions

### 1. Wallet Standard through `@wallet-standard/react`

`useWallets()` lists every registered wallet as a `UiWallet` (name, icon, chains, features, accounts) and re-renders when a wallet registers late or changes its accounts. The provider calls `standard:connect` and `standard:disconnect` itself through `getWalletFeature`, one path for the prompted and the silent connect. The `useConnect` hook is not used: it cannot pass `silent`, and it needs one hook call per listed wallet. The dialog shows the wallets that have the `standard:connect` feature and at least one chain that starts with `solana:`.

Alternatives:
- `@solana/wallet-adapter-react` with its UI package: pulls in `@solana/web3.js` v1, ships its own modal that does not match the page, and its adapters wrap the same Wallet Standard wallets anyway.
- `@wallet-standard/app` `getWallets()` with a hand-written hook: one package less, but we would rewrite the registration and change handling that `useWallets` already does. Also, `@solana/react` (the kit-era signer hooks the on-chain client will need) takes a `UiWalletAccount`, which only the `@wallet-standard/react` family produces. Choosing it now avoids a rewrite later.
- Reown AppKit, Privy, Dynamic: hosted, need a project key, add social login nobody asked for.

### 2. Wallet state lives in a React context outside `TradeClient`

A `WalletProvider` wraps the `/trade` workspace and exposes:

```
status:  "disconnected" | "connecting" | "connected"
wallet:  UiWallet | null          the chosen wallet
address: string | null            first account of the chosen wallet
error:   string | null            last connection failure, for the dialog
connect(wallet), disconnect()
```

`address` is derived on every render from `wallet.accounts[0]`. It is not copied into state, so an account switch or a disconnect inside the wallet updates the page through `useWallets` re-rendering, with no separate event listener. When the chosen wallet's `accounts` becomes empty while `status` is `connected`, the provider moves to `disconnected` and the page announces it.

`Trade.tsx` runs one effect: `client.setTrader(address)` whenever `address` changes, including `null`.

### 3. `TradeClient` takes the trader instead of owning the wallet

Replace `getWallet()`, `connect()` and `disconnect()` with:

```
setTrader(address: string | null): void
getTrader(): { address: string | null; usdcBalance: number }
```

In `MockTradeClient`, `setTrader(null)` only marks the trader absent and keeps the trader state. `setTrader(addr)` with `addr` equal to the last address restores it. With any other address, it replaces the trader part of the store with the initial trader state (the same values `markets.ts` uses today) and keeps `markets`. This is one comparison, not a map of traders: a decision taken for the demo (see proposal), which the on-chain client replaces with real accounts.

`connected` everywhere in the UI becomes `trader.address !== null`. `MOCK_WALLET_ADDRESS` is deleted.

### 4. Silent reconnection on load

On a successful connect the provider stores the wallet name in `localStorage` under `rem.wallet`. `disconnect()` removes it. On mount, and whenever `useWallets()` changes while the key is set and nothing is connected, the provider finds the wallet with that name. It calls the wallet's own `standard:connect` feature with `{ silent: true }`, through `getWalletFeature(wallet, "standard:connect")`, because the `useConnect` hook does not accept `silent`. If no account comes back or the call throws, the provider stays disconnected, shows no error and keeps the key, so the next load can try again. One attempt per page load.

### 5. Picker dialog

A native `<dialog>` opened with `showModal()`, following `CollateralDialog`: focus moves into it, `Escape` closes it, focus returns to the button that opened it. When a connection removes that button (the header button becomes the address), focus moves to the workspace heading instead of falling to the page body. Every `Connect Wallet` button opens the same dialog through the provider. It has three bodies:
- the wallet list: one button per wallet, with icon (`wallet.icon` is a data URI) and name;
- no wallets: one sentence and links to `https://phantom.com`, `https://solflare.com` and `https://backpack.app`;
- a failure line under the list: "`<name>` did not connect. Try again or choose another wallet." Wallet Standard does not standardize error codes, so a declined request and other failures get the same text.

While a request is pending, every wallet button is disabled and the chosen one says "Connecting…". The dialog closes when an address appears.

### 6. Copy

"Mock wallet" becomes "Simulated USDC" for the balance (header, mobile drawer, collateral dialog, `InsufficientWalletBalance` message). "Connect the mock wallet to…" becomes "Connect a wallet to…". The `Mock devnet` badge stays: execution is still a simulation. Status messages: "Connected `<name>` (`abcd…wxyz`).", "Disconnected wallet.", "`<name>` disconnected."

## Risks / Trade-offs

- [iOS Safari and Chrome on Android have no extension wallets, so a phone visitor sees only install links] → Accepted for now. Wallet in-app browsers (Phantom, Solflare) inject Wallet Standard, so the page works there. Mobile Wallet Adapter can be added later with `@solana-mobile/wallet-standard-mobile` without changing the provider shape.
- [A wallet that never answers a connection request leaves the dialog in "Connecting…"] → Closing the dialog cancels the wait on the page side. The provider ignores a late answer if the visitor has closed the dialog or chosen another wallet.
- [Two wallets with the same name] → Rare. The stored key matches the first such wallet, and the silent attempt fails quietly if it is the wrong one.
- [Automated browser checks have no real wallet extension] → Tests register a fake Wallet Standard wallet in the page (accounts, connect, disconnect, change events), which covers every spec scenario except the real extension popup. The real popup is checked once by hand with Phantom.

## Migration Plan

Single frontend deploy, no data change. Rollback is reverting the commit. Old visitors have no `rem.wallet` key, so the first load after the deploy shows the disconnected state.
