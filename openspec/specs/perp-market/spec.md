# perp-market Specification

## Purpose

Lets traders go long or short a sector index with USDC margin. The mark price carries the traders' expectation, the oracle print carries the measured fact, and funding moves money from the side that is wrong about the index to the side that is right.

## Requirements

### Requirement: Market is configuration
A market SHALL be defined by a list of one or more sectors, a maximum leverage, a maintenance margin ratio, an open interest cap, a price band, a taker fee rate, a funding cap, a funding divisor, a minimum quote size and a maximum print age. Its index SHALL be the sum of the indexes of its sectors in the latest print. Adding a market SHALL NOT require a change to the program. A market SHALL be created only if every sector in its list is guarded in the oracle.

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
A trader SHALL be able to withdraw collateral down to the initial margin of their open position, after any unrealized loss valued at the index is deducted. Unrealized profit SHALL NOT be withdrawable. While the trader has a quote, the limit SHALL be the smallest of the amounts this rule gives for the current position and for the positions either side of the quote would create.

#### Scenario: Withdrawal with an unrealized loss
- **WHEN** a trader has $12,000 of collateral, a 10-contract long entered at 1.85 on a 2x market, and the index is 1.80
- **THEN** the trader can withdraw at most $2,250

#### Scenario: Withdrawal with an unrealized profit
- **WHEN** the same trader's index is 2.00
- **THEN** the trader can withdraw at most $2,750

#### Scenario: Withdrawal with a quote
- **WHEN** a flat trader has $12,000 of collateral on a 2x market, a live bid of 10 contracts at 1.85, and the index is 1.85
- **THEN** the trader can withdraw at most $2,750

### Requirement: Single net position
A trader SHALL hold at most one net position per market. A fill that increases the position SHALL set the entry price to the size-weighted average. A fill that reduces the position SHALL realize profit or loss on the reduced part. An order that would change the side of the position SHALL be rejected. A fill of a trader's own quote MAY change the side of that trader's position; the part beyond the old position SHALL open at the fill price.

#### Scenario: Position is increased
- **WHEN** a trader holding a 10-contract long entered at 1.80 buys 10 contracts at 2.00
- **THEN** the trader holds a 20-contract long with an entry price of 1.90

#### Scenario: Order would flip the position
- **WHEN** a trader holding a 10-contract long submits a sell of 15 contracts
- **THEN** the order is rejected

#### Scenario: Quote flips the maker
- **WHEN** a maker holding a 2-contract long entered at 1.80 has an ask of 5 contracts at 2.00 and a taker buys 5 contracts
- **THEN** the maker realizes the profit on 2 contracts and holds a 3-contract short entered at 2.00

### Requirement: Initial margin
Opening or increasing a position SHALL require that the trader's collateral, after any unrealized loss valued at the index is deducted, is at least the position's notional at its entry price divided by the market's maximum leverage. The same rule SHALL apply to a maker whose position grows or changes side in a fill, and an order that would break it for the maker SHALL be rejected.

#### Scenario: 2x market
- **WHEN** a trader opens $18,500 notional on a market with maximum leverage 2
- **THEN** at least $9,250 of collateral is required

#### Scenario: 1x market
- **WHEN** a trader opens $10,000 notional on a market with maximum leverage 1
- **THEN** at least $10,000 of collateral is required

#### Scenario: Fill above the index
- **WHEN** the index is 1.80 and a trader on a 2x market buys 10 contracts at 1.85
- **THEN** $9,750 of collateral is required: $9,250 of initial margin and the $500 unrealized loss at the index

### Requirement: Taker fee
Every fill SHALL charge the trader who submitted the order a fee equal to the market's taker fee rate times the notional at the fill price. The fee SHALL go to the market's insurance fund. The maker SHALL pay no fee.

#### Scenario: Fee on a fill
- **WHEN** a trader fills $18,500 notional on a market with a taker fee rate of 0.10%
- **THEN** $18.50 goes from the trader's collateral to the insurance fund

### Requirement: Profit and loss
Realized profit or loss on closing SHALL be size times $1,000 times the difference between exit price and entry price, positive for a long when the exit is higher and for a short when it is lower, before funding and fees.

