# Tasks

## 1. Landing page

- [x] 1.1 Set the hero tagline to "Solana revenue, unlocked for trading" and the sentence to "Protocol cash flows become daily sector indexes, perpetual markets, and an on-chain revenue oracle." in `frontend/src/landing/Hero.tsx`. Verified in the browser at 1440, 390 and 320px: 2, 3 and 4 lines, no horizontal overflow.
- [x] 1.2 Make the transaction dots still at their final opacity, and pause the pulses while the diagram is out of view (`Calc.tsx`, `styles.css`). Verified in the browser: `data-offscreen` toggles on scroll and `animation-play-state` follows.
- [x] 1.3 Remove the skeleton pulse and the product-card lift, and move the product-link arrow to `transform` (`styles.css`). Verified: `pnpm --dir frontend typecheck` and `test` pass, and a grep finds no reference to the removed keyframes.
- [x] 1.4 Pause the still contour background after mounting (`ContourGround.tsx`). Verified in the browser: 0 WebGL draws per second while idle, and the contour lines still render.

## 2. Trading page

- [x] 2.1 Highlight the size field on each pool ladder prefill (`Trade.tsx`, `OrderTicket.tsx`). Verified in the browser: one animation per click, restarted on a second click, resting colour after 300ms.
- [x] 2.2 Remove the depth-bar transition and reduce the market menu to a 150ms fade (`styles.css`). Verified: typecheck passes and the menu opens with opacity only.

## Workflow follow-up

- Archive this change so the deltas merge into `openspec/specs/landing-page` and `openspec/specs/trading-page`.
