# oracle-print Specification

## Purpose

Publishes the sector indexes on-chain once per day, together with a commitment to the revenue rows behind them, so that markets can settle on the print and anyone can check how it was computed.

## Requirements

### Requirement: Daily print content
A print SHALL state its data day, the published index of every sector and a Merkle root over all revenue rows of the 14-day window. A print SHALL have room for 32 sector values in the fixed order of the sector set; positions beyond the defined sectors SHALL be zero. Revenue rows and transaction lists SHALL NOT be stored on-chain.

#### Scenario: Program reads a sector index
- **WHEN** another on-chain program reads the latest print
- **THEN** it obtains the data day and the index of each sector

#### Scenario: Unused positions
- **WHEN** a print is published while eleven sectors are defined
- **THEN** positions 12 to 32 of the print are zero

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
The oracle SHALL reject a print from the publisher in which the index of any guarded sector differs from its value in the previous print by more than 30% of that previous value. A guarded sector that moves from zero to a non-zero value SHALL count as exceeding the limit. Sectors that are not guarded SHALL NOT be checked. Only the admin authority SHALL be able to publish a print that exceeds the limit, through an explicit override. The first print SHALL be exempt.

#### Scenario: Sector jumps by 36%
- **WHEN** `LAUNCH` is guarded, the previous print has `LAUNCH` at 377,300 and the publisher submits a print with `LAUNCH` at 513,000
- **THEN** the submission is rejected

#### Scenario: Admin confirms a large move
- **WHEN** the admin authority submits the same print through the override
- **THEN** the print is published

#### Scenario: Unguarded sector doubles
- **WHEN** `PREDICT` is not guarded, the previous print has `PREDICT` at 2,700 and the publisher submits a print with `PREDICT` at 5,900
- **THEN** the submission is accepted

### Requirement: Rows are public and match the root
For every print, the full set of revenue rows of its window and the transaction list of every row that is not missing SHALL be published in the project's public repository under a path named by the data day. Each leaf of the Merkle tree SHALL be one revenue row. The root computed over the published rows SHALL equal the root in the print.

#### Scenario: Third party recomputes the aggregate
- **WHEN** a third party downloads the rows of a print, recomputes the Merkle root and recomputes the sector indexes
- **THEN** both match the values in the print

#### Scenario: Proof for a single row
- **WHEN** a third party holds one row and its Merkle proof
- **THEN** they can verify that the row is included under the root in the print

#### Scenario: Transaction list matches its row
- **WHEN** a third party hashes the published transaction list of a row
- **THEN** the hash equals the transaction list hash stated in that row

### Requirement: Print age is readable
A consumer SHALL be able to determine when the latest print was published, so that it can refuse to act on a stale print.

#### Scenario: No print for three days
- **WHEN** the latest print was published three days ago
- **THEN** a consuming program can read that age and treat the print as stale

### Requirement: Guarded sectors
The oracle configuration SHALL hold, for each sector, whether the sector is guarded. Only the admin authority SHALL be able to change it. A consumer SHALL be able to read whether a sector is guarded.

#### Scenario: Admin guards a sector
- **WHEN** the admin authority marks `APPS` as guarded
- **THEN** the daily move guard checks `APPS` from the next print onward

#### Scenario: Publisher tries to change the flag
- **WHEN** the publisher authority tries to mark a sector as guarded or not guarded
- **THEN** the request is rejected

### Requirement: Merkle tree construction
The tree SHALL be a flat binary tree with SHA-256. A leaf SHALL be the hash of the byte 0x00 followed by the bytes of one row as published, which include the row's sector. An inner node SHALL be the hash of the byte 0x01 followed by its left and right children. Leaves SHALL be ordered by day and then by protocol id compared as byte strings. A node without a sibling SHALL be carried up unchanged.

#### Scenario: Two rows
- **WHEN** the window holds exactly two rows A and B in that order
- **THEN** the root is SHA-256 of 0x01 followed by the leaf of A and the leaf of B

#### Scenario: Odd number of rows
- **WHEN** a level of the tree has three nodes
- **THEN** the third node is carried up unchanged and is not paired with a copy of itself

#### Scenario: Sector of a row is changed
- **WHEN** a published row is altered to state a different sector
- **THEN** its leaf changes and the recomputed root no longer equals the root in the print
