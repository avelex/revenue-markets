# Spec Delta

## ADDED Requirements

### Requirement: A later rule starts on a day without a row
A rule that is added to a protocol which already has one SHALL have an effective-from day for which no revenue row of that protocol exists. The registry SHALL keep every earlier rule of the protocol, and the query of an earlier rule SHALL stay published, so that the rows of earlier days remain reproducible.

#### Scenario: Rule added for the next day to be built
- **WHEN** rows of a protocol exist up to 2026-12-06 and a rule with effective-from 2026-12-07 is added
- **THEN** the rule is registered, the rows up to 2026-12-06 name the earlier rule, and the row of 2026-12-07 is built with the new one

#### Scenario: Effective-from day already has a row
- **WHEN** a rule with effective-from 2026-12-03 is added and the protocol has a row for 2026-12-03
- **THEN** the rule is rejected and the registry is unchanged

#### Scenario: Earlier rule after the addition
- **WHEN** a second rule has been registered for a protocol
- **THEN** the registry still lists the first rule with its query identifier and hash, and the published text of that query still matches the hash
