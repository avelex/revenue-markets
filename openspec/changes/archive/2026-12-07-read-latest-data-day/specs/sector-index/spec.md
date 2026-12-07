# Spec Delta

## ADDED Requirements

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
