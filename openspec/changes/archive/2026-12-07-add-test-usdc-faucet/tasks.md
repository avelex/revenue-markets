# Tasks

## 1. Program

- [x] 1.1 Add the crate `onchain/programs/test-faucet` with the instruction `claim`, the constant cap and the error `AlreadyFunded` (design decisions 1 and 2), and its program id under `[programs.devnet]` and `[programs.localnet]` in `onchain/Anchor.toml`; verify `cargo check --manifest-path onchain/Cargo.toml` passes
- [x] 1.2 Run `cd onchain && anchor build`; verify `target/deploy/test_faucet.so` and `target/idl/test_faucet.json` exist and the IDL lists `claim` and no other instruction

## 2. Generated client and errors

- [x] 2.1 Add `test_faucet` to `frontend/scripts/gen-chain.mjs`, including the `NODE_ENV` rewrite of its error page, and run `pnpm --dir frontend gen:chain`; verify `frontend/src/trade/chain/generated/testFaucet/` exists and `pnpm --dir frontend typecheck` passes
- [x] 2.2 Add `FAUCET_ERRORS` to `chain/errors.ts`, the codes `AlreadyFunded` and `InsufficientSol` to `contract.ts`, and their messages to `errors.ts`; extend the test that compares IDL error names with the client's messages to `test-faucet`, and verify it fails when a name has no message and passes with it

## 3. Bootstrap and local scenario

- [x] 3.1 In `bootstrap.ts`, add the reserve-and-handover step (design decision 5), fund makers by transfer from the deployer's token account and delete `mintUsdc`; verify `pnpm --dir frontend typecheck` passes and no caller of `mintUsdc` remains
- [x] 3.2 In `localnet.test.ts`, give the trader its test USDC through `claim` and add cases for the spec scenarios of `test-faucet`: first claim creates the token account and leaves 10,000, a claim after a deposit tops up, a claim at the cap fails with `AlreadyFunded`, a claim naming another wallet's token account fails, the deployer can no longer mint, and a second bootstrap run changes nothing; verify with a fresh `anchor localnet --skip-build` and `REM_LOCALNET=1 pnpm --dir frontend exec vitest run src/trade/chain/localnet.test.ts`

## 4. Client

- [x] 4.1 Add the optional `claimTestUsdc` and the cap constant to `TradeClient` in `contract.ts` and implement it in `chain/client.ts` on the collateral path, with the lamports check before the wallet is asked (design decisions 6 and 7); cover in `client.test.ts` that a wallet without SOL gets `InsufficientSol` and no transaction is built, and that the mock client has no such method; verify `pnpm --dir frontend test` passes

## 5. Deposit dialog

- [x] 5.1 In `CollateralDialog.tsx`, render `Get test USDC` when the client offers the claim and the wallet balance is below the cap, with pending, declined, rejected, unknown-outcome and no-SOL states (the last links to the Solana devnet faucet), and replace the text that says the page does not hand test USDC out; style it in `src/styles.css` with the existing tokens; verify with a component test for: control shown at zero balance, hidden at the cap, hidden on the mock client, one transaction on double activation
- [x] 5.2 Check `/trade` in a browser against a local validator (`VITE_RPC_URL`, `VITE_TEST_USDC_MINT`, `VITE_VIEW_PAYER`) at 1440, 390 and 320px wide and with the keyboard: claim, then deposit without reopening the dialog; decline in the wallet; a wallet without SOL; `?mode=simulation` shows no control; verify each scenario of "Devnet test USDC from the faucet" in the `trading-page` delta

## 6. Documentation

- [x] 6.1 Update `README.md` (three programs, the address of `test-faucet`, the mint authority, the reserve, how a visitor gets test USDC, makers funded from the reserve instead of minting by hand, the limits of the cap) and `CLAUDE.md` (the programs in `onchain/`, the build and scenario commands); verify `grep -n "does not hand out\|only the deployer can mint" README.md CLAUDE.md frontend/src` finds nothing

## 7. Devnet

- [x] 7.1 With the owner's go-ahead for each command, deploy `test-faucet` to devnet with the deployer key and run the seed (`REM_SEED=devnet`), which mints the reserve and hands the mint authority over; verify on a devnet explorer that the mint authority of `5BCHabUUzLc6hu82zSuu6oXg5L5aXNNw1749mq1h7gim` is the program address of `test-faucet` and the deployer holds the reserve
- [x] 7.2 On the deployed page, claim and deposit with a fresh wallet in `Devnet` mode; verify the wallet shows 10,000 test USDC after the claim and the market shows the deposited collateral

## Workflow follow-up

- Archive the change after review; `test-faucet` becomes a spec under `openspec/specs/`.
