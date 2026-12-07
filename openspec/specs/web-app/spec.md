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

### Requirement: Unknown address
An address that is neither `/` nor `/trade` SHALL show a message that the page does not exist and a link to the landing page.

#### Scenario: Visitor opens an old or mistyped address
- **WHEN** a visitor opens `/trade.html`
- **THEN** the application says the page does not exist and offers a link to the landing page

### Requirement: Published site
The application SHALL be published as a static site together with the published data files and the registry. The site SHALL be rebuilt and published after the pointer to the latest data day moves and after a change to the application reaches the main branch. The published site SHALL need no key and no server of the project.

#### Scenario: After a daily run
- **WHEN** a daily run moved the pointer to a later data day
- **THEN** the published site serves that pointer and the files of that day

#### Scenario: Direct link on the published site
- **WHEN** a visitor opens `/trade` on the published site in a new tab
- **THEN** the trading page is shown

### Requirement: A missing data file answers not-found
On the published site, a request for a file under the data or registry paths that does not exist SHALL be answered with not-found and SHALL NOT be answered with the application's page.

#### Scenario: Day without files
- **WHEN** a browser requests the index file of a data day that is not published
- **THEN** the answer is not-found
