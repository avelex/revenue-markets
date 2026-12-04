# web-app Specification

## Purpose

The application that hosts the project's pages. It defines which address serves the landing page and which serves the trading page, how a visitor moves between them, and what an unknown address shows.

## Requirements

### Requirement: Page addresses
The application SHALL serve the landing page at `/` and the trading page at `/trade`. Each address SHALL show its page when it is opened directly or reloaded, not only when it is reached by a link inside the application.

#### Scenario: Visitor opens the landing page
- **WHEN** a visitor opens `/`
- **THEN** the landing page is shown

#### Scenario: Visitor opens the trading page directly
- **WHEN** a visitor opens `/trade` in a new browser tab
- **THEN** the trading page is shown

#### Scenario: Visitor reloads the trading page
- **WHEN** a visitor reloads the browser on `/trade`
- **THEN** the trading page is shown again

### Requirement: Landing page actions open the trading page
Every action on the landing page that offers trading SHALL open `/trade`. The browser's back action SHALL then return the visitor to the landing page.

#### Scenario: Visitor starts trading from the hero
- **WHEN** a visitor activates the primary action of the hero
- **THEN** the address becomes `/trade` and the trading page is shown

#### Scenario: Visitor goes back
- **WHEN** a visitor who came from the landing page to `/trade` uses the browser's back action
- **THEN** the landing page is shown

### Requirement: Links to a landing page block
An address that names a block of the landing page SHALL open the landing page at that block, also when the address is opened directly.

#### Scenario: Shared link to the verify block
- **WHEN** a visitor opens `/#verify` in a new browser tab
- **THEN** the landing page is shown scrolled to the verify block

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

### Requirement: Unknown address
An address that is neither `/` nor `/trade` SHALL show a message that the page does not exist and a link to the landing page.

#### Scenario: Visitor opens an old or mistyped address
- **WHEN** a visitor opens `/trade.html`
- **THEN** the application says the page does not exist and offers a link to the landing page
