## MODIFIED Requirements

### Requirement: Hero shows the latest print
The hero SHALL show a tagline that names Solana revenue and says it is unlocked for trading, one sentence describing the three revenue instruments (daily sector indexes, perpetual markets, and an on-chain revenue oracle), the `APPS` index of the latest print in percentage points with two decimals, and the data day of that print. Its tape header SHALL label the tape as Solana revenue markets. It SHALL NOT claim zero trading fees and SHALL offer one action opening the trading page.

#### Scenario: Print for 2026-11-30
- **WHEN** the latest print has data day 2026-11-30 and an `APPS` value of 313508
- **THEN** the hero shows `APPS 31.35` and the day 2026-11-30, and does not print the root

#### Scenario: Tagline of the hero
- **WHEN** a visitor reads the headline of the hero
- **THEN** it reads "Solana revenue, unlocked for trading"

#### Scenario: Sentence of the hero
- **WHEN** a visitor reads the sentence under the tagline
- **THEN** it reads "Protocol cash flows become daily sector indexes, perpetual markets, and an on-chain revenue oracle." and makes no zero-fee claim

#### Scenario: Tape origin label
- **WHEN** a visitor reads the header above the sector tape
- **THEN** it shows the Solana logo alongside "revenue markets"

#### Scenario: Root leads to the drill-down
- **WHEN** a visitor looks at the hero
- **THEN** the hero shows no link or hash next to the index, and the verify block is reached from the header

#### Scenario: Primary action
- **WHEN** a visitor activates the action of the hero
- **THEN** the trading page opens

### Requirement: Motion can be paused
Motion that starts by itself and lasts longer than five seconds SHALL have a visible control next to it that pauses and resumes it. The control SHALL be reachable by keyboard and SHALL say which of the two it will do. When the visitor's system asks for reduced motion, that motion SHALL NOT run and the control SHALL NOT be shown. In the calculation diagram only the pulses SHALL move, and only while the diagram is in view.

#### Scenario: Visitor pauses the diagram
- **WHEN** a visitor activates the pause control of the calculation diagram
- **THEN** the pulses of the diagram stop where they are and the control offers to play them

#### Scenario: Visitor resumes the diagram
- **WHEN** a visitor activates the control of a paused diagram
- **THEN** the motion continues and the control offers to pause it

#### Scenario: Keyboard
- **WHEN** a visitor moves through the page with the Tab key
- **THEN** the control receives focus and the Enter and Space keys activate it

#### Scenario: Reduced motion
- **WHEN** the visitor's system asks for reduced motion
- **THEN** the diagram does not move and no pause control is shown

#### Scenario: Transaction dots are still
- **WHEN** the diagram plays
- **THEN** the dots of the transactions stage do not move, and only the pulses along the flows do

#### Scenario: Diagram out of view
- **WHEN** the visitor scrolls the diagram out of view and back
- **THEN** the pulses stop while it is out of view and continue when it returns, unless the visitor paused them
