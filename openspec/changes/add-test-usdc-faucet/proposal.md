# Proposal

## Why

Trading on devnet needs test USDC, and only the deployer can mint it. A visitor who connects a wallet in `Devnet` mode reaches the deposit dialog, reads that the page does not hand test USDC out, and has nowhere to go but `Simulation`. The on-chain flow the project exists to show is closed to everyone except its author.

## What Changes

- A third on-chain program, `test-faucet`, with one instruction, `claim`: it mints test USDC to the signer's own token account until the account holds 10,000, and creates that account when it is missing. The program has no admin, no configuration account and no per-wallet record.
- The mint authority of the test USDC mint moves from the deployer to an address only `test-faucet` can sign for. Before that, the deployer mints a reserve of 100,000,000 test USDC to itself; makers and insurance funds are funded by transfers from the reserve from then on. **BREAKING** for operations: nobody can mint test USDC by hand afterwards.
- The deposit dialog of `/trade` in `Devnet` mode offers `Get test USDC` while the wallet holds less than 10,000. It replaces the statement that the page does not hand test USDC out. `Simulation` mode shows no such control.
- A wallet with no devnet SOL is told so, with a link to the Solana devnet faucet, instead of a failed transaction.
- The cluster bootstrap (local validator and devnet seed) mints the reserve, hands the authority over and funds makers from the reserve. The local scenario's trader gets its test USDC through `claim`.

Out of scope: a cooldown or any other per-wallet limit, a faucet for devnet SOL, a control outside the deposit dialog, and any change to the 50,000 starting balance of `Simulation`.

## Capabilities

### New Capabilities

- `test-faucet`: the devnet program that hands out test USDC — who can claim, how much, who holds the mint authority, and how a cluster is prepared for it.

### Modified Capabilities

- `trading-page`: the deposit dialog in `Devnet` mode offers test USDC instead of stating that the page does not hand it out; a new requirement covers the claim and its outcomes.
- `program-interface`: the topology names `test-faucet` beside the two trading programs, and the client's error messages cover its errors and the wallet without SOL.

## Impact

- `onchain/programs/test-faucet/` (new crate), `onchain/Cargo.toml`, `onchain/Anchor.toml`; one more program to build and deploy.
- `frontend/scripts/gen-chain.mjs` and `frontend/src/trade/chain/generated/`: a third generated client.
- `frontend/src/trade/chain/bootstrap.ts`, `localnet.test.ts`, `seed.test.ts`: reserve, handover, makers funded by transfer, trader funded by `claim`.
- `frontend/src/trade/contract.ts`, `chain/client.ts`, `chain/errors.ts`, `errors.ts`: an optional claim on `TradeClient` and its messages.
- `frontend/src/trade/CollateralDialog.tsx`: the control and its states.
- `README.md`, `CLAUDE.md`: three programs, the faucet address, the reserve, and the end of minting by hand.
- Devnet: one program deployment, one reserve mint and one authority transfer, all with the deployer key. The existing mint `5BCHabUUzLc6hu82zSuu6oXg5L5aXNNw1749mq1h7gim` and every balance in it stay.
