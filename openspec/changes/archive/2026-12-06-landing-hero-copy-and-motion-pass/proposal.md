# Proposal

## Why

The hero headline "Unlock new markets" said nothing a visitor could not read on any DeFi page, and the sentence under it ("Turn protocol cash flows into …") addressed the visitor as the one doing the turning. Separately, an animation review found motion that cost frames and attention without serving the visitor: a loop drawing a still background, dots drifting forever in the diagram, pulses running while off-screen. Clicking a tier in the pool ladder also filled the order ticket on the other side of the screen with no signal of where the size went.

## What Changes

- Hero tagline becomes "Solana revenue, unlocked for trading"; the sentence under it becomes "Protocol cash flows become daily sector indexes, perpetual markets, and an on-chain revenue oracle."
- The transaction dots of the calculation diagram stop drifting; only the pulses along the flows move.
- The diagram's pulses stop while the diagram is out of view and continue when it returns, unless the visitor paused them.
- Activating a pool ladder tier briefly highlights the size field of the order ticket.
- Not visible in specs (see design.md): loading placeholders no longer pulse, product cards no longer lift on hover, depth bars no longer slide, the market menu only fades, the product-link arrow moves by transform, and the still hero background no longer redraws every frame.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `landing-page`: the hero tagline and sentence; the calculation diagram's motion (still dots, pause while out of view).
- `trading-page`: the pool ladder prefill highlights the size field.

## Impact

- `frontend/src/landing/Hero.tsx`, `frontend/src/landing/Calc.tsx`, `frontend/src/components/ContourGround.tsx`
- `frontend/src/trade/Trade.tsx`, `frontend/src/trade/OrderTicket.tsx`
- `frontend/src/styles.css`, `frontend/index.html`
- No data, API or dependency change.
