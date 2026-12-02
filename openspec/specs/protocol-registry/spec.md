# protocol-registry Specification

## Purpose

Defines which protocols make up the Solana revenue universe, which sector each one belongs to, and which published query defines a protocol's revenue, so that every revenue row and every index value traces back to a public rule.

## Requirements

### Requirement: Fixed sector set
The registry SHALL define the sectors `LAUNCH`, `APPS`, `DEX`, `PERPS`, `CARDS`, `MINING`, `STAKING`, `LENDING` and `OTHER`. Every protocol in the revenue universe SHALL belong to exactly one sector.

#### Scenario: Protocol has an explicit sector
- **WHEN** a protocol is registered with sector `LAUNCH`
- **THEN** all of its revenue counts toward `LAUNCH` and toward no other sector

#### Scenario: Protocol has no explicit sector
- **WHEN** a protocol in the revenue universe has no explicit sector assignment
- **THEN** its revenue counts toward `OTHER`

### Requirement: Revenue universe
The registry SHALL list every Solana protocol whose revenue enters the total used as the denominator of sector shares. A protocol absent from the registry SHALL NOT contribute to any index.

#### Scenario: Unregistered protocol is ignored
- **WHEN** a revenue figure exists for a protocol that is not in the registry
- **THEN** that figure is excluded from every sector total and from the overall total

### Requirement: Universe changes are not retroactive
Each protocol entry SHALL carry an effective-from day. Revenue of a protocol for days before its effective-from day SHALL NOT be counted. A protocol SHALL NOT be added to the universe automatically.

#### Scenario: Protocol added after launch
- **WHEN** a protocol is added to the registry on December 5 with effective-from December 5
- **THEN** it has revenue rows from December 5 onward and none for earlier days

#### Scenario: New protocol appears in the external source
- **WHEN** the external source starts to report a protocol that is not in the registry
- **THEN** the protocol does not contribute to any index until it is added to the registry

### Requirement: Revenue rule is a published query
Each protocol that has a `dune` source SHALL have one or more revenue rules. A rule SHALL consist of a query identifier, the SHA-256 hash of the query text and an effective-from day. The hash SHALL be the version identifier of the rule. The rule in force for a day SHALL be the one with the latest effective-from day that is not after that day.

#### Scenario: Fee accounts rotate
- **WHEN** a protocol adds a fee account on day D and a rule with a new query text and effective-from D is registered
- **THEN** rows for days before D use the previous rule and rows from D onward use the new rule

#### Scenario: Query text is edited without a new rule
- **WHEN** the text of a published query no longer matches the hash in the rule in force
- **THEN** no `dune` value is accepted from that query

### Requirement: Public registry
The registry content, including every rule and the full text of every query, SHALL be publicly readable so that a third party can rerun the query behind a revenue row.

#### Scenario: Third party reads a rule
- **WHEN** a third party looks up a protocol and a day
- **THEN** they obtain the sector, the rule in force for that day and the query text that matches the rule's hash
