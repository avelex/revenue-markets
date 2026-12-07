# sector-index Specification

## Purpose

Turns daily revenue rows into sector indexes: each sector's share of the revenue of all registered protocols, the measured fact that perpetual markets settle funding and liquidations on.

## Requirements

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

### Requirement: Data lag
The index computed on calendar day T SHALL use data day D = T - 2.

#### Scenario: Print on December 3
- **WHEN** the index is computed on December 3
- **THEN** its window is the 14 days ending on December 1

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

### Requirement: Latest data day pointer
The system SHALL publish, next to the index files, one pointer file that names the data day whose daily index the pages show. The pointer SHALL be moved only to a data day whose index file exists and equals what the revenue records give, and SHALL NOT be moved to a day earlier than the one it names. Moving the pointer SHALL NOT change any index file or revenue record.

#### Scenario: Pointer moved to a later day
- **WHEN** the pointer names 2026-11-30 and it is moved to 2026-12-01, whose index file equals the records
- **THEN** the pointer names 2026-12-01 and no other file changed

#### Scenario: Day without a valid index file
- **WHEN** the pointer is moved to a day that has no index file, or whose index file differs from the records
- **THEN** the pointer is unchanged and the command exits with a non-zero status

#### Scenario: Earlier day
- **WHEN** the pointer names 2026-12-01 and it is moved to 2026-11-30
- **THEN** the pointer is unchanged and the command exits with a non-zero status

#### Scenario: Same day
- **WHEN** the pointer is moved to the day it already names
- **THEN** the pointer is unchanged and the command exits with status zero
