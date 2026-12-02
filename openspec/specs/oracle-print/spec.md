# oracle-print Specification

## Purpose

Publishes the sector indexes on-chain once per day, together with a commitment to the revenue rows behind them, so that markets can settle on the print and anyone can check how it was computed.

## Requirements

### Requirement: Daily print content
A print SHALL state its data day, the published index of every sector, a Merkle root over all revenue rows of the 14-day window, and the overall fraction of window revenue from each source tier. Revenue rows and transaction lists SHALL NOT be stored on-chain.

#### Scenario: Program reads a sector index
- **WHEN** another on-chain program reads the latest print
- **THEN** it obtains the data day and the index of each sector

### Requirement: One immutable print per data day
There SHALL be at most one print per data day. A published print SHALL NOT be changed or removed. Prints SHALL be published in increasing order of data day. A data day MAY be skipped, and a skipped data day SHALL NOT be published later.

#### Scenario: Second print for the same day
- **WHEN** a print for data day D exists and another print for D is submitted
- **THEN** the submission is rejected

#### Scenario: Print for an earlier day
- **WHEN** the latest print is for data day D and a print for D - 1 is submitted
- **THEN** the submission is rejected

#### Scenario: Data day is skipped
- **WHEN** the latest print is for data day D and a print for D + 2 is submitted
- **THEN** the submission is accepted and no print for D + 1 can be published afterwards

### Requirement: Publisher authority
Only the configured publisher authority SHALL be able to publish a print. The publisher authority and the admin authority SHALL be different keys.

#### Scenario: Unauthorized publisher
- **WHEN** an account other than the publisher authority submits a print
- **THEN** the submission is rejected

#### Scenario: Same key for both roles
- **WHEN** the configuration would set the publisher authority and the admin authority to the same key
- **THEN** the configuration is rejected

### Requirement: Index sanity check
The oracle SHALL reject a print whose sector indexes do not sum to exactly 1,000,000.

#### Scenario: Indexes sum to 970,000
- **WHEN** a submitted print has sector indexes that sum to 970,000
- **THEN** the submission is rejected

### Requirement: Daily move guard
The oracle SHALL reject a print from the publisher in which any sector index differs from its value in the previous print by more than 30% of that previous value. A sector that moves from zero to a non-zero value SHALL count as exceeding the limit. Only the admin authority SHALL be able to publish such a print, through an explicit override. The first print SHALL be exempt.

#### Scenario: Sector jumps by 36%
- **WHEN** the previous print has `STAKING` at 18,400 and the publisher submits a print with `STAKING` at 25,000
- **THEN** the submission is rejected

#### Scenario: Admin confirms a large move
- **WHEN** the admin authority submits the same print through the override
- **THEN** the print is published

### Requirement: Rows are public and match the root
For every print, the full set of revenue rows of its window and the transaction list of every `dune` row SHALL be published in the project's public repository under a path named by the data day. Each leaf of the Merkle tree SHALL be one revenue row. The root computed over the published rows SHALL equal the root in the print.

#### Scenario: Third party recomputes the aggregate
- **WHEN** a third party downloads the rows of a print, recomputes the Merkle root and recomputes the sector indexes
- **THEN** both match the values in the print

#### Scenario: Proof for a single row
- **WHEN** a third party holds one row and its Merkle proof
- **THEN** they can verify that the row is included under the root in the print

#### Scenario: Transaction list matches its row
- **WHEN** a third party hashes the published transaction list of a `dune` row
- **THEN** the hash equals the transaction list hash stated in that row

### Requirement: Print age is readable
A consumer SHALL be able to determine when the latest print was published, so that it can refuse to act on a stale print.

#### Scenario: No print for three days
- **WHEN** the latest print was published three days ago
- **THEN** a consuming program can read that age and treat the print as stale
