## ADDED Requirements

### Requirement: Instrument cards show the instrument
Each instrument card SHALL show a still visual drawn from the published files of the latest daily index, never a generic pictogram. The visuals SHALL NOT move, and while the files load or when they fail the visual's space SHALL stay empty at its size.

#### Scenario: Revenue Index visual
- **WHEN** the latest daily index is loaded
- **THEN** the Revenue Index card shows one bar of every sector's share, with `APPS` set apart and labelled with its value in percentage points

#### Scenario: Perpetual Markets visual
- **WHEN** the latest daily index is loaded
- **THEN** the Perpetual Markets card shows a ticket of the `APPS` market with its daily index over the 14-day window and a Long / Short pair, and no leverage or margin figure

#### Scenario: Revenue Oracle visual
- **WHEN** the latest daily index and the registry are loaded
- **THEN** the Revenue Oracle card shows the three protocols with the most window revenue feeding the index, and the index feeding perps, prediction markets and vaults

#### Scenario: Files unavailable
- **WHEN** the daily index or registry file cannot be loaded
- **THEN** the cards show no visual and no stored value, and their text and links keep their place
