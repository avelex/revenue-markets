# Design

## Context

See `proposal.md` for motivation. What shapes the approach:

- `TradeClient` (`frontend/src/trade/contract.ts`) is fully synchronous. `Trade.tsx` reads it inside `useMemo` keyed on `client.getVersion()` through `useSyncExternalStore`, and calls `quoteOrder` on every keystroke.
- The programs offer: accounts `OracleConfig`, `Market`, `VenueState`, `TraderAccount`; views `quote_order` and `get_depth` that answer through `simulateTransaction` return data, with the trader account optional; writes `deposit_collateral` (creates the trader account on first use), `withdraw_collateral`, `place_order` (needs the maker's trader account, which `quote_order` names).
- `place_order` has no leverage argument. Margin is collateral against `notional / max_leverage`.
- A market has no mark price while no two-sided quote is live (`mark_live = false`).
- `wallet.tsx` talks to Wallet Standard directly and exposes only the address.
- The frontend has no Solana dependency. `/` must stay free of them.
- Only the owner trades. Visitors read.

## Goals / Non-Goals

**Goals:**

- `Trade.tsx` keeps one code path for both clients.
- The programs are exercised end to end on a local validator before devnet.
- A visitor without a wallet gets a complete read-only page with two RPC requests per refresh.

**Non-Goals:**

- Websocket subscriptions, an indexer, event history beyond the session.
- Retry, backoff and endpoint rotation beyond one `Retry` control.
- Any change to program code. A program defect found by the local scenario is reported and fixed in its own change.

## Decisions

### 1. Reads stay synchronous; the client is a snapshot

The on-chain client holds a snapshot and bumps its version when the snapshot changes. Every existing getter reads the snapshot. Only `placeOrder`, `depositCollateral` and `withdrawCollateral` become `Promise`-returning.

`quoteOrder` also stays synchronous: the client keeps a small cache keyed by market and order parameters. A miss returns a quote with `pending: true`, starts one debounced (250 ms) `quote_order` simulation, and bumps the version when the answer lands; the re-render then hits the cache. The cache is cleared on every snapshot refresh, so a quote is never older than one refresh.

*Alternative: make every read async.* Rejected: it rewrites every `useMemo` in `Trade.tsx` into effect-and-state pairs for no behavior gain, and the mock would need fake delays.

### 2. Libraries

- `@solana/kit` for RPC, codecs and transaction building. Tree-shakable, no `Buffer` polyfill in Vite.
- `@solana-program/token` for the associated token address and balance decoding.
- Program client generated from the two IDL files with Codama (`codama`, `@codama/nodes-from-anchor`, `@codama/renderers-js`, dev dependencies) into `frontend/src/trade/chain/generated/`. The generated files are committed, so the frontend build needs neither Anchor nor `onchain/target/`. Regeneration is a documented command run after a program change.
- `@solana/react` for the Wallet Standard transaction signer of a connected account (not kept, see below).

*Alternatives:* the Anchor TypeScript client pulls `@solana/web3.js` v1 and Node polyfills into the bundle. Hand-written Borsh for five instructions and four accounts has no dependency but drifts from the IDL silently.

Two facts are not verified yet and are the first tasks: that Codama renders this Anchor 1.2.2 IDL including the `returns` of the two views, and that `@solana/react` installs without requiring its data-fetching peers. Fallbacks, in the same module boundary: hand-written `@solana/kit` codecs for the instructions and accounts actually used; a direct `solana:signAndSendTransaction` feature call, typed locally like `standard:connect` is today.

Outcome of the first tasks: Codama renders both IDLs, including the view return types. The generated error pages read `process.env["NODE_ENV"]`, which a browser does not have, so `gen:chain` rewrites that test to `import.meta.env.DEV`. `@solana/react` installs without its data-fetching peers, but it only offers the signer as a React hook, and `wallet.tsx` sits in the bundle of `/`, so calling the hook there would add `@solana` code to `/`. `@solana/react` is therefore not used: `wallet.tsx` calls the `solana:signAndSendTransaction` feature directly, typed locally, and hands over a function from wire transaction bytes to signature bytes; the on-chain module, loaded on demand, wraps it into a `@solana/kit` sending signer.

### 3. One refresh is two requests

Every 5 seconds while the tab is visible:

1. `getMultipleAccounts`: `OracleConfig`, the seven `Market` accounts, and when a trader is set their seven `TraderAccount` addresses and their test USDC token account. One request, at most 16 accounts.
2. `simulateTransaction` of `get_depth` for the active market with its ladder sizes (at most 8, the program's limit).

A failed refresh keeps the previous snapshot and sets `stale`. A failed first load sets `unreachable`. Missing market accounts count as unreachable. The page reads both flags from the client; they are part of the snapshot.

View simulations need an existing fee payer. The deployer's public address from `config.ts` (`VIEW_PAYER`) pays for every simulation, also when a wallet is connected: a fresh devnet wallet may hold no SOL, and a payer that does not exist fails the simulation. The trader's account is passed as an account of the view, not as payer. Signature verification is off for simulation, so no key is involved.

The client also reports `loading` until its first snapshot; the page shows a loading state then and reads no market. A trader set while a refresh is settling gets one more refresh right after it, so a silent wallet reconnect shows its balance within one round trip.

### 4. What the client computes itself

The spec forbids duplicating venue math, not account arithmetic. The client derives, with the integer reference functions already in `contract.ts`:

- daily index of a market: sum of `latest_indexes` over the market's `sectors`;
- unrealized PnL, equity, initial margin, withdrawable amount and liquidation index of the trader's own position;
- the funding estimate from the market's time-weighted mark and the index, absent while the time-weighted mark is absent;
- `maxOrderSize`: free collateral times maximum leverage over the best tier price, capped by the largest depth tier on that side.

Fill price, impact, the maker, required margin for an order and every rejection come from `quote_order` only. Where the client's own number and the program disagree (unsettled funding, an open quote of the trader), the program wins at submission and its error is shown.

### 5. Fields the chain does not have

- `MarketView.markPrice`, `twapMarkPrice`, `fundingRate` become `number | null`. Components render "No quotes" for `null`.
- `longOiContracts` and `shortOiContracts` both carry `open_interest`.
- `OrderRequest.leverage`, `bypassBand` and the `previewOverride` argument are ignored by the on-chain client. The page hides the leverage control in `Devnet` mode from its own `mode`, not from the client.
- `prevDailyIndex` comes from the published file when its data day equals the on-chain data day, otherwise it equals `dailyIndex`.
- `markHistory` is the mark sampled at each refresh of this session; `fundingHistory` is empty; `recentTrades` and `userFills` are this session's fills.
- `getPoolCurve` is absent, which already hides the `Pool Curve` view.

### 6. Write path

`placeOrder`: simulate `quote_order` fresh (not from the cache) with the limit price derived from the snapshot mark and `maxSlippagePct`; if invalid, resolve with its error; otherwise build `place_order` with the maker's trader address derived from `quote.maker`, hand it to the signer, then poll the signature status until confirmed or 60 seconds. On confirmation, fetch the transaction, decode `TradeFilled` from its logs into the session fill, refresh the snapshot, resolve. Past 60 seconds resolve with `OutcomeUnknown` and the signature.

Deposit and withdrawal follow the same send-confirm-refresh path with `CollateralChanged`.

Errors: a custom program error number maps to its name through the generated error tables of each program; a wallet refusal maps to `WalletRejected`; a transport failure to `NetworkError`. An unknown number is a generic failure.

The client allows one write in flight; a second call resolves immediately as busy. The components also disable their control, so the guard is defence against a double event.

### 7. Signing stays outside the client

`setTrader(address, signer?)` replaces `setTrader(address)`. `signer` is a function from a compiled transaction message to a signature. `wallet.tsx` builds it from the connected account; the local-validator test builds it from a keypair. The mock client ignores it. In `Simulation` mode `Trade.tsx` passes no signer, so no signing code path can be reached there.

### 8. Modes

`config.ts` gains `TRADE_MODE = "devnet"`, `DEVNET_RPC`, `TEST_USDC_MINT`, `VIEW_PAYER` and `MARKET_IDS`. `MARKET_IDS` maps each `SectorId` to its on-chain `market_id`, which the seed sets to the sector's position in `SECTORS` of `registry/check.py` (`LAUNCH` 0, `APPS` 1, `DEX` 2, `CARDS` 4, `MINING` 5, `YIELD` 6, `MEV` 10). Program ids come from the generated client.

The mode is the `mode` query parameter, falling back to `TRADE_MODE`. It is not stored: a link fully describes the page. `Trade.tsx` creates the client for the mode; the on-chain module is a dynamic `import()`, so `/` and `Simulation` never download it. `VITE_RPC_URL`, `VITE_TEST_USDC_MINT` and `VITE_VIEW_PAYER` override the endpoint, mint and payer in development for a local validator.

The `/trade` route itself is loaded with `React.lazy`. Before this change `/trade` shared one bundle with `/`, so any code added to the trading page grew `/`; the route split keeps `/` from growing (it shrinks from 582 KB to 313 KB) and keeps the wallet and chart code off the landing page.

The on-chain data day is the number of whole days since 1970-01-01 (UTC); `2026-11-30` is 20787. The programs only require it to increase.

### 9. Bootstrap, local scenario and devnet seed are one module

`frontend/src/trade/chain/bootstrap.ts` takes an RPC endpoint and keypairs and brings a cluster to a tradable state: test USDC mint, `init_oracle` (admin and publisher are different keys, as the program requires), `set_guarded` for the seven sectors, `publish_print` from `data/<DAY>/index.json`, `init_protocol`, seven `create_market` calls with the risk parameters of `MARKET_CONFIGS`, and two makers that deposit and post a two-sided quote around the index.

It runs under vitest, gated by environment variables so that `pnpm --dir frontend test` stays offline:

- `REM_LOCALNET=1`: against `anchor localnet`. After the bootstrap the test drives the on-chain `TradeClient` with a keypair signer through deposit, quote, open, reduce, close and withdraw, and asserts the snapshot after each step. This is the first executed test of the programs.
- `REM_SEED=devnet` (`src/trade/chain/seed.test.ts`): bootstrap only, with the deployer keypair of `onchain/Anchor.toml`. It writes the generated mint, maker and publisher keypairs to `onchain/.keys/` (git-ignored) before using them, and prints the mint and payer addresses for `config.ts`. `REM_SEED=quotes` re-posts the maker quotes with the stored keys. `REM_RPC` and `REM_KEYS` point it at another cluster and key folder, which is how a local validator is seeded for browser checks.

The local scenario creates singleton accounts (oracle, protocol, markets), so it needs a fresh `anchor localnet` per run.

*Alternative: a script runner such as `tsx`.* Rejected: vitest already transforms TypeScript and resolves the frontend's modules, so no dependency is needed for a command run a few times.

### 10. Staleness on devnet

Nothing publishes a daily index after the seed. The seed therefore creates devnet markets with a maximum daily index age of 30 days. This keeps the page tradable for the demo; it is a devnet parameter that the admin can lower once a publisher exists.

## Risks / Trade-offs

- [Codama does not handle this IDL] → first task; fallback is hand-written codecs behind the same module.
- [The local scenario finds a program defect] → that is its purpose. The defect is reported, the affected task stops, and the fix is a separate change to `onchain/`.
- [Public devnet RPC throttles or is down] → the page degrades to the stale or unreachable state and offers `Simulation`. Each visitor polls from their own address at two requests per 5 seconds.
- [Maker quotes are consumed or the 30 days pass] → the page shows "No quotes" or the stale-index error. The owner re-runs the quoting part of the seed. A bot is a later change.
- [Phantom on devnet] → the wallet must be switched to devnet by the user. A transaction sent on the wrong cluster fails in the wallet; the page shows the wallet's refusal.
- [The client's own margin numbers differ from the program's] → display only; the program decides and its error is shown.
- [Quote cache loops] → a cache hit never bumps the version; covered by a unit test.
- [Program keypairs live only in `onchain/target/deploy/`] → the deploy task starts by copying them outside `target/`.

## Migration Plan

1. Land the interface change with the mock adapted; the page still runs `Simulation` only (`TRADE_MODE = "simulation"`).
2. Land the on-chain client and the local scenario.
3. Deploy and seed devnet; write the mint and payer into `config.ts`.
4. Set `TRADE_MODE = "devnet"`.

Rollback at any point: set `TRADE_MODE = "simulation"`. The page then behaves as it does today.

## Open Questions

- Which devnet RPC endpoint the public page uses in the long run. `https://api.devnet.solana.com` is enough to ship; an endpoint with an origin-restricted key can replace the constant later.
