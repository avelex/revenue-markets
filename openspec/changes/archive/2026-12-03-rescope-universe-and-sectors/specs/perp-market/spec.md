# Spec Delta

## MODIFIED Requirements

### Requirement: Market is configuration
A market SHALL be defined by a list of one or more sectors, a maximum leverage, a maintenance margin ratio, an open interest cap, a virtual pool depth, a price band, a taker fee rate and a maximum print age. Its index SHALL be the sum of the indexes of its sectors in the latest print. Adding a market SHALL NOT require a change to the program. A market SHALL be created only if every sector in its list is guarded in the oracle.

#### Scenario: Second market is switched on
- **WHEN** the admin creates a market with sectors [`LAUNCH`], maximum leverage 2 and the other parameters, and `LAUNCH` is guarded
- **THEN** traders can open positions on it without a program upgrade

#### Scenario: Composite market
- **WHEN** a market is created with sectors [`YIELD`, `MEV`] and both are guarded
- **THEN** its index is the sum of the two sector indexes

#### Scenario: Sector is not guarded
- **WHEN** the admin tries to create a market with sectors [`PREDICT`] and `PREDICT` is not guarded
- **THEN** the creation is rejected

### Requirement: Stale print guard
When the latest print is older than the market's maximum print age, the market SHALL reject orders that open or increase a position and SHALL reject collateral withdrawals. It SHALL still accept orders that reduce or close a position, and liquidations SHALL still be possible. Withdrawals SHALL be accepted again once a print within the maximum age exists.

#### Scenario: Oracle stops publishing
- **WHEN** the latest print is older than the maximum age and a trader submits an order that increases their position
- **THEN** the order is rejected

#### Scenario: Closing during a stale print
- **WHEN** the latest print is older than the maximum age and a trader closes their position
- **THEN** the order is accepted

#### Scenario: Withdrawal during a stale print
- **WHEN** the latest print is older than the maximum age and a trader requests a collateral withdrawal
- **THEN** the withdrawal is rejected

#### Scenario: Withdrawal after a fresh print
- **WHEN** a new print is published and the same trader requests the withdrawal again
- **THEN** the withdrawal is accepted within the withdrawal limit

## ADDED Requirements

### Requirement: Listing rule
A market with maximum leverage L SHALL be created only if every sector in its list has a weekly move statistic and the weekly move statistic of the market's index, multiplied by L, is below 95%. A sector that fails this rule for every leverage SHALL have no perpetual market. This rule is applied by the admin before creation and is not checked by the program.

#### Scenario: Calm sector at 2x
- **WHEN** the weekly move statistic of `LAUNCH` is 15% and a market on `LAUNCH` with maximum leverage 2 is proposed
- **THEN** the market passes the listing rule, because 30% is below 95%

#### Scenario: Sector that passes only at 1x
- **WHEN** the weekly move statistic of `YIELD` is 57%
- **THEN** a market on `YIELD` passes at maximum leverage 1 and fails at maximum leverage 2

#### Scenario: Sector too volatile for any market
- **WHEN** the weekly move statistic of `DEPIN` is 104%
- **THEN** no perpetual market on `DEPIN` is created

#### Scenario: Sector without a statistic
- **WHEN** `PREDICT` has no weekly move statistic
- **THEN** no perpetual market on `PREDICT` is created
