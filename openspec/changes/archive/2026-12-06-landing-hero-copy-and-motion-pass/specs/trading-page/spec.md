## MODIFIED Requirements

### Requirement: Virtual pool liquidity ladder
The trading page SHALL display a `Pool Ladder` tab showing buy (above pool price) and sell (below pool price) execution tiers computed from the constant-product virtual pool, with price in `pp`, contract size, USD notional, and ±10% band markers. Activating an available tier SHALL prefill the order side and size in the order ticket, and the size field SHALL briefly change colour to show where the size went.

#### Scenario: Clicking a liquidity tier prefills the order ticket
- **WHEN** a visitor activates an available buy tier in `Pool Ladder`
- **THEN** the order ticket switches to `Long` and populates the corresponding contract size

#### Scenario: Prefilled size field highlights
- **WHEN** a visitor activates an available tier, and then another one
- **THEN** the size field of the order ticket takes the accent surface colour and fades back to its resting colour within 300ms, each time

#### Scenario: Highlight under reduced motion
- **WHEN** the visitor's system asks for reduced motion and the visitor activates an available tier
- **THEN** the size field still highlights, because the highlight changes colour and moves nothing
