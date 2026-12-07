# Spec Delta

## ADDED Requirements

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
