# daily-operations Specification

## Purpose

Defines what the operator's commands do for each data day after the revenue records exist: check the index file against the records, publish the daily print, settle funding and restore the project's maker quotes, and which keys these commands may use.

## Requirements

### Requirement: Index file check
The system SHALL provide a check that recomputes the index values, the window revenue and the Merkle root of a data day from the published revenue records and compares them with the index file of that day, and compares the data day the file states with the day it is stored under. The check SHALL make no network request. It SHALL succeed only when all of these are equal, and otherwise SHALL exit with a non-zero status and name what differs. It SHALL NOT change any file.

#### Scenario: File matches the records
- **WHEN** the check runs for a data day whose index file was built from the current revenue records
- **THEN** it exits with status zero and writes nothing

#### Scenario: A record changed after the index was built
- **WHEN** one revenue record in the window differs from the bytes the index file was built from
- **THEN** the check exits with a non-zero status and reports that the Merkle root differs

#### Scenario: File states another day
- **WHEN** the index file stored under one data day states a different data day
- **THEN** the check exits with a non-zero status and reports both days

#### Scenario: No index file
- **WHEN** the check runs for a data day that has no index file
- **THEN** it exits with a non-zero status

### Requirement: Print publication
The system SHALL provide a command that publishes the print of one data day from that day's index file, signed by the publisher key. The print SHALL carry the data day, the index of each sector in the fixed order of the sector set with the remaining positions zero, and the Merkle root of the file. On success the command SHALL report the transaction signature and the address of the print.

#### Scenario: Next data day
- **WHEN** the command runs for a data day later than the latest print and no guarded sector exceeds the daily move limit
- **THEN** a print for that day exists on-chain with the index values and the Merkle root of the index file, and the command reports its signature

### Requirement: Publication can be repeated
Running the publication command again for a data day that is already published with the index values and the Merkle root of the index file SHALL send no transaction and SHALL exit with status zero. If the published values or root differ from the file, the command SHALL send no transaction and SHALL exit with a non-zero status. The command SHALL refuse, with a non-zero status and no transaction, a data day that is earlier than the latest print.

#### Scenario: Day already published
- **WHEN** the command runs for the data day of the latest print
- **THEN** no transaction is sent and the command exits with status zero

#### Scenario: Day published with other values
- **WHEN** the command runs for the data day of the latest print and the index file's values or root differ from that print
- **THEN** no transaction is sent and the command exits with a non-zero status

#### Scenario: Earlier day
- **WHEN** the command runs for a data day before the latest print
- **THEN** no transaction is sent and the command exits with a non-zero status that names the latest published day

### Requirement: Daily move guard is reported before sending
Before sending, the publication command SHALL compare each guarded sector's index with its value in the latest print. If any guarded sector differs by more than the oracle's daily move limit, the command SHALL send no transaction, SHALL exit with a non-zero status and SHALL name each such sector with its previous and new value. The command SHALL NOT publish through the admin override.

#### Scenario: Guarded sector moved too far
- **WHEN** the index file moves a guarded sector by more than 30% of its value in the latest print
- **THEN** no transaction is sent, the latest print is unchanged, and the output names that sector with both values

#### Scenario: Unguarded sector moved too far
- **WHEN** only sectors that are not guarded moved by more than 30%
- **THEN** the print is published

### Requirement: Dry run
The publication command and the keeper command SHALL each accept a dry-run mode that reads the chain, reports what would be sent and whether it would be refused, and sends no transaction.

#### Scenario: Dry run of a publishable day
- **WHEN** the publication command runs in dry-run mode for a data day that would be accepted
- **THEN** it reports the data day, the index values and the Merkle root it would send, and the latest print on-chain is unchanged

### Requirement: Funding is settled in every market after a print
The keeper command SHALL send a funding settlement to every market. A market whose funding for the latest print is already settled SHALL count as done. After the command succeeds, every market SHALL have its funding settled for the latest print.

#### Scenario: First run after a print
- **WHEN** the keeper runs after a new print and no market has been touched since
- **THEN** every market has settled funding for that print

#### Scenario: Second run
- **WHEN** the keeper runs again under the same print
- **THEN** it reports every market as already settled and exits with status zero

### Requirement: Maker quotes are restored after a print
The keeper command SHALL post, for each of the project's makers in each market, a two-sided quote around the market's index in the latest print. After the command succeeds, every market SHALL have a live bid and a live ask. The command SHALL NOT mint test USDC or deposit collateral.

#### Scenario: Quotes after a print
- **WHEN** the keeper runs after a new print ended the earlier quotes
- **THEN** every market has a live bid below its index and a live ask above it

#### Scenario: A maker lacks collateral in one market
- **WHEN** a maker's quote is rejected in one market for insufficient collateral
- **THEN** the keeper still posts the quotes of the other markets and makers, names the failed market and maker, and exits with a non-zero status

### Requirement: One failure does not stop the run
A failure in one market SHALL NOT prevent the keeper from acting in the remaining markets. The keeper SHALL exit with a non-zero status if any settlement or quote failed, and SHALL list every transaction it sent.

#### Scenario: One market fails
- **WHEN** the funding settlement of one market fails and the others succeed
- **THEN** the other markets are settled and quoted, and the exit status is non-zero

### Requirement: Operator keys
The publication command SHALL sign only with the publisher key, and the keeper command only with the makers' keys. Keys SHALL be read from files in a directory that is not under version control. Neither command SHALL read, require or accept the admin key. A missing key file SHALL stop the command before any transaction with a message that names the file.

#### Scenario: Publisher key missing
- **WHEN** the publication command runs and the publisher key file does not exist
- **THEN** no transaction is sent and the message names the missing file

#### Scenario: Admin key absent
- **WHEN** both commands run on a machine that holds no admin key
- **THEN** both complete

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
