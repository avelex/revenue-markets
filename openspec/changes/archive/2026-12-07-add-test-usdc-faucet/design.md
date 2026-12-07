# Design

## Context

See proposal.md for the motivation. What shapes the approach:

- SPL Token has no mint without the signature of the mint authority, so something must sign for it. Today that is the deployer key.
- The page holds no key and the project has no server: Vercel serves static files.
- `perp-market` takes test USDC through `deposit_collateral` from the trader's associated token account and knows nothing about where it came from.
- `bootstrap.ts` brings a cluster to a tradable state for both the local scenario and the devnet seed, and mints maker collateral with the admin key (`mintUsdc`). The devnet mint already exists and has holders.

## Goals / Non-Goals

**Goals:**

- A visitor with a devnet wallet gets test USDC from the deposit dialog with one signature.
- No key and no server are added anywhere.
- `perp-market` and `oracle-print` do not change.

**Non-Goals:**

- Stopping one person from collecting more than the cap. A new wallet is free; no on-chain rule prevents it.
- Handing out devnet SOL.
- A way back: the mint authority does not return to a key.

## Decisions

### 1. A separate program, not an instruction of `perp-market`

`test-faucet` is its own crate under `onchain/programs/`. `perp-market` with the power to mint its own collateral would have to lose that power before any mainnet deployment; a separate program is simply not deployed there.

Alternatives: a serverless function holding a mint key (adds the project's first server and first online secret, and needs storage or an RPC check to limit claims); an instruction in `perp-market` behind a cargo feature (two builds of the trading program to keep honest).

### 2. One instruction, no state

`claim` takes the signer, the mint, the signer's associated token account (`init_if_needed`, payer is the signer) and the program address `["authority"]`. It mints `CAP - balance` with the program address as signer and fails with `AlreadyFunded` when the balance is at or above the cap. `CAP` is a constant: 10,000 test USDC, `10_000_000_000` in token units.

There is no configuration account and no initialization. The program does not store which mint it serves: the token program rejects a mint whose authority is another address, which is the whole check.

Alternative: a fixed amount per claim with a 24-hour cooldown kept in an account per wallet. It adds rent for the visitor, a timer and one more error state to the dialog, and is bypassed as cheaply as the top-up (a new wallet instead of a deposit).

### 3. The cap is not an abuse limit

A wallet can deposit and claim again without end, so one wallet can gather any amount of collateral. What bounds the damage is each market's open interest cap (80,000 to 600,000 USD) and the admin's pause. This is accepted for devnet and stated in the README.

### 4. A reserve instead of an admin instruction

Before the handover the deployer mints 100,000,000 test USDC to its own token account. Makers and insurance funds are funded by ordinary transfers from it. The sum of all open interest caps is 2,000,000, so the reserve is fifty times what the markets can hold.

Alternative: an `admin_mint` instruction. It needs a configuration account with the admin's address and an initialization, and keeps a privileged key in a program whose point is to have none.

### 5. Bootstrap order and idempotence

`bootstrap.ts` gains one step after `createUsdcMint` and before the makers:

```
read the mint
  authority == deployer  -> mint reserve to deployer, set authority to ["authority"] of test-faucet
  authority == faucet    -> skip
  anything else          -> stop with an error
makers: transfer `need` from the deployer's token account (was mintUsdc)
```

Reading the authority makes the step safe to repeat and makes the same code serve a fresh validator and devnet, where the mint is older than the faucet. `mintUsdc` is deleted; the local scenario's trader calls `claim`, which is also the end-to-end test of the program.

### 6. The claim is an optional method of `TradeClient`

`contract.ts` gains `claimTestUsdc?(): Promise<TradeActionResult>` and the cap as a constant beside it. The on-chain client implements it on the path `depositCollateral` already uses (build, sign through the frontend's sender, confirm, refresh the snapshot); the mock client does not have it. `CollateralDialog` renders the control when the method exists and the wallet balance is below the cap, so there is no branch on the mode.

### 7. No SOL is checked before the wallet is asked

Before building the claim the client reads the wallet's lamports. Below the rent of a token account plus a fee it returns the client-side code `InsufficientSol` and sends nothing. A wallet's own simulation error for an empty account is not something the page can word.

### 8. Program errors stay per program

Anchor numbers every program's errors from 6000, so `AlreadyFunded` shares a number with the first error of the other two programs. `chain/errors.ts` already keeps one table per program; the claim path decodes with a third table, `FAUCET_ERRORS`, and never with the others.

## Risks / Trade-offs

- [The handover cannot be undone] → The reserve is minted first, in the same bootstrap step, and the step refuses to hand over when the mint that precedes it failed. If the reserve is ever spent, the remedy is a new mint and a new seed; on devnet that is acceptable.
- [`test-faucet` is upgradeable by one key, like the other programs] → An upgrade could add a mint instruction. Same trust as the existing programs; the README states it.
- [One wallet fills a market's open interest cap] → Bounded by the cap; the admin can pause the market or raise the cap. See decision 3.
- [A visitor has no devnet SOL] → Decision 7, with a link to the Solana devnet faucet.
- [The wrong cluster] → The deployment and the handover are sent with the deployer key against devnet once; the task list names them as a separate step that a person starts.

## Migration Plan

1. Build and deploy `test-faucet` to devnet with the deployer key; record its address in `Anchor.toml` and the README.
2. Run the seed (`REM_SEED=devnet`): it mints the reserve and hands the authority over; markets and makers that exist are skipped.
3. Push the frontend. Until then the page still says that it does not hand test USDC out, which stays true for a visitor of the old build.

Rollback: revert the frontend. The authority stays with the program; nothing that existed before depends on who holds it.
