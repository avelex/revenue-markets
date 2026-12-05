# Spec Delta

## ADDED Requirements

### Requirement: Trading against an abstract execution venue
Orders SHALL fill immediately against the market's configured execution venue through an abstract venue interface that exposes a mark price and returns `(fill_price, post_mark_price)` on each fill. A buy SHALL not lower the mark price and a sell SHALL not raise it. The mark price SHALL start at the market's index at creation and SHALL change only through trades. Orders SHALL carry a limit price and SHALL be rejected if the fill price is worse than the limit.

#### Scenario: Fill within the limit
- **WHEN** a trader buys with limit 1.90 and the venue fills at 1.86
- **THEN** the order fills at 1.86

#### Scenario: Fill beyond the limit
- **WHEN** a trader buys with limit 1.85 and the venue fill price would be 1.86
- **THEN** the order is rejected and no position changes

#### Scenario: Print moves the index
- **WHEN** a new print changes the market's index and no trade happens
- **THEN** the venue mark price is unchanged

## MODIFIED Requirements

### Requirement: Market is configuration
A market SHALL be defined by a list of one or more sectors, a maximum leverage, a maintenance margin ratio, an open interest cap, venue initialization parameters, a price band, a taker fee rate and a maximum print age. Its index SHALL be the sum of the indexes of its sectors in the latest print. Adding a market SHALL NOT require a change to the program. A market SHALL be created only if every sector in its list is guarded in the oracle.

#### Scenario: Second market is switched on
- **WHEN** the admin creates a market with sectors [`LAUNCH`], maximum leverage 2 and the other parameters, and `LAUNCH` is guarded
- **THEN** traders can open positions on it without a program upgrade

#### Scenario: Composite market
- **WHEN** a market is created with sectors [`YIELD`, `MEV`] and both are guarded
- **THEN** its index is the sum of the two sector indexes

#### Scenario: Sector is not guarded
- **WHEN** the admin tries to create a market with sectors [`PREDICT`] and `PREDICT` is not guarded
- **THEN** the creation is rejected

### Requirement: Price band
An order SHALL be rejected if, after the fill, the venue mark price would be further from the index than the market's price band and further from the index than before the fill. An order that moves the mark price toward the index SHALL NOT be rejected by the band.

#### Scenario: Order pushes the price out of the band
- **WHEN** the index is 2.00, the band is 10%, the mark price is 2.15 and a buy would move it to 2.25
- **THEN** the order is rejected

#### Scenario: Order returns the price toward the index
- **WHEN** the index is 2.00, the band is 10%, the mark price is 2.30 and a sell would move it to 2.25
- **THEN** the order is not rejected by the band

### Requirement: Funding toward the index
Once per print, funding SHALL be charged on the difference between the time-weighted average mark price since the previous print and the market's index in the new print. Longs SHALL pay when the average is above the index and shorts SHALL pay when it is below. A paying position SHALL pay size times $1,000 times the difference, capped at 2% of its notional at the index.

#### Scenario: Average pool price above the index
- **WHEN** the average mark price is 1.90, the index is 1.85 and a trader holds a 10-contract long
- **THEN** the trader owes $500, which is above the cap of 2% of $18,500, so the trader pays $370

#### Scenario: Average pool price equals the index
- **WHEN** the average mark price equals the index
- **THEN** no funding is paid

#### Scenario: Price is pushed just before the print
- **WHEN** the mark price sat at 1.85 for the whole period and is moved to 1.95 one minute before the print
- **THEN** the average mark price used for funding stays close to 1.85

### Requirement: Liquidation on the index
A position SHALL be liquidatable when its equity, valued at the index and net of accrued funding, falls below the market's maintenance margin ratio times its notional at the index. The venue mark price SHALL NOT be used to decide liquidation. Anyone SHALL be able to trigger the liquidation of a liquidatable position.

#### Scenario: Index falls past maintenance
- **WHEN** the maintenance margin ratio is 5% and a print moves the index so that a long's equity is below 5% of its notional at the index
- **THEN** any account can liquidate the position

#### Scenario: Pool price drops but the index does not
- **WHEN** the mark price falls sharply and the index is unchanged
- **THEN** no position becomes liquidatable

### Requirement: Liquidation execution
A liquidation SHALL close the whole position against the market's execution venue at the venue fill price, and the price band SHALL NOT apply to it. The liquidator SHALL receive 1% of the position's notional at the index, limited to the collateral that remains after the close. Any collateral left after the reward SHALL go to the insurance fund.

#### Scenario: Liquidation with collateral left
- **WHEN** a 10-contract long is liquidated at an index of 1.00 and $400 of collateral remains after the close
- **THEN** the liquidator receives $100 and $300 goes to the insurance fund

#### Scenario: Liquidation with nothing left
- **WHEN** a position is liquidated and no collateral remains after the close
- **THEN** the liquidator receives no reward

## REMOVED Requirements

### Requirement: Trading against a virtual pool
**Reason**: Replaced by the venue-agnostic `Trading against an abstract execution venue` requirement so `perp-market` is not hard-coded to a constant-product virtual pool and can swap underlying execution venues without changing the core contract.
**Migration**: Use `Trading against an abstract execution venue` and pass venue-specific initialization parameters through the abstract `ExecutionVenue` boundary defined in `program-interface`.
