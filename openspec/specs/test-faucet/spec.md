# test-faucet Specification

## Purpose

Hands out the test USDC that trading on Solana devnet needs, to any wallet, from an on-chain program, so that neither the page nor a server holds a key that can mint it.

## Requirements

### Requirement: Claim tops a wallet up to the cap
`test-faucet` SHALL expose one instruction, `claim`, that mints test USDC to the signer's associated token account so that the account holds exactly 10,000 test USDC afterwards. It SHALL create that token account, paid by the signer, when it does not exist. A claim for an account that already holds 10,000 or more SHALL be rejected with `AlreadyFunded` and SHALL change nothing.

#### Scenario: Wallet without a token account
- **WHEN** a wallet that has never held test USDC sends `claim`
- **THEN** its associated token account exists after the transaction and holds 10,000 test USDC

#### Scenario: Wallet holding part of the cap
- **WHEN** a wallet holding 2,500 test USDC sends `claim`
- **THEN** 7,500 test USDC is minted and the wallet holds 10,000

#### Scenario: Wallet at the cap
- **WHEN** a wallet holding 10,000 test USDC or more sends `claim`
- **THEN** the transaction is rejected with `AlreadyFunded` and the balance is unchanged

#### Scenario: Claim after a deposit
- **WHEN** a wallet that claimed 10,000 deposits 4,000 as collateral and sends `claim` again
- **THEN** 4,000 test USDC is minted and the wallet holds 10,000

### Requirement: A claim reaches only the signer's own account
`claim` SHALL mint only to the associated token account of the wallet that signs the transaction. The program SHALL NOT keep a record of a wallet or of a claim.

#### Scenario: Token account of another wallet
- **WHEN** a signer sends `claim` naming a token account that belongs to another wallet
- **THEN** the transaction is rejected and nothing is minted

#### Scenario: No account per wallet
- **WHEN** a wallet claims for the first time
- **THEN** the transaction creates no account other than the wallet's token account

### Requirement: Only the program can mint test USDC
The mint authority of the test USDC mint SHALL be an address derived from `test-faucet` that no key can sign for. `test-faucet` SHALL have no instruction other than `claim`, no admin and no configuration account. A `claim` for a mint whose authority is not that address SHALL fail.

#### Scenario: Deployer tries to mint
- **WHEN** the deployer key sends a token mint instruction for the test USDC mint after the handover
- **THEN** the transaction is rejected

#### Scenario: Another mint
- **WHEN** a signer sends `claim` naming a mint whose authority is some other address
- **THEN** the transaction fails and nothing is minted

#### Scenario: Interface of the program
- **WHEN** the interface definition of `test-faucet` is read
- **THEN** it lists the instruction `claim` and no other

### Requirement: A cluster is prepared with a reserve before the handover
The cluster bootstrap SHALL mint a reserve of 100,000,000 test USDC to the deployer and SHALL then transfer the mint authority to `test-faucet`, in that order. It SHALL fund the project's makers by transfers from the reserve. Run against a cluster where the authority already belongs to `test-faucet`, it SHALL skip both steps and SHALL NOT fail.

#### Scenario: Fresh local validator
- **WHEN** the bootstrap runs against a fresh local validator
- **THEN** the deployer holds the reserve less what the makers received, the mint authority is the address of `test-faucet`, and every maker has its collateral

#### Scenario: Devnet with an existing mint
- **WHEN** the bootstrap runs against devnet, where the mint exists and the deployer still holds its authority
- **THEN** the reserve is minted and the authority handed over, and no existing balance changes

#### Scenario: Second run
- **WHEN** the bootstrap runs again against a cluster it has prepared
- **THEN** it mints nothing, sends no authority transfer and reports no error
