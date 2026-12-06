# Design

## Context

The work is already in the code (commit `47918af`, plus the hero copy in `Hero.tsx`). This document records the decisions that the specs do not show. See proposal.md for why.

Motion tokens already exist on `:root` in `styles.css`: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-in-out`, `--ease-drawer`. Every change reuses them.

## Goals / Non-Goals

**Goals:**
- Keep only motion that gives feedback, shows where something came from or went, or explains the index.
- Keep the remaining motion on `transform` and `opacity`, and stop loops nobody sees.

**Non-Goals:**
- No motion library. CSS and the Web Animations API cover everything here.
- No change to the hero entrance, the drawer, the dialog, or button press feedback.

## Decisions

- **Removed motion.** Loading placeholders no longer pulse: local data loads in under 300ms, so the pulse only flashed. Product cards no longer lift on hover: the card is not a link, and the lift suggested it was. Depth bars no longer slide: they slid between unrelated markets on every market switch. Market menu: fade only, 150ms, because traders open it often. Alternative considered: keep the scale-in from the trigger; rejected for a frequently opened menu.
- **Transaction dots are still.** Their drift was decoration. The static scatter, brighter toward the rule, carries the meaning. Each dot keeps its final opacity (`--op-hi`), so removing the animation cannot leave the dots invisible.
- **Pulses pause off-screen.** Pulses animate `stroke-dashoffset`, which repaints the SVG every frame and cannot run on the compositor. An `IntersectionObserver` sets `data-offscreen` on the diagram, and CSS pauses the pulses there. A data attribute is used because React rewrites `className` on the visitor's pause toggle.
- **Product-link arrow.** The hover moved the arrow by animating `gap`, which forces layout every frame. It now moves the arrow `<span>` by `translateX(4px)`, 160ms `--ease-out`, gated to fine pointers, with no movement under reduced motion.
- **Prefill highlight.** `element.animate()` on the size field's wrapper, from `--accent-surface` to the resting colour over 300ms with the `--ease-out` curve. Two reasons for the Web Animations API: it restarts on every prefill without remounting, and the keyframe can omit its end state, so no colour is duplicated. A counter in `Trade.tsx` triggers it, incremented on each ladder prefill. Alternative considered: a CSS class toggle, which needs a forced reflow to restart.
- **Still hero background.** The contour effect runs at speed 0 but redrew a full-screen WebGL canvas every frame. It is now paused after mounting. A paused effect still draws once when shown and again on resize, so the picture is unchanged.

## Risks / Trade-offs

- [The prefill highlight is faint: `#201a15` on `#0c0a08`] → Feel-check it in the DevTools animation inspector. If too quiet, move to `--accent` at low alpha.
- [Pulses repaint while on screen] → Inherent to a moving dash along a curve. Profile on a mid-range phone before adding more pulses.
