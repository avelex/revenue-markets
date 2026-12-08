# Spec Delta

## ADDED Requirements

### Requirement: Protocol initialization
The protocol configuration SHALL be created only by the upgrade authority of the program, who becomes the admin. The collateral mint SHALL have six decimals.

#### Scenario: Another account initializes
- **WHEN** an account that is not the program's upgrade authority submits the initialization
- **THEN** the initialization is rejected

#### Scenario: Mint with nine decimals
- **WHEN** the upgrade authority submits the initialization with a mint that has nine decimals
- **THEN** the initialization is rejected

### Requirement: Risk parameter bounds
A market SHALL be created, and its parameters SHALL be changed, only if the maintenance margin ratio times the maximum leverage is below 100%, the taker fee rate plus the 1% liquidation reward is not above the maintenance margin ratio, and the funding cap is not above the maintenance margin ratio.

#### Scenario: Maintenance above the initial margin
- **WHEN** the admin submits a maximum leverage of 10 with a maintenance margin ratio of 20%
- **THEN** the parameters are rejected, because a position opened with 10% margin would be liquidatable at once

#### Scenario: Funding cap above maintenance
- **WHEN** the admin submits a maintenance margin ratio of 5% with a funding cap of 6%
- **THEN** the parameters are rejected, because one funding payment could exceed the equity of a position at the maintenance threshold

#### Scenario: Parameters within the bounds
- **WHEN** the admin submits a maximum leverage of 2, a maintenance margin ratio of 5%, a taker fee rate of 0.10% and a funding cap of 2%
- **THEN** the parameters are accepted

### Requirement: Parameter change clears the book
A change of a market's parameters SHALL remove every quote in that market.

#### Scenario: Band is narrowed
- **WHEN** the index is 2.00, asks at 1.88 and 1.98 are live and the admin narrows the band from 10% to 5%
- **THEN** both quotes are removed and makers post again within the new band

### Requirement: Reducing fills keep the position safe
An order that reduces the taker's position without closing it SHALL be rejected unless, valued at the index after the fill, the taker's equity is at least the maintenance margin of the remaining position, or the equity is not negative and its excess over that maintenance margin did not fall. The maker's side of a fill is covered by the backing of the quote.

#### Scenario: Reduction at a bad price
- **WHEN** a trader with $1,000 of notional at the index, $60 of equity and a 5% maintenance margin ratio sells half of the position 10% below the index
- **THEN** the order is rejected, because $10 of equity would remain against a maintenance margin of $25

#### Scenario: Reduction at the index by a trader below maintenance
- **WHEN** a trader with $1,000 of notional at the index and $40 of equity sells half of the position at the index
- **THEN** the order is accepted, because the equity now covers the $25 maintenance margin of what remains

#### Scenario: Reduction that would leave negative equity
- **WHEN** a trader with $1,000 of notional at the index and $10 of equity sells half of the position 4% below the index
- **THEN** the order is rejected, because the equity would be -$10

### Requirement: Rounding favours the market
Initial margin, maintenance margin and fees SHALL be computed from the exact notional and rounded up to the next 0.000001 USDC. Profit SHALL be rounded down and a loss up. What rounding leaves over SHALL stay in the market's vault.

#### Scenario: Fractional notional
- **WHEN** 0.010001 contracts fill at a price of 0.0001 on a 2x market with a taker fee rate of 0.10%
- **THEN** the initial margin is 0.000501 USDC and the fee is 0.000002 USDC

### Requirement: Gains are paid from collected losses
Each market SHALL keep a settlement pool. Realized losses, funding paid, the liquidation reward and what the insurance fund pays for a shortfall SHALL go into the pool. A realized gain, funding received and a liquidation reward SHALL be added to the trader's pending balance and SHALL become collateral only as far as the pool holds USDC. A pending balance SHALL count toward equity and SHALL NOT be withdrawable or count toward initial margin.

