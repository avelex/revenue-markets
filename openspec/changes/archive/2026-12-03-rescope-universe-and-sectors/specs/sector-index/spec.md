# Spec Delta

## MODIFIED Requirements

### Requirement: Sector index formula
The window revenue of a protocol for data day D SHALL be the sum of its rows over the 14 days ending on D, or zero if that sum is negative. The index of a sector for data day D SHALL be the window revenue of its protocols divided by the window revenue of all registered protocols. The index is expressed in percentage points, where 100 is all revenue.

#### Scenario: Sector earns a third of revenue
- **WHEN** over the 14 days ending on D a sector earns $10M and all protocols earn $30M
- **THEN** the sector index for D is 33.33

#### Scenario: Protocol with one negative day
- **WHEN** a protocol's rows in the window sum to $1,841,000 and one of them is -$31,943
- **THEN** its window revenue is $1,841,000, with the negative day included in the sum

#### Scenario: Protocol negative over the window
- **WHEN** a protocol's rows in the window sum to -$40,000
- **THEN** its window revenue is zero, in its sector and in the total

### Requirement: Published precision
A sector index SHALL be published as a whole number of millionths of total revenue, so that one unit is 0.0001 percentage points. The published values of all sectors for the same data day SHALL sum to exactly 1,000,000. Rounding SHALL use the largest-remainder method, with ties broken in the fixed order of the sector set.

#### Scenario: Full sector set
- **WHEN** the indexes of all eleven sectors are computed for data day D
- **THEN** their published values sum to exactly 1,000,000

#### Scenario: Three equal sectors
- **WHEN** three sectors each earn exactly one third of revenue and the other sectors earn nothing
- **THEN** the first of the three in sector order is published as 333,334 and the other two as 333,333

## ADDED Requirements

### Requirement: Composite sector index
A composite index over a list of sectors SHALL be the sum of the published indexes of those sectors for the same data day.

#### Scenario: Yield plus MEV
- **WHEN** `YIELD` is 2.02 and `MEV` is 0.52
- **THEN** the composite index over `YIELD` and `MEV` is 2.54

### Requirement: Weekly move statistic
For each data day and each sector the system SHALL compute the largest absolute relative change of the sector index between any two data days that are 7 days apart within the 365 data days ending on that day. A sector whose index was zero on any day of that period, or that has fewer than 365 data days of history, SHALL have no statistic. The statistic SHALL be published with the rows of the print.

#### Scenario: Sector with a calm year
- **WHEN** over the last 365 data days the largest 7-day rise of a sector index is 15% and the largest 7-day fall is 12%
- **THEN** the weekly move statistic of that sector is 15%

#### Scenario: Sector that started from zero
- **WHEN** a sector index was zero for part of the last 365 data days
- **THEN** the sector has no weekly move statistic

### Requirement: Provisional history
For the weekly move statistic, data days for which the system has no rows of its own SHALL be taken from an external daily revenue series for the same registered protocols. A statistic that uses any such day SHALL be marked provisional. The external series SHALL NOT be used for any index value in a print.

#### Scenario: History before the first own row
- **WHEN** the system has rows of its own for 30 data days and the other 335 days come from an external series
- **THEN** the statistic is computed over all 365 days and is marked provisional

#### Scenario: A year of own rows exists
- **WHEN** the system has rows of its own for all 365 data days
- **THEN** the statistic uses no external series and is not marked provisional

## REMOVED Requirements

### Requirement: Composite index
**Reason**: Its only scenario is defined on the sectors `STAKING` and `LENDING`, which no longer exist. The behaviour is unchanged.
**Migration**: Use `Composite sector index`, which states the same rule with an example on current sectors.

### Requirement: Coverage by source tier
**Reason**: There is one source. Every row comes from the query of the protocol's rule, so there are no tiers to report.
**Migration**: None. Consumers that read the coverage figure stop reading it.
