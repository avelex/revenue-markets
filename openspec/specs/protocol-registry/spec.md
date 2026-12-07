# protocol-registry Specification

## Purpose

Defines which protocols make up the Solana revenue universe, which sector each one belongs to, and which published query defines a protocol's revenue, so that every revenue row and every index value traces back to a public rule.

## Requirements

### Requirement: Fixed sector set
The registry SHALL define the sectors `LAUNCH`, `APPS`, `DEX`, `PERPS`, `CARDS`, `MINING`, `YIELD`, `DEPIN`, `PREDICT`, `PRIVACY` and `MEV`. Every protocol in the revenue universe SHALL belong to exactly one sector. A protocol without a sector SHALL NOT be registered.

#### Scenario: Protocol has an explicit sector
- **WHEN** a protocol is registered with sector `LAUNCH`
- **THEN** all of its revenue counts toward `LAUNCH` and toward no other sector

#### Scenario: Protocol has no explicit sector
- **WHEN** a registration is submitted for a protocol without a sector
- **THEN** the registration is rejected and the protocol contributes to no index

#### Scenario: Staking and lending protocols share a sector
- **WHEN** a liquid staking protocol and a lending protocol are registered
- **THEN** both belong to `YIELD`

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
Each registered protocol SHALL have one or more revenue rules. A rule SHALL consist of a query identifier, the SHA-256 hash of the query text and an effective-from day. The hash SHALL be the version identifier of the rule. The rule in force for a day SHALL be the one with the latest effective-from day that is not after that day. A protocol without a rule SHALL NOT be registered.

#### Scenario: Fee accounts rotate
- **WHEN** a protocol adds a fee account on day D and a rule with a new query text and effective-from D is registered
- **THEN** rows for days before D use the previous rule and rows from D onward use the new rule

#### Scenario: Query text is edited without a new rule
- **WHEN** the text of a published query no longer matches the hash in the rule in force
- **THEN** no value is accepted from that query

#### Scenario: Protocol has no rule
- **WHEN** a registration is submitted for a protocol without a revenue rule
- **THEN** the registration is rejected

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

### Requirement: Public registry
The registry content, including every rule and the full text of every query, SHALL be publicly readable so that a third party can rerun the query behind a revenue row.

#### Scenario: Third party reads a rule
- **WHEN** a third party looks up a protocol and a day
- **THEN** they obtain the sector, the rule in force for that day and the query text that matches the rule's hash

### Requirement: Revenue from chain data only
A protocol SHALL be registered only if its revenue can be computed from public chain data. A protocol whose only revenue source is a figure reported by a protocol or third-party API SHALL NOT be registered. Each entry SHALL state the public source that shows how the revenue is computed.

#### Scenario: Revenue comes from program events
- **WHEN** a protocol's revenue is the fee field of its decoded program events
- **THEN** the protocol can be registered

#### Scenario: Revenue comes from an API
- **WHEN** the only source of a protocol's revenue is a daily figure returned by the protocol's own API
- **THEN** the protocol is not registered and contributes to no index

### Requirement: Rule query reads chain tables only
The query of a revenue rule SHALL read only raw chain tables, decoded program tables and Spellbook tables of the query platform. A query that reads a table uploaded or maintained by a protocol or another user SHALL NOT be accepted as a rule.

#### Scenario: Query over decoded events
- **WHEN** a rule's query reads decoded program events and the price tables
- **THEN** the rule is accepted

#### Scenario: Query over a protocol-uploaded table
- **WHEN** a rule's query reads a table that the protocol itself uploads
- **THEN** the rule is rejected

### Requirement: Price list
The registry SHALL hold a public list of staking token mints that are priced from the SOL price when the price tables have no price for them. Each entry SHALL state the mint, its decimals, the rate in SOL per token, an effective-from day, and a stake pool deposit transaction from which the rate follows. The rate in force for a day SHALL be that of the entry with the latest effective-from day that is not after that day. An entry without an effective-from day SHALL be rejected. An asset SHALL NOT be added to the list automatically.

#### Scenario: Staking token is added
- **WHEN** a staking token is added to the list with effective-from day D
- **THEN** rows from D onward price it from the list and rows before D are unchanged

#### Scenario: Rate is updated
- **WHEN** a second entry for the same mint is added with a later effective-from day E
- **THEN** rows before E use the first rate and rows from E onward use the second

#### Scenario: Token is not listed
- **WHEN** a staking token has no price in the price tables and is not on the list
- **THEN** it is not priced

### Requirement: Stable protocol key
The registry SHALL identify each protocol by its DefiLlama id. The display name of a protocol SHALL NOT be used to match revenue to a protocol.

#### Scenario: Protocol is renamed
- **WHEN** a registered protocol changes its name and keeps its id
- **THEN** its rows still belong to the same registry entry
