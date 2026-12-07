# revenue-indexer Specification

## Purpose

Produces one revenue row per protocol per day from the published query of the protocol's rule, and states the inputs of each row so that a third party can check it.

## Requirements

### Requirement: Daily revenue row
The system SHALL produce one revenue row per registered protocol per UTC day, computed by the published query of the rule in force. A row SHALL state the protocol, the sector, the day, the revenue in USD, the rule version, the native amount of each asset that has a price, the USD price applied to each of these assets, the number of assets without a price, the transaction count and the hash of its transaction list.

#### Scenario: Row for a protocol paid in SOL
- **WHEN** a protocol earns 100 SOL on a day and the applied price is $70 per SOL
- **THEN** its row states 100 SOL, the $70 price and $7,000 revenue

#### Scenario: Row carries the sector
- **WHEN** a row is produced for a protocol registered in `LAUNCH`
- **THEN** the row states `LAUNCH` as its sector

### Requirement: Day boundary
A day SHALL be the UTC calendar day by block time. A transaction SHALL count toward the day that contains its block time.

#### Scenario: Transaction just before midnight
- **WHEN** a fee is paid in a block with block time 23:59:59 UTC on day D
- **THEN** the fee counts toward day D

### Requirement: Zero is a value and absence is missing
When the query returns zero revenue for a protocol and day, the row SHALL state zero revenue. When the query yields no accepted value for a registered protocol and day, the row SHALL be marked missing and SHALL NOT state zero revenue.

#### Scenario: Source reports zero
- **WHEN** the query returns $0 for a protocol and day
- **THEN** the row states $0 revenue and is not marked missing

#### Scenario: Protocol is absent from the source
- **WHEN** the query for a registered protocol returns no result for day D
- **THEN** the row for that protocol and day is marked missing

### Requirement: Rows are frozen
A row SHALL be created once, when its day first enters the window of a print, and SHALL NOT be changed afterwards. A later change of the underlying tables and a value that arrives late SHALL NOT alter a row.

#### Scenario: External series is revised
- **WHEN** the tables behind a query are re-indexed and the query returns a different value for a day whose row already exists
- **THEN** the row keeps its original revenue

#### Scenario: Query result arrives late
- **WHEN** a row is marked missing when it is created and the query returns a value the next day
- **THEN** the row stays marked missing

### Requirement: Daily asset price
A row SHALL convert each native amount to USD with one price per asset per day, read by the same published query: the price at the end of that UTC day from the Dune price tables, or the listed price of an asset on the price list. An asset that has no price SHALL contribute zero revenue, SHALL NOT be stated individually and SHALL be included in the row's number of assets without a price.

#### Scenario: Asset without a price
- **WHEN** a protocol earns fees in SOL and in a token that has no price for the day
- **THEN** the row's revenue is the SOL amount at the SOL price, and the row states one asset without a price

#### Scenario: Many worthless assets
- **WHEN** a protocol earns fees in SOL and in 998,000 tokens that have no price for the day
- **THEN** the row states the SOL amount and 998,000 assets without a price, and lists none of the 998,000 tokens

### Requirement: Recomputable query rows
A row SHALL be reproducible by running the query text that matches its rule version for the row's day.

#### Scenario: Third party reruns the query
- **WHEN** a third party runs the published query for the row's day
- **THEN** they obtain the row's native amounts and transaction count

### Requirement: Transaction list
For every row that is not missing the system SHALL publish a list of transaction signatures with the native amount each one contributes, counting only assets that have a price. The list SHALL be complete when the row has at most 1,000 transactions. Otherwise it SHALL hold the 100 transactions with the smallest signatures in lexicographic order. The row SHALL state whether the list is complete and SHALL state the SHA-256 hash of the list.

#### Scenario: Complete list re-adds to the row
- **WHEN** a row has 800 transactions and a third party sums the amounts in its list
- **THEN** the sum per asset equals the row's native amounts

#### Scenario: Large day publishes a sample
- **WHEN** a row has 4,000,000 transactions
- **THEN** its list holds the 100 smallest signatures and the row states that the list is a sample

#### Scenario: Transaction is checked against the chain
- **WHEN** a third party reads a listed transaction from a Solana RPC node
- **THEN** the transaction exists in the row's day and carries the listed amount

### Requirement: Transaction count
The transaction count of a row SHALL be the number of transactions that contribute to its stated native amounts. A transaction that moves only assets without a price SHALL NOT be counted.

#### Scenario: Transactions in worthless assets
- **WHEN** 100 transactions pay a fee in SOL and 5,000 transactions pay a fee only in tokens without a price
- **THEN** the row states a transaction count of 100

### Requirement: Listed price of staking tokens
An asset on the registry's price list that has no price in the Dune price tables for a day SHALL be priced at the SOL price applied to that day times the listed rate in SOL per token that is in force, in the same published query. The row SHALL state for each asset which kind of price was applied. An asset that is not on the list and has no price in the Dune price tables SHALL NOT be priced.

#### Scenario: Listed asset
- **WHEN** a protocol earns 10 units of a staking token that has no price in the Dune price tables and is on the price list at 1.14 SOL per token, and the SOL price applied to the day is $70
- **THEN** the row values the amount at $79.80 per unit, $798 in total, and states that the listed price was applied

#### Scenario: Dune has a price
- **WHEN** a listed staking token has a price in the Dune price tables for the day
- **THEN** the row uses the price from the Dune price tables

#### Scenario: Unlisted asset with trades
- **WHEN** a protocol earns fees in a token that has DEX trades, no price in the Dune price tables and is not on the price list
- **THEN** the token contributes zero revenue and is counted among the assets without a price

### Requirement: Signed row value
The revenue of a row SHALL be the value that the query yields, with its sign. A row SHALL NOT be floored at zero. The floor is applied to a protocol's sum over the window, as the sector index specifies.

#### Scenario: Payouts exceed inflows on one day
- **WHEN** the query yields -$31,943 for a protocol and day, because payouts exceeded sales
- **THEN** the row states revenue of -$31,943

### Requirement: Rejected query yields a missing row
When the query service runs the query of the rule in force and reports that it failed, or when the text of the published query does not match the rule's hash at the time the row is created, the row SHALL be marked missing. The system SHALL NOT take a value from any other source.

#### Scenario: Query fails in the service
- **WHEN** the query service reports that the execution of a protocol's query failed
- **THEN** the row is marked missing

#### Scenario: Query text was edited
- **WHEN** the text of the published query does not match the hash in the rule in force
- **THEN** the row is marked missing

### Requirement: Unreachable query service creates no row
When the query service cannot be reached, does not answer in time or answers with a server error, the system SHALL create no row for that protocol and day and SHALL report the day as incomplete with a non-zero status, so that a later run creates the row. It SHALL NOT start a second execution of a query whose first execution may have started. An operator SHALL be able to choose, for one run, that such a failure marks the row missing instead.

#### Scenario: Service unavailable during a run
- **WHEN** the query service cannot be reached for one protocol after the repeated attempts
- **THEN** no row is written for that protocol, the rows of the other protocols are kept, and the run exits with a non-zero status

#### Scenario: Later run completes the day
- **WHEN** the run is started again after the service is reachable
- **THEN** only the rows that do not exist are created and the existing rows are unchanged

#### Scenario: Operator accepts the gap
- **WHEN** an operator runs the day with the option that accepts unreachable queries as missing
- **THEN** the rows of the protocols that still cannot be queried are marked missing
