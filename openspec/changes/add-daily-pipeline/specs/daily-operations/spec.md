# Spec Delta

## ADDED Requirements

### Requirement: Daily run sequence
The system SHALL provide one command that brings a data day from chain data to the page in this order: revenue records, index file, index file check, publication of the day's files, print publication, pointer to the latest data day, publication of the pointer, funding settlement and maker quotes. A step SHALL start only after the step before it succeeded.

#### Scenario: One data day
- **WHEN** the run handles a data day and every step succeeds
- **THEN** the day's records and index file are published, a print for that day is on-chain, the pointer names that day, every market is settled and quoted, in that order

#### Scenario: Files are public before the print
- **WHEN** the print of a data day is published
- **THEN** the revenue records and the index file of that day were published before it

#### Scenario: Pointer follows the print
- **WHEN** the print publication of a data day fails
- **THEN** the pointer still names the previous data day

### Requirement: The run catches up in order
A run SHALL handle every data day after the one the pointer names, up to the data day two days before the current UTC day, oldest first. It SHALL NOT handle a later day before an earlier one is finished. A manual start MAY name the first day to handle, which skips the days before it.

#### Scenario: Two days behind
- **WHEN** the pointer names 2026-12-01 and the run starts on 2026-12-05
- **THEN** it handles 2026-12-02 and then 2026-12-03

#### Scenario: Nothing to do
- **WHEN** the pointer names the data day two days before the current UTC day
- **THEN** the run sends nothing, changes no file and exits with status zero

#### Scenario: Starting day given
- **WHEN** a manual start names 2026-12-03 while the pointer names 2026-12-01
- **THEN** the run handles 2026-12-03 first and does not handle 2026-12-02

### Requirement: The run stops at the first failure
When a step fails, the run SHALL stop, SHALL exit with a non-zero status that names the data day and the step, and SHALL leave the result of every earlier step in place. Starting the run again SHALL continue with the step that failed, without repeating a publication that already happened and without spending query credits on records that exist.

#### Scenario: Guard refusal
- **WHEN** the print publication of a data day is refused by the daily move guard
- **THEN** the run stops, the day's files stay published, the pointer and the later days are untouched, and the exit status is non-zero

#### Scenario: No index for a day
- **WHEN** the missing records of a data day exceed the tolerance and no index is computed
- **THEN** the run stops at that day and handles no later day until a start names a later first day

#### Scenario: Second start after a failure
- **WHEN** the run is started again after the print of a day was published but the pointer step failed
- **THEN** the print publication reports the day as already published and the run continues with the pointer

### Requirement: Limits of a run
A run SHALL handle at most three data days. Before a data day it SHALL read the query credits used in the billing period and SHALL stop with a non-zero status when they exceed the configured cap.

#### Scenario: Five days behind
- **WHEN** five data days are due
- **THEN** the run handles the three oldest and exits with status zero

#### Scenario: Credit cap reached
- **WHEN** the credits used exceed the cap before a data day
- **THEN** no query is run for that day and the exit status is non-zero

### Requirement: Dry run of the daily run
In dry-run mode the daily run SHALL list the data days it would handle and the steps of each, SHALL run no query, SHALL send no transaction and SHALL change no file.

#### Scenario: Dry run with two days due
- **WHEN** the run starts in dry-run mode with two data days due
- **THEN** it lists both days with their steps and the working tree and the chain are unchanged

### Requirement: Scheduled run
The daily run SHALL be started once a day by a schedule and SHALL be startable by hand with the dry-run and first-day options. Two runs SHALL NOT execute at the same time. A run that exits with a non-zero status SHALL be reported as a failed run to the repository's owner.

#### Scenario: Overlapping start
- **WHEN** a run is started by hand while the scheduled run is executing
- **THEN** the second run waits for the first to finish

### Requirement: Secrets of the scheduled run
The scheduled run SHALL take the query service key and the publisher and maker keys from the repository's secret store, SHALL keep the key files outside the checked-out repository, and SHALL NOT write a secret to a log or a commit. The admin key SHALL NOT be stored where the scheduled run can read it.

#### Scenario: Commit made by the run
- **WHEN** the run commits a data day
- **THEN** the commit holds only files under `data/`
