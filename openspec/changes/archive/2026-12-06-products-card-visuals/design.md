# Design

## Context

See proposal.md for why. The page draws its charts as hand-drawn SVG at the measured width of their container (`useWidth` in `components/LineChart.tsx`), so one SVG unit is one CSS pixel and labels keep their size on phones.

## Decisions

- **One slot, three drawings.** A `Slot` measures its width and renders an 88px-tall SVG from a draw function; the three draw functions read `Print` and the registry. The slot keeps its height while loading or on failure, so nothing shifts when the data arrives.
- **Still, not pulsing.** The calculation diagram below already carries the page's motion; a second loop on the card row would compete with it.
- **Oracle layout from its labels.** The consumers' label width sets the right edge and the index sits a fixed gap to its left, so the protocol names take what is left and are clipped with an ellipsis on narrow cards rather than overflowing the card.
- **No fact twice.** The index bar does not repeat the sector count the card footer already states, and the ticket labels its line `14D INDEX` instead of repeating the `APPS` value.

## Risks / Trade-offs

- [A long protocol name is clipped on narrow cards (`Collector…` at 1024px)] → Accepted; the full name appears in the markets and verify blocks.
