## MODIFIED Requirements

### Requirement: Price chart with pool and daily index
The trading page SHALL render a responsive interactive `Price` chart showing the published daily index history alongside the simulated virtual pool price and ±10% price band reference. It SHALL support `14D`, `30D`, `90D`, and `1Y` visible-range presets, pan and zoom with a `Reset` control, pointer, touch, and keyboard arrow crosshair inspection, and overlays for an open position's entry and liquidation levels plus user fill markers.

#### Scenario: Visitor switches timeframes and scrubs the chart
- **WHEN** a visitor selects `90D` on the `Price` view and moves the pointer or presses ArrowLeft or ArrowRight across the chart
- **THEN** the chart rescales to the last 90 data days and the readout updates with the hovered day, daily index in `pp`, and pool price

#### Scenario: Visitor pans or zooms the chart and resets the view
- **WHEN** a visitor zooms or pans the `Price` chart into earlier history and activates `Reset`
- **THEN** the chart restores the visible time range and automatic price scale for the selected timeframe

#### Scenario: Open position and trade fills appear on the chart
- **WHEN** a connected trader opens a position on the active market
- **THEN** the `Price` chart updates the virtual pool series immediately, displays horizontal reference lines for the position entry price and estimated liquidation index, and marks the fill on the active data day
