# Spec Delta

## MODIFIED Requirements

### Requirement: Values come from the published files
The page SHALL show the daily index of the data day that the published pointer file names, and SHALL NOT hold a data day of its own. Every value it shows for a print SHALL be read from the files published for that print and from the registry. When a file or the pointer cannot be loaded, or the index file states another data day than the pointer, the affected block SHALL say so and SHALL NOT show a stored or example value or a date.

#### Scenario: Print file unavailable
- **WHEN** the file of the latest print cannot be loaded
- **THEN** the hero and the board state that the print could not be loaded and show no index values

#### Scenario: New print
- **WHEN** the pointer file names a later data day and the page is loaded again
- **THEN** the hero, the board and the drill-down show the values of that print without any change to the page

#### Scenario: Pointer unavailable
- **WHEN** the pointer file cannot be loaded
- **THEN** the hero and the board state that the daily index could not be loaded, and show no index value and no data day

#### Scenario: Index file of another day
- **WHEN** the pointer names 2026-12-01 and the index file stored for that day states 2026-11-30
- **THEN** the hero and the board state that the daily index could not be loaded and show no index values

#### Scenario: While the pointer loads
- **WHEN** the page is rendered before the pointer file has arrived
- **THEN** the hero shows a placeholder in place of the data day