#### Scenario: Winner closes before the loser has paid
- **WHEN** on a 5x market a long of 1 contract entered at 1.00 is closed at 1.25 against a new buyer, and the short on the other side has not been settled since the print
- **THEN** the $250 gain is pending and the trader can withdraw no more than their collateral

#### Scenario: Loss is collected
- **WHEN** the short's account is settled, its $200 of collateral goes into the pool, and the winner's account is settled
- **THEN** $200 of the gain becomes collateral and $50 stays pending

#### Scenario: Trader who did not trade
- **WHEN** a trader with collateral and no position requests a withdrawal while another trader's gain is pending
- **THEN** the withdrawal is paid in full

### Requirement: An open loss is collected when the account is settled
Every instruction that names a trader's account SHALL first settle it: USDC equal to the position's unrealized loss at the index SHALL move from collateral into the settlement pool and into the trader's pending balance, as far as the collateral allows. Only pending balance above that loss SHALL be released. Settling SHALL NOT change the trader's equity, withdrawal limit or margin. Anyone SHALL be able to settle any account.

#### Scenario: Loss at the index moves to the pool
- **WHEN** a trader has $12,000 of collateral and a 10-contract long entered at 1.85 on a 2x market, the index is 1.80 and the account is settled
- **THEN** the trader has $11,500 of collateral and $500 pending, and can still withdraw at most $2,250

#### Scenario: Index comes back
- **WHEN** the index returns to 1.85, the pool holds $500 and the account is settled
- **THEN** the $500 is collateral again

#### Scenario: Anyone settles an account
- **WHEN** a signer who is not the owner settles the account of a trader with an unrealized loss
- **THEN** the loss moves to the pool and the trader's equity is unchanged

## MODIFIED Requirements

### Requirement: Quotes are backed by collateral
A quote SHALL be accepted only if the initial margin rule holds for the trader in three cases: as the position stands, after the bid fills in full, and after the ask fills in full, counting what the fill would realize as pending balance. An order SHALL fill against a quote only while the quote meets this rule, and anyone SHALL be able to remove a quote that no longer meets it. A quote that stops meeting it because its owner's position changed SHALL be removed in the same transaction.

#### Scenario: Quote larger than the collateral supports
- **WHEN** a flat trader with $10,000 of collateral on a 2x market posts a bid of 10 contracts at 31.00
- **THEN** the quote is rejected, because the position after the bid fills needs $155,000 of initial margin

#### Scenario: Bid above the index
- **WHEN** the index is 1.80 and a flat trader with $9,250 of collateral on a 2x market posts a bid of 10 contracts at 1.85
- **THEN** the quote is rejected, because after the fill the $500 unrealized loss at the index would leave less than the $9,250 of initial margin

#### Scenario: Maker loses collateral
- **WHEN** a maker's unrealized loss at the index grows until the quote is no longer covered
- **THEN** any account can remove the quote, and a healthy quote cannot be removed by anyone but its owner

### Requirement: Initial margin
Opening or increasing a position SHALL require that the trader's collateral, after any unrealized loss valued at the index is deducted, is at least the position's notional at its entry price divided by the market's maximum leverage. For the maker the rule is applied to the quote as a whole, as "Quotes are backed by collateral" states, and an order against a quote that is not backed SHALL be rejected.

#### Scenario: 2x market
- **WHEN** a trader opens $18,500 notional on a market with maximum leverage 2
- **THEN** at least $9,250 of collateral is required

#### Scenario: 1x market
- **WHEN** a trader opens $10,000 notional on a market with maximum leverage 1
- **THEN** at least $10,000 of collateral is required

#### Scenario: Fill above the index
- **WHEN** the index is 1.80 and a trader on a 2x market buys 10 contracts at 1.85
- **THEN** $9,750 of collateral is required: $9,250 of initial margin and the $500 unrealized loss at the index

