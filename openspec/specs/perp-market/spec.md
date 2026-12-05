# perp-market Specification

## Purpose

Lets traders go long or short a sector index with USDC margin. The pool price carries the traders' expectation, the oracle print carries the measured fact, and funding moves money from the side that is wrong about the index to the side that is right.

## Requirements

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

### Requirement: Market parameters after creation
The sector list of a market SHALL NOT change after the market is created. Only the admin authority SHALL be able to change the other parameters of a market.

#### Scenario: Admin lowers the open interest cap
- **WHEN** the admin authority sets a lower open interest cap on an existing market
- **THEN** the new cap applies to orders submitted afterwards

#### Scenario: Attempt to change the sectors
- **WHEN** anyone tries to change the sector list of an existing market
- **THEN** the change is rejected

### Requirement: Contract size
One contract SHALL be worth $1,000 per 1 percentage point of index. The minimum position size SHALL be 0.01 contracts. Notional SHALL be size times $1,000 times price.

#### Scenario: Notional of a position
- **WHEN** a trader buys 10 contracts at a price of 1.85
- **THEN** the notional is $18,500

#### Scenario: Position below the minimum lot
- **WHEN** a trader submits an order for 0.001 contracts
- **THEN** the order is rejected

### Requirement: Isolated USDC margin
Margin SHALL be held in USDC, separately for each trader in each market. Collateral in one market SHALL NOT cover a position in another market. A trader SHALL be able to deposit collateral at any time.

#### Scenario: Loss in one market
- **WHEN** a trader's position in one market is liquidated
- **THEN** the trader's collateral in every other market is unchanged

### Requirement: Withdrawal limit
A trader SHALL be able to withdraw collateral down to the initial margin of their open position, after any unrealized loss valued at the index is deducted. Unrealized profit SHALL NOT be withdrawable.

#### Scenario: Withdrawal with an unrealized loss
- **WHEN** a trader has $12,000 of collateral, a 10-contract long entered at 1.85 on a 2x market, and the index is 1.80
- **THEN** the trader can withdraw at most $2,250

#### Scenario: Withdrawal with an unrealized profit
- **WHEN** the same trader's index is 2.00
- **THEN** the trader can withdraw at most $2,750

### Requirement: Single net position
A trader SHALL hold at most one net position per market. An order that increases the position SHALL set the entry price to the size-weighted average. An order that reduces the position SHALL realize profit or loss on the reduced part. An order that would change the side of the position SHALL be rejected.

#### Scenario: Position is increased
- **WHEN** a trader holding a 10-contract long entered at 1.80 buys 10 contracts at 2.00
- **THEN** the trader holds a 20-contract long with an entry price of 1.90

#### Scenario: Order would flip the position
- **WHEN** a trader holding a 10-contract long submits a sell of 15 contracts
- **THEN** the order is rejected

### Requirement: Initial margin
Opening or increasing a position SHALL require collateral of at least the notional at the fill price divided by the market's maximum leverage.

#### Scenario: 2x market
- **WHEN** a trader opens $18,500 notional on a market with maximum leverage 2
- **THEN** at least $9,250 of collateral is required

#### Scenario: 1x market
- **WHEN** a trader opens $10,000 notional on a market with maximum leverage 1
- **THEN** at least $10,000 of collateral is required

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

### Requirement: Price band
An order SHALL be rejected if, after the fill, the venue mark price would be further from the index than the market's price band and further from the index than before the fill. An order that moves the mark price toward the index SHALL NOT be rejected by the band.

#### Scenario: Order pushes the price out of the band
- **WHEN** the index is 2.00, the band is 10%, the mark price is 2.15 and a buy would move it to 2.25
- **THEN** the order is rejected

#### Scenario: Order returns the price toward the index
- **WHEN** the index is 2.00, the band is 10%, the mark price is 2.30 and a sell would move it to 2.25
- **THEN** the order is not rejected by the band

### Requirement: Taker fee
Every fill SHALL pay a fee equal to the market's taker fee rate times the notional at the fill price. The fee SHALL go to the market's insurance fund.

#### Scenario: Fee on a fill
- **WHEN** a trader fills $18,500 notional on a market with a taker fee rate of 0.10%
- **THEN** $18.50 goes from the trader's collateral to the insurance fund

### Requirement: Profit and loss
Realized profit or loss on closing SHALL be size times $1,000 times the difference between exit price and entry price, positive for a long when the exit is higher and for a short when it is lower, before funding and fees.

#### Scenario: Long closes higher
- **WHEN** a trader closes a 10-contract long entered at 1.85 with an exit price of 2.50
- **THEN** the realized profit is $6,500 before funding and fees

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

### Requirement: Funding is paid between traders
The receiving side SHALL receive the same amount per contract that the paying side pays, reduced in proportion when the paying side holds less open interest than the receiving side. Funding paid and not distributed SHALL go to the insurance fund. The insurance fund SHALL NOT pay funding.

#### Scenario: More payers than receivers
- **WHEN** longs hold 30 contracts and pay $37 per contract, and shorts hold 10 contracts
- **THEN** shorts receive $370 in total and $740 goes to the insurance fund

#### Scenario: Fewer payers than receivers
- **WHEN** longs hold 10 contracts and pay $37 per contract, and shorts hold 30 contracts
- **THEN** shorts receive $370 in total, which is $12.33 per contract, and the insurance fund pays nothing

#### Scenario: Nobody on the paying side
- **WHEN** the average pool price is below the index and no trader holds a short
- **THEN** longs receive no funding

### Requirement: No funding without a print
Funding SHALL be charged only when a print is published, once per print. A data day without a print SHALL NOT be charged later.

#### Scenario: Print is skipped for one day
- **WHEN** no print is published on one day and a print is published on the next
- **THEN** funding is charged once, with the same 2% cap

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

### Requirement: Insurance fund
Each market SHALL have its own insurance fund. The admin SHALL be able to add USDC to it. When a closed or liquidated position has negative equity, the shortfall SHALL be taken from the market's insurance fund and the trader's loss SHALL be limited to their collateral.

#### Scenario: Liquidation with a shortfall
- **WHEN** a position is liquidated with equity of -$200 and the insurance fund holds $1,000
- **THEN** $200 is taken from the insurance fund and the trader loses only their collateral

### Requirement: Close-only when the insurance fund is exhausted
When a shortfall exceeds the insurance fund, the market SHALL become close-only: orders that open or increase a position SHALL be rejected and orders that reduce or close one SHALL be accepted. A payout SHALL be limited to the USDC the market holds. Losses SHALL NOT be allocated to other traders' open positions.

#### Scenario: Shortfall larger than the fund
- **WHEN** a position is liquidated with equity of -$200 and the insurance fund holds $50
- **THEN** the insurance fund is emptied and the market becomes close-only

#### Scenario: Payout exceeds what the market holds
- **WHEN** a trader in a close-only market closes with $1,000 owed and the market holds $800
- **THEN** the trader receives $800

### Requirement: Open interest cap
The market SHALL reject an order that would raise total long or total short open interest above the market's cap.

#### Scenario: Order exceeds the cap
- **WHEN** long open interest is at the cap and a trader submits a buy that opens a new long
- **THEN** the order is rejected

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

### Requirement: Admin pause
The admin authority SHALL be able to pause and resume a market. A paused market SHALL reject orders that open or increase a position and SHALL still accept orders that reduce or close one.

#### Scenario: Market is paused
- **WHEN** the admin pauses a market and a trader submits an order that opens a position
- **THEN** the order is rejected

#### Scenario: Closing in a paused market
- **WHEN** a market is paused and a trader closes their position
- **THEN** the order is accepted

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
