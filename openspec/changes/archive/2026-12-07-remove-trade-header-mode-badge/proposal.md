# Proposal

## Why

The `/trade` header carries a badge that repeats the mode in words ("Solana devnet · test USDC, no value" or "Simulation · no on-chain transaction"), next to the mode switch that already names the mode. The status bar at the bottom of the page shows the same text. The header is crowded, and the badge says nothing the page does not already say.

## What Changes

- The mode badge is removed from the `/trade` header and from the mobile menu, in both modes.
- The status bar becomes the place that discloses the mode: in `Devnet` it names Solana devnet and states that test USDC has no value; in `Simulation` it labels execution as a simulation with no on-chain transaction. It already does both.
- The mode switch, the "Test USDC" / "Simulated USDC" balance label and the wallet dialog's signing note stay as they are.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `trading-page`: requirement "Mode disclosure" moves the statement of the active mode from the header, next to the wallet control, to the status bar of the page.

## Impact

- `frontend/src/trade/TradeHeader.tsx`: the `tr-net-badge` in the header and in the mobile menu, and the badge and title texts of `DISCLOSURE`, go.
- `frontend/src/styles.css`: the `.tr-net-badge` rules go.
- `frontend/src/trade/Trade.tsx`: the status bar keeps its text; no change expected.
