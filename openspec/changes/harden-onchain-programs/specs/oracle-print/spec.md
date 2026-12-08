# Spec Delta

## ADDED Requirements

### Requirement: Oracle initialization
The oracle configuration SHALL be created only by the upgrade authority of the oracle program, who becomes the admin authority.

#### Scenario: Another account initializes
- **WHEN** an account that is not the program's upgrade authority submits the initialization
- **THEN** the initialization is rejected

### Requirement: Data day is a finished day
The data day SHALL be given as the number of days since 1970-01-01 UTC. A print SHALL be rejected if its data day has not ended at the time of publication, for the publisher and for the admin override alike.

#### Scenario: Print for a future day
- **WHEN** the current UTC day is D and a print for D + 3650 is submitted
- **THEN** the submission is rejected

#### Scenario: Print for yesterday
- **WHEN** the current UTC day is D, the latest print is for D - 2 and a print for D - 1 is submitted
- **THEN** the submission is accepted
