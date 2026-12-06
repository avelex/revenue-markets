# Proposal

## Why

The three instrument cards carried generic line drawings (rising bars with an arrow, a zigzag, a target) that could sit on any finance page and said nothing about this product. Each card now shows the instrument itself, drawn from the published daily index.

## What Changes

- Revenue Index card: one bar of every sector's share in the latest daily index, with `APPS` in full ink and its value in percentage points.
- Perpetual Markets card: a still ticket of the `APPS` market with its daily index over the 14-day window and a Long / Short pair.
- Revenue Oracle card: a still diagram in which the three protocols with the most window revenue feed the index, and the index feeds perps, prediction markets and vaults.
- The vertical "Solana revenue markets" label on every card is removed.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `landing-page`: the instrument cards show visuals drawn from the published files.

## Impact

- `frontend/src/landing/Products.tsx`, `frontend/src/styles.css`
- No data, API or dependency change.
