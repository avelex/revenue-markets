# Design

## Context

See proposal.md for the motivation. `index.html` is one static file: fixed markup, CSS in a `<style>` element, and a script that fills the hero, the board, the chart and the drill-down from the files under `data/`. Earlier copy edits are already in the working tree and serve as the starting point. The trading panel and the devnet program do not exist yet and belong to another change.

## Goals / Non-Goals

**Goals:**
- Restructure by moving and rewriting markup; keep the element ids the script fills (`print`, `boardbody`, `row`, `txs`, the three selects).
- Keep one file, no build step, no new dependency.

**Non-Goals:**
- No change to data loading, the board, the chart or the drill-down logic.
- No trading panel, no wallet code.
- No rewrite of `One-Pager.md`.

## Decisions

**Section ids follow the header labels.** `#board` becomes `#markets`, `#recompute` becomes `#verify`, `#perp` becomes `#how`. The script refers to `recompute` in three places (the hero link, the lazy-load observer, the root link); they change with it. Alternative: keep the old ids and only change labels. Rejected: a header link "Verify" pointing at `#recompute` is the kind of mismatch this change removes.

**The hero renders the index, the day and a "verified" link.** The script builds the hero facts as a definition list that includes the Merkle root. It drops the root entry and adds a link to `#verify`. The root stays visible in the verify block, where it means something.

**Reader terms change in strings, not in code.** Variable names, file names and data fields keep "print" and "row". Only strings a visitor can see change. Alternative: rename throughout. Rejected: a large diff for no visible effect.

**The why-revenue block mixes fixed and loaded figures.** $80.8M and 4.6x are fixed copy with date and source, because they are not in the published files. The tracked total, protocol count and sector count reuse the values the script already computes for the board. Alternative: add the network figures to the print. Rejected: a data change for one sentence.

**The FAQ uses `<details>` elements.** Native, keyboard-accessible, no script. The parameter table of the how-it-works block already uses the same element.

**The "Trade" action is a plain link to `trade.html`.** The label reads the market from the `HERO` constant, so it follows the demo market. Alternative: hide the button until the panel exists. Rejected: the page is not published before the panel exists, so there is no interval in which a visitor sees it broken.

**The one-pager link points at the file on GitHub.** `https://github.com/avelex/revenue-markets/blob/main/One-Pager.md` renders Markdown on any host. Already in the working tree.

## Risks / Trade-offs

- [The page is published before `trade.html` exists and the primary action leads nowhere] → Publication is gated in tasks.md; the spec scenario "Trading page missing" states the rule.
- [Present-tense copy overstates what runs] → The copy names devnet in the primary actions of the hero and of the final call to action, and states no volume or user figure; the roadmap marks only `APPS` as live.
- [The dated $80.8M figure goes stale] → It carries its date and source; refresh it with the one-pager.
- [Renamed section ids break links someone already shared] → The page has not been published under the old ids beyond the repository.
- [The page and `One-Pager.md` differ in wording and terms] → Accepted; the one-pager is out of scope.

## Open Questions

- The project name. The copy does not depend on it; it is one constant in the script.
