# sector-index Specification

## Purpose

Turns daily revenue rows into sector indexes: each sector's share of total Solana protocol revenue, the measured fact that perpetual markets settle funding and liquidations on.

## Requirements

### Requirement: Sector index formula
The index of a sector for data day D SHALL be the sector's revenue summed over the 14 days ending on D, divided by the revenue of all registered protocols summed over the same 14 days. The index is expressed in percentage points, where 100 is all revenue.

#### Scenario: Sector earns a third of revenue
- **WHEN** over the 14 days ending on D a sector earns $10M and all protocols earn $30M
- **THEN** the sector index for D is 33.33

### Requirement: Published precision
A sector index SHALL be published as a whole number of millionths of total revenue, so that one unit is 0.0001 percentage points. The published values of all sectors, including `OTHER`, for the same data day SHALL sum to exactly 1,000,000. Rounding SHALL use the largest-remainder method, with ties broken in the fixed order of the sector set.

#### Scenario: Full sector set
- **WHEN** the indexes of all nine sectors are computed for data day D
- **THEN** their published values sum to exactly 1,000,000

#### Scenario: Three equal sectors
- **WHEN** three sectors each earn exactly one third of revenue and the other sectors earn nothing
- **THEN** the first of the three in sector order is published as 333,334 and the other two as 333,333

### Requirement: Data lag
The index computed on calendar day T SHALL use data day D = T - 2.

#### Scenario: Print on December 3
- **WHEN** the index is computed on December 3
- **THEN** its window is the 14 days ending on December 1

### Requirement: Composite index
A composite index over a list of sectors SHALL be the sum of the published indexes of those sectors for the same data day.

#### Scenario: Staking plus lending
- **WHEN** `STAKING` is 1.84 and `LENDING` is 1.36
- **THEN** the composite index over `STAKING` and `LENDING` is 3.20

### Requirement: Missing rows within tolerance
When the window for data day D holds missing rows, the system SHALL measure the share of revenue that the protocols with missing rows earned in the window of the previous print. If that share is below 1%, the system SHALL compute the indexes with each missing row counted as zero revenue and flagged. For the first print the share SHALL be measured in the current window.

#### Scenario: Small protocol has a missing row
- **WHEN** the protocols with missing rows earned 0.4% of the revenue in the previous print's window
- **THEN** the indexes for D are computed and the missing rows count as zero and are flagged

### Requirement: No index beyond the tolerance
If the protocols with missing rows earned 1% or more of the revenue in the window of the previous print, the system SHALL NOT compute any index for that data day.

#### Scenario: Large protocol has a missing row
- **WHEN** a protocol that earned 5% of the revenue in the previous print's window has a missing row inside the window for D
- **THEN** no sector index is computed for D

### Requirement: Coverage by source tier
For each data day the system SHALL compute, overall and per sector, the fraction of window revenue that comes from rows of each source tier.

#### Scenario: Mostly query-backed sector
- **WHEN** 93% of a sector's window revenue comes from `dune` rows and 7% from `defillama` rows
- **THEN** the sector's coverage is 93% `dune` and 7% `defillama`
