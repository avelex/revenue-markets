# Proposal

## Why

The hero headline moves twice: it rises into place on load, and it ripples under the pointer (the `liquid-type` moment). The headline is the first thing a visitor reads, and it should stand still.

## What Changes

- The headline no longer ripples under the pointer. The `liquid-type` moment is no longer loaded, and its files under `frontend/public/assets/moments/` are deleted; nothing else uses them.
- The headline no longer rises on load. It is in place from the first paint.
- The eyebrow, the sentence and the action of the hero keep their entrance, and the contour ground keeps its fade.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The `landing-page` spec fixes the text of the headline and the rules for motion that runs by itself for longer than five seconds; it requires neither animation. The change sets `skip_specs: true`.

## Impact

- `frontend/src/landing/Hero.tsx`: the `useLiquidType` hook and the headline's `ref`, `className` and `data-moment` go.
- `frontend/src/styles.css`: the entrance rule of `.hero-copy` excludes the headline.
- `frontend/public/assets/moments/`: deleted. The page makes one request less.