### Requirement: Liquidation execution
A liquidation SHALL transfer the whole position to the liquidator at the index, and the liquidated trader's profit or loss SHALL be realized at the index. The liquidator SHALL receive 1% of the position's notional at the index, limited to the collateral that remains after the loss. Any collateral left after the reward SHALL stay with the liquidated trader. The liquidated trader's quote SHALL be removed.

#### Scenario: Liquidation with collateral left
- **WHEN** a 10-contract long is liquidated at an index of 1.00 and $400 of collateral remains after the close
- **THEN** the liquidator receives $100 and the liquidated trader keeps $300 of collateral and no position

#### Scenario: Liquidation with nothing left
- **WHEN** a position is liquidated and no collateral remains after the close
- **THEN** the liquidator receives no reward

#### Scenario: Liquidator takes the position
- **WHEN** a flat liquidator liquidates a 10-contract long at an index of 1.00
- **THEN** the liquidator holds a 10-contract long entered at 1.00 and open interest is unchanged

#### Scenario: Liquidator holds the opposite position
- **WHEN** a liquidator holding a 10-contract short liquidates a 10-contract long
- **THEN** the liquidator is flat and open interest is 10 contracts lower on each side

### Requirement: Close-only when the insurance fund is exhausted
When a shortfall exceeds the insurance fund, the market SHALL record the uncovered part and become close-only: orders that open or increase a position SHALL be rejected and orders that reduce or close one SHALL be accepted. A payout SHALL be limited to the USDC the market holds. Losses SHALL NOT be allocated to other traders' open positions. Taker fees and USDC added by the admin SHALL repay the uncovered part first, and the market SHALL leave close-only when none is left.

#### Scenario: Shortfall larger than the fund
- **WHEN** a position is liquidated with equity of -$200 and the insurance fund holds $50
- **THEN** the insurance fund is emptied, $150 is recorded as uncovered and the market becomes close-only

#### Scenario: Payout exceeds what the market holds
- **WHEN** a trader in a close-only market closes with a gain of $1,000 and the settlement pool holds $800
- **THEN** $800 becomes collateral the trader can withdraw and $200 stays pending until the uncovered part is repaid

#### Scenario: Admin adds less than the uncovered part
- **WHEN** $150 is uncovered and the admin adds $1
- **THEN** $149 stays uncovered, the insurance fund stays empty and the market stays close-only

#### Scenario: Admin refills the fund
- **WHEN** $149 is uncovered and the admin adds $200
- **THEN** nothing is uncovered, the insurance fund holds $51 and orders that open or increase a position are accepted again

#### Scenario: Repayment reaches the waiting gain
- **WHEN** $200 of a trader's gain is pending because $200 is uncovered, and the admin adds $200
- **THEN** the $200 goes into the settlement pool and becomes the trader's collateral when the account is settled

### Requirement: Stale print guard
When the latest print is older than the market's maximum print age, the market SHALL reject orders that open or increase a position and collateral withdrawals by a trader who has a position or a quote. It SHALL still accept orders that reduce or close a position, withdrawals by a trader with no position and no quote, and liquidations. Withdrawals SHALL be accepted again once a print within the maximum age exists.

#### Scenario: Oracle stops publishing
- **WHEN** the latest print is older than the maximum age and a trader submits an order that increases their position
- **THEN** the order is rejected

#### Scenario: Closing during a stale print
- **WHEN** the latest print is older than the maximum age and a trader closes their position
- **THEN** the order is accepted

#### Scenario: Withdrawal during a stale print
- **WHEN** the latest print is older than the maximum age and a trader with an open position requests a collateral withdrawal
- **THEN** the withdrawal is rejected

#### Scenario: Withdrawal after a fresh print
- **WHEN** a new print is published and the same trader requests the withdrawal again
- **THEN** the withdrawal is accepted within the withdrawal limit

#### Scenario: Flat trader withdraws during a stale print
- **WHEN** the latest print is older than the maximum age and a trader with no position and no quote requests a collateral withdrawal
- **THEN** the withdrawal is accepted
