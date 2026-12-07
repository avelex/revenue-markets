# Spec Delta

## MODIFIED Requirements

### Requirement: Daily index values come from published files
The trading page SHALL load each market's daily index, historical series, and constituent protocols from the published daily index file of the data day that the published pointer file names, and from the protocol registry. It SHALL NOT hold a data day of its own. When those files or the pointer cannot be loaded, or the index file states a data day other than the one the pointer names, the page SHALL display an error state with a reload instruction and SHALL NOT fabricate fallback index values.

#### Scenario: Published data loads normally
- **WHEN** a visitor opens `/trade` and the daily index and registry files load
- **THEN** the default market (`APPS`) displays its daily index in `pp`, its 365-day index history, and its registered sector protocols from the published files

#### Scenario: Daily index file unavailable
- **WHEN** the daily index file fails to load on `/trade`
- **THEN** the page states that the daily index could not be loaded and displays no fabricated index values or trading forms

#### Scenario: Pointer unavailable
- **WHEN** the pointer file fails to load on `/trade`
- **THEN** the page states that the daily index could not be loaded, offers a reload, and displays no index values or trading forms

#### Scenario: Later data day
- **WHEN** the pointer file names a later data day and `/trade` is loaded again
- **THEN** the page shows the daily index and history of that day without any change to the page
