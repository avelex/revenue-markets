# revenue-indexer Specification

## Purpose

Produces one revenue row per protocol per day from the best available source, and states the source and inputs of each row so that a third party can check it.

## Requirements

### Requirement: Daily revenue row
The system SHALL produce one revenue row per registered protocol per UTC day. A row SHALL state the protocol, the day, the revenue in USD and the source tier. A `dune` row SHALL also state the rule version, the native amount per asset, the USD price applied to each asset, the transaction count and the hash of its transaction list.

#### Scenario: Row for a protocol paid in SOL
- **WHEN** a protocol earns 100 SOL on a day and the applied price is $70 per SOL
- **THEN** its row states 100 SOL, the $70 price and $7,000 revenue

### Requirement: Day boundary
A day SHALL be the UTC calendar day by block time. A transaction SHALL count toward the day that contains its block time.

#### Scenario: Transaction just before midnight
- **WHEN** a fee is paid in a block with block time 23:59:59 UTC on day D
- **THEN** the fee counts toward day D

### Requirement: Source tiers
Every row SHALL have exactly one source tier: `dune` (computed by the published query of the rule in force) or `defillama` (taken from the DefiLlama revenue series). A row SHALL use the `dune` value when one exists at the time the row is created and it passes reconciliation. Otherwise the row SHALL use the `defillama` value.

#### Scenario: Query value is available and reconciled
- **WHEN** a `dune` value exists for a protocol and day and it passes reconciliation
- **THEN** the row uses the `dune` value and is tagged `dune`

#### Scenario: Protocol has no rule
- **WHEN** a protocol has no revenue rule in force for a day
- **THEN** its row uses the `defillama` value and is tagged `defillama`

### Requirement: Reconciliation gate
For every `dune` value the system SHALL compute the relative difference between its USD revenue and the DefiLlama value for the same protocol and day. If the absolute difference exceeds 2%, the row SHALL use the DefiLlama value, be tagged `defillama` and record the difference. If DefiLlama has no value for that day, the row SHALL use the `dune` value and be marked unreconciled.

#### Scenario: Query value matches the external series
- **WHEN** a `dune` value is $1,000,000 and DefiLlama states $1,010,000
- **THEN** the difference of about -1.0% is recorded and the row is tagged `dune`

#### Scenario: Query value is far from the external series
- **WHEN** a `dune` value is $700,000 and DefiLlama states $1,000,000
- **THEN** the row states $1,000,000, is tagged `defillama` and records a difference of -30%

#### Scenario: External series has no value
- **WHEN** a `dune` value exists and DefiLlama has no value for that protocol and day
- **THEN** the row uses the `dune` value and is marked unreconciled

### Requirement: Revenue is never negative
The revenue of a row SHALL be the source value or zero, whichever is greater. A row whose source value is negative SHALL state both the source value and zero revenue.

#### Scenario: Source reports negative revenue
- **WHEN** the source reports -$50,300 for a protocol and day
- **THEN** the row states a source value of -$50,300 and revenue of $0

### Requirement: Zero is a value and absence is missing
When a source reports zero revenue for a protocol and day, the row SHALL state zero revenue. When no tier yields a value for a registered protocol and day, the row SHALL be marked missing and SHALL NOT state zero revenue.

#### Scenario: Source reports zero
- **WHEN** DefiLlama reports $0 for a protocol and day
- **THEN** the row states $0 revenue and is not marked missing

#### Scenario: Protocol is absent from the source
- **WHEN** DefiLlama has no entry for a registered protocol on day D and no `dune` value exists
- **THEN** the row for that protocol and day is marked missing

### Requirement: Rows are frozen
A row SHALL be created once, when its day first enters the window of a print, and SHALL NOT be changed afterwards. A later revision of the source and a value that arrives late SHALL NOT alter a row.

#### Scenario: External series is revised
- **WHEN** DefiLlama changes its value for a protocol and day after the row for that day was created
- **THEN** the row keeps its original revenue

#### Scenario: Query result arrives late
- **WHEN** no `dune` value exists when the row is created and one becomes available the next day
- **THEN** the row stays tagged `defillama` with its original revenue

### Requirement: Daily asset price
A `dune` row SHALL convert each native amount to USD with one price per asset per day: the price at the end of that UTC day from the DefiLlama price API. An asset that has no price SHALL contribute zero revenue and SHALL be flagged on the row.

#### Scenario: Asset without a price
- **WHEN** a protocol earns fees in SOL and in a token that has no price for the day
- **THEN** the row's revenue is the SOL amount at the SOL price, and the unpriced token is flagged

### Requirement: Recomputable query rows
A `dune` row SHALL be reproducible by running the query text that matches its rule version for the row's day.

#### Scenario: Third party reruns the query
- **WHEN** a third party runs the published query for the row's day
- **THEN** they obtain the row's native amounts and transaction count

### Requirement: Transaction list
For every `dune` row the system SHALL publish a list of transaction signatures with the native amount each one contributes. The list SHALL be complete when the row has at most 50,000 transactions. Otherwise it SHALL hold the 100 transactions with the smallest signatures in lexicographic order. The row SHALL state whether the list is complete and SHALL state the SHA-256 hash of the list.

#### Scenario: Complete list re-adds to the row
- **WHEN** a row has 3,000 transactions and a third party sums the amounts in its list
- **THEN** the sum per asset equals the row's native amounts

#### Scenario: Large day publishes a sample
- **WHEN** a row has 4,000,000 transactions
- **THEN** its list holds the 100 smallest signatures and the row states that the list is a sample

#### Scenario: Transaction is checked against the chain
- **WHEN** a third party reads a listed transaction from a Solana RPC node
- **THEN** the transaction exists in the row's day and carries the listed amount