#### Scenario: Long closes higher
- **WHEN** a trader closes a 10-contract long entered at 1.85 with an exit price of 2.50
- **THEN** the realized profit is $6,500 before funding and fees

### Requirement: Funding toward the index
Once per print, funding SHALL be charged on the difference between the time-weighted average mark price since the previous print and the market's index in the new print. Longs SHALL pay when the average is above the index and shorts SHALL pay when it is below. A paying position SHALL pay size times $1,000 times the difference divided by the market's funding divisor, capped at the market's funding cap times its notional at the index.

#### Scenario: Average pool price above the index
- **WHEN** the average mark price is 1.90, the index is 1.85, the funding divisor is 1, the funding cap is 2% and a trader holds a 10-contract long
- **THEN** the trader owes $500, which is above the cap of 2% of $18,500, so the trader pays $370

#### Scenario: Average pool price equals the index
- **WHEN** the average mark price equals the index
- **THEN** no funding is paid

#### Scenario: Price is pushed just before the print
- **WHEN** the mark price sat at 1.85 for the whole period and is moved to 1.95 one minute before the print
- **THEN** the average mark price used for funding stays close to 1.85

#### Scenario: Funding divisor of 7
- **WHEN** the average mark price is 1.92, the index is 1.85, the funding divisor is 7 and a trader holds a 10-contract long
- **THEN** the trader pays $100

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
A liquidation SHALL transfer the whole position to the liquidator at the index, and the liquidated trader's profit or loss SHALL be realized at the index. The liquidator SHALL receive 1% of the position's notional at the index, limited to the collateral that remains after the loss. Any collateral left after the reward SHALL go to the insurance fund. The liquidated trader's quote SHALL be removed.

#### Scenario: Liquidation with collateral left
- **WHEN** a 10-contract long is liquidated at an index of 1.00 and $400 of collateral remains after the close
- **THEN** the liquidator receives $100 and $300 goes to the insurance fund

#### Scenario: Liquidation with nothing left
- **WHEN** a position is liquidated and no collateral remains after the close
- **THEN** the liquidator receives no reward

#### Scenario: Liquidator takes the position
- **WHEN** a flat liquidator liquidates a 10-contract long at an index of 1.00
- **THEN** the liquidator holds a 10-contract long entered at 1.00 and open interest is unchanged

#### Scenario: Liquidator holds the opposite position
- **WHEN** a liquidator holding a 10-contract short liquidates a 10-contract long
- **THEN** the liquidator is flat and open interest is 10 contracts lower on each side

### Requirement: Insurance fund
Each market SHALL have its own insurance fund. The admin SHALL be able to add USDC to it. When a liquidated position has negative equity at the index, or a trader's collateral does not cover funding owed, the shortfall SHALL be taken from the market's insurance fund and the trader's loss SHALL be limited to their collateral. An order SHALL be rejected if the fill would leave the taker or the maker with negative collateral.

#### Scenario: Liquidation with a shortfall
- **WHEN** a position is liquidated with equity of -$200 and the insurance fund holds $1,000
- **THEN** $200 is taken from the insurance fund and the trader loses only their collateral

#### Scenario: Close that would exceed the collateral
- **WHEN** a trader with $300 of collateral submits a close whose realized loss and fee total $450
- **THEN** the order is rejected and the position stays open until it is liquidated at the index

### Requirement: Close-only when the insurance fund is exhausted
When a shortfall exceeds the insurance fund, the market SHALL become close-only: orders that open or increase a position SHALL be rejected and orders that reduce or close one SHALL be accepted. A payout SHALL be limited to the USDC the market holds. Losses SHALL NOT be allocated to other traders' open positions. The market SHALL leave close-only when the admin adds USDC to the insurance fund.

#### Scenario: Shortfall larger than the fund
- **WHEN** a position is liquidated with equity of -$200 and the insurance fund holds $50
- **THEN** the insurance fund is emptied and the market becomes close-only

#### Scenario: Payout exceeds what the market holds
- **WHEN** a trader in a close-only market closes with $1,000 owed and the market holds $800
- **THEN** the trader receives $800

#### Scenario: Admin refills the fund
- **WHEN** the admin adds USDC to the insurance fund of a close-only market
- **THEN** orders that open or increase a position are accepted again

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

