# Design

## Context

See `proposal.md` for motivation. The page is the React app in `frontend/`; styles are one global `styles.css` with CSS custom properties. The findings come from a `better-interface` review whose mechanical part is already fixed (commit `9ad7ba7`). What is left needs a wording or a product decision, and four of those were taken by the owner:

- Where the page and the spec disagree on design, the spec changes.
- The action label stays "Start Trading".
- The diagram keeps its animation and gets a pause control.
- The one-pager links stay as they are.
- The index examples block is removed from the page.
- The hero sentence stays as it is.

## Goals / Non-Goals

**Goals:**

- The page text does not contradict itself (the trading placeholder against the markets block, "pp" against "points").
- The spec describes the page as it is designed today.
- The diagram motion meets WCAG 2.2.2 (Pause, Stop, Hide).

**Non-Goals:**

- Rewriting copy that is correct. Only the strings named below change.
- Any layout or visual change other than the removed block, the pause control and the colour of the peer series.
- A replacement for the examples. The page makes its case with the calculation, the board and the verify block.

## Decisions

### 1. Strings

| Where | Now | After |
| --- | --- | --- |
| `Trade.tsx`, title | "Trading is not open yet" | "The trading page is not open yet" |
| `Trade.tsx`, text | "The sector revenue markets are not open for trading yet. Until they open, you can follow the indexes on the landing page." | "Until it opens, you can follow the sector indexes on the landing page." |
| `Markets.tsx`, heading | "… earns the largest share: 31.35 points" | "… earns the largest share: 31.35 pp" |
| `Calc.tsx`, worked note | "… roughly +3.1 points." | "… roughly +3.1 pp." |

The hero sentence ("Access 10+ sector revenue markets with zero trading fees and on-chain settlement.") does not change: the owner keeps it.

### 2. Pause control

A `<button type="button">` under the diagram, inside `.filter-canvas`, right-aligned. Its label is the action it performs: "Pause animation", then "Play animation". Label text carries the state, so no `aria-pressed` is needed and a screen reader hears the same words a sighted visitor reads.

State is a `useState` boolean in `Calc`. It sets a `paused` class on `.diagram`, and one CSS rule does the work:

```css
.diagram.paused .diff-dot,
.diagram.paused .flow-pulse { animation-play-state: paused; }
```

`animation-play-state` freezes each dot where it is, which is what "pause" means; removing the animation would snap the dots back to the grid.

The button reuses the look of `.nav-toggle` (bordered, mono, 44px minimum height) through a shared selector, not a new set of declarations. Inside the existing `@media (prefers-reduced-motion: reduce)` block the button gets `display: none`, since the animations are already off there.

The choice is not stored. A visitor who pauses and reloads sees motion again; storing it needs a key, a read before first paint and a spec for when it resets, and nothing asks for that.

Alternatives: remove the loops (rejected by the owner: the motion is part of the diagram's idea, many payments becoming one number); play once for five seconds (the block is below the first screen, so the motion would be over before it is seen).

### 3. Peer series colour

`--series-muted` goes from `#38383e` to `#66666d`: 3.11:1 on `--surface`, the 3:1 that WCAG 1.4.11 asks of a meaningful graphic. The series stay, because the `landing-page` spec requires one series per sector. The token has one use (`Markets.tsx`), so nothing else moves.

Risk: ten grey lines at 3:1 compete with the accent line of the chosen sector. The accent line is 2.75px wide against 1px and 5.06:1, so it should still lead; this is checked on screen, and if it does not, the peer lines drop to 0.75px before the colour is touched again.

### 4. Removing the examples block

Everything that only the block used goes, so no dead code or dead data is left behind:

| What | Where |
| --- | --- |
| The block | `frontend/src/landing/Examples.tsx`, its import, load and render in `Landing.tsx` |
| The `Examples` type | `frontend/src/lib/data.ts` |
| Event marks on a chart (`Mark`, the `marks` option, the linked label) | `frontend/src/components/LineChart.tsx`; the markets chart passes none |
| The link "Examples" | `Header.tsx` (nav list and mobile menu), `Footer.tsx` |
| Its styles | every rule in `styles.css` that matches only inside `#examples` or `#cases`, or a `case-` class |
| The frozen data and its generator | `data/examples.json`, `indexer/examples.py`, the "Example data" section of `README.md` |

A style rule is deleted only when no element outside the block can match it. The check is mechanical: after the deletion, every class name used in a `className` across `frontend/src` still has a rule, and the DOM and screenshots of the four remaining blocks are unchanged.

`indexer/examples.py` is a standalone script: nothing in the daily run imports it. Its values came from DefiLlama, a source the rest of the page does not use, which is one more reason the block did not sit well next to "read only the published files".

Alternative: keep the data and the script in case the block returns. Rejected: unused files rot, and git history keeps them.

The page loses one of its full-height sections. The remaining ones are unaffected, because each section sizes itself (`min-height: 100svh`) and none refers to a neighbour.

### 5. Spec edits

The delta in `specs/landing-page/spec.md` modifies four requirements, adds four and removes six; `specs/web-app/spec.md` modifies one. Points that are easy to miss:

- "Claims match the published state" still says the page is published only when the devnet program and the trading page exist. Keeping "Start Trading" does not weaken that; it only stops requiring the label to carry the market name.
- "Traceability claim names its days" is removed and re-added as "Verify block offers only published days". A modified requirement cannot drop a scenario, and one of its two scenarios was about the examples block.
- The Purpose of the `landing-page` spec names "two cases where revenue moved with the market". A delta cannot change a Purpose, so that sentence is edited in `openspec/specs/landing-page/spec.md` directly when the change is archived.

## Risks / Trade-offs

- [The landing page says the market is open on devnet and the trading page is a placeholder] → Still true after this change, and only the trading change resolves it. The new placeholder text stops contradicting the landing page; it does not make the claim true. The publish gate in the spec stays.
- [A pause button adds a control to a block that had none] → It is one small button under the diagram and is hidden under reduced motion. It is the smallest thing that satisfies 2.2.2 while the loop stays.
- [Without the examples the page no longer shows revenue against market prices, which was its evidence for "revenue is the signal"] → Accepted by the owner. The tagline stays as a claim; the page backs it with how the index is computed and with the path down to transactions, not with a historical comparison.
- [Deleting `data/examples.json` removes a file that a deployed copy of the old page would read] → Nothing is deployed.
- [The hero sentence promises more than ten markets and zero trading fees; `perp-market` has a taker fee on every fill, and the markets block names one market open on devnet] → Kept by the owner's decision and recorded here so it is not rediscovered as a defect. It has to be resolved, in the product or in `perp-market`, before the page is published.
