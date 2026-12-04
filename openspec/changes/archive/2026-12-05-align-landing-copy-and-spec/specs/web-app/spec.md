# Spec Delta

## MODIFIED Requirements

### Requirement: Trading page placeholder
Until the trading interface exists, the trading page SHALL say that the trading page is not open yet and SHALL offer a link to the landing page. It SHALL NOT say that the market or trading is closed. It SHALL NOT show a wallet connection, an order entry, a price or a position.

#### Scenario: Visitor opens the trading page before trading exists
- **WHEN** a visitor opens `/trade`
- **THEN** the page says that the trading page is not open yet and offers a link to the landing page

#### Scenario: No contradiction with the landing page
- **WHEN** a visitor reads the landing page statement that the market runs on devnet and then opens `/trade`
- **THEN** the trading page does not say that the market is closed or that trading is not open

#### Scenario: No trading controls
- **WHEN** a visitor looks at the trading page before the trading interface exists
- **THEN** the page shows no wallet connection and no order entry