### Requirement: Maker quotes
A trader with a trader account in a market SHALL be able to post one quote in that market: a bid price and size, an ask price and size, or both. Posting again SHALL replace the trader's previous quote. The trader SHALL be able to cancel the quote at any time. A quote SHALL remain available to takers until it is cancelled, replaced, fully filled or ended by a print.

#### Scenario: Two-sided quote
- **WHEN** a trader posts a bid of 5 contracts at 31.20 and an ask of 5 contracts at 31.50
- **THEN** takers can sell up to 5 contracts to the trader at 31.20 and buy up to 5 contracts from the trader at 31.50

#### Scenario: Quote is replaced
- **WHEN** the same trader posts a bid of 3 contracts at 31.25 and no ask
- **THEN** the earlier bid and ask are gone and only the new bid is available

#### Scenario: Quote is cancelled
- **WHEN** the trader cancels the quote
- **THEN** no order can fill against it

### Requirement: Quote admission
A quote SHALL be rejected if a non-zero size is below the market's minimum quote size, if both sizes are zero, if its bid is not below its ask, if its bid is at or above another trader's live ask, or if its ask is at or below another trader's live bid. A market SHALL hold at most eight live quotes; a quote that needs a ninth place SHALL be rejected.

#### Scenario: Size below the minimum
- **WHEN** the minimum quote size is 1 contract and a trader posts a bid of 0.5 contracts
- **THEN** the quote is rejected

#### Scenario: Quote would cross the book
- **WHEN** another trader's live ask is 31.50 and a trader posts a bid at 31.50
- **THEN** the quote is rejected

#### Scenario: Book is full
- **WHEN** eight other traders hold live quotes and a ninth trader posts a quote
- **THEN** the quote is rejected

### Requirement: Quotes are backed by collateral
A quote SHALL be accepted only if the initial margin rule holds for the trader in three cases: as the position stands, after the bid fills in full, and after the ask fills in full, counting in each case the profit or loss the fill would realize. Anyone SHALL be able to remove a quote that no longer meets this rule. A quote that stops meeting it because its owner's position changed SHALL be removed in the same transaction.

#### Scenario: Quote larger than the collateral supports
- **WHEN** a flat trader with $10,000 of collateral on a 2x market posts a bid of 10 contracts at 31.00
- **THEN** the quote is rejected, because the position after the bid fills needs $155,000 of initial margin

#### Scenario: Bid above the index
- **WHEN** the index is 1.80 and a flat trader with $9,250 of collateral on a 2x market posts a bid of 10 contracts at 1.85
- **THEN** the quote is rejected, because after the fill the $500 unrealized loss at the index would leave less than the $9,250 of initial margin

#### Scenario: Maker loses collateral
- **WHEN** a maker's unrealized loss at the index grows until the quote is no longer covered
- **THEN** any account can remove the quote, and a healthy quote cannot be removed by anyone but its owner

### Requirement: Quotes end with the print
A quote SHALL be live only while the print it was posted under is the latest print. When a new print is published, every earlier quote SHALL stop being available to takers and SHALL stop counting toward the eight live quotes, without any transaction by its owner.

#### Scenario: Print is published
- **WHEN** a quote was posted under the print for data day D and the print for D + 1 is published
- **THEN** an order cannot fill against that quote and its owner must post again

### Requirement: Orders fill against one maker quote
An order SHALL fill immediately and in full against one live quote of another trader, or be rejected with no state change. For a buy the quote SHALL be the lowest ask whose remaining size covers the order, for a sell the highest bid; the earlier quote SHALL win a tie. The fill price SHALL be the quote's price. Orders SHALL carry a limit price and SHALL be rejected if the fill price is worse than the limit.

#### Scenario: Fill within the limit
- **WHEN** the best ask covering the order is 1.86 and a trader buys with limit 1.90
- **THEN** the order fills at 1.86

#### Scenario: Fill beyond the limit
- **WHEN** the best ask covering the order is 1.86 and a trader buys with limit 1.85
- **THEN** the order is rejected and no position changes

#### Scenario: Best quote is too small
- **WHEN** asks are 2 contracts at 31.50 and 5 contracts at 31.60, and a trader buys 3 contracts
- **THEN** the order fills in full at 31.60 and the ask at 31.50 is unchanged

