# Spec Delta

## REMOVED Requirements

### Requirement: Failed query yields a missing row
**Reason**: It treats a query service that cannot be reached like a query the service rejected. Since a row is never rewritten, a network error at the moment of the run would mark a day's row missing for good.
**Migration**: Replaced by "Rejected query yields a missing row" and "Unreachable query service creates no row". Rows that already exist are not affected; none of the published rows is marked missing.

## ADDED Requirements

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