#### Scenario: No quote covers the order
- **WHEN** no live ask of another trader covers a buy
- **THEN** the order is rejected

#### Scenario: Own quote
- **WHEN** the only ask that covers a trader's buy is the trader's own
- **THEN** the order is rejected

### Requirement: Quote size after a fill
A fill SHALL lower the remaining size of the filled side of the quote by the order size. A remainder below the market's minimum quote size SHALL be removed.

#### Scenario: Partly used quote
- **WHEN** an ask of 5 contracts is hit by a buy of 3 contracts and the minimum quote size is 1 contract
- **THEN** the ask stays live with 2 contracts

#### Scenario: Remainder below the minimum
- **WHEN** an ask of 5 contracts is hit by a buy of 4.5 contracts and the minimum quote size is 1 contract
- **THEN** the ask is removed

### Requirement: Funding average counts two-sided time
Only time during which both a bid and an ask were live SHALL count toward the average mark price used for funding. If there was no such time since the previous print, no funding SHALL be charged for the new print.

#### Scenario: No two-sided book in the period
- **WHEN** no bid and ask were live at the same time since the previous print
- **THEN** no funding is charged for the new print

#### Scenario: Book was two-sided for part of the period
- **WHEN** the book was two-sided for six hours at a mark of 1.90 and one-sided for the rest of the period
- **THEN** the average mark price used for funding is 1.90

### Requirement: Liquidator eligibility
The liquidator SHALL hold a trader account in the market, SHALL NOT be the liquidated trader, and SHALL meet the initial margin for the position that results from the takeover.

#### Scenario: Liquidator without margin
- **WHEN** a liquidator's collateral does not cover the initial margin of the position that would result
- **THEN** the liquidation is rejected

#### Scenario: Trader liquidates themselves
- **WHEN** a trader submits a liquidation of their own position
- **THEN** the liquidation is rejected

### Requirement: Matched open interest
Every fill SHALL change the taker's position and the maker's position by the same size in opposite directions at the same price, in one transaction. Total long open interest SHALL equal total short open interest at all times.

#### Scenario: Taker opens against a flat maker
- **WHEN** a flat taker buys 3 contracts from a flat maker's ask
- **THEN** the taker holds a 3-contract long, the maker holds a 3-contract short, and long and short open interest are both 3 contracts higher

#### Scenario: Taker closes against a maker who closes
- **WHEN** a taker sells a 3-contract long to a maker who holds a 3-contract short
- **THEN** both positions are flat and open interest is 3 contracts lower on each side

### Requirement: Mark price
The mark price SHALL be the midpoint of the highest live bid and the lowest live ask while both exist, and SHALL keep its last value otherwise. It SHALL start at the market's index at creation.

#### Scenario: Maker moves a quote
- **WHEN** the best bid is 31.20, the best ask is 31.60 and the maker of the ask replaces it with 31.40
- **THEN** the mark price moves from 31.40 to 31.30

#### Scenario: One-sided book
- **WHEN** every ask is cancelled
- **THEN** the mark price keeps its last value

#### Scenario: Print moves the index
- **WHEN** a new print changes the market's index and no quote has been posted since
- **THEN** the mark price is unchanged

### Requirement: Quote and fill price band
A quote SHALL be rejected if its bid or its ask is further from the index than the market's price band. A fill SHALL be rejected if its price is further from the index than the band.

#### Scenario: Quote outside the band
- **WHEN** the index is 2.00, the band is 10% and a trader posts an ask at 2.25
- **THEN** the quote is rejected

#### Scenario: Quote at the edge of the band
- **WHEN** the index is 2.00, the band is 10% and a trader posts an ask at 2.20
- **THEN** the quote is accepted

### Requirement: Funding is zero-sum
The receiving side SHALL receive per contract exactly what the paying side pays per contract. The insurance fund SHALL NOT pay funding and SHALL NOT receive it. If a paying trader's collateral does not cover the funding owed, the uncovered part SHALL be treated as a shortfall of that trader.

#### Scenario: Longs pay shorts
- **WHEN** longs pay $37 per contract and open interest is 30 contracts on each side
- **THEN** shorts receive $37 per contract and the insurance fund is unchanged
