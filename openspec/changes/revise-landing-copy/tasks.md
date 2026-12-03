# Tasks

Verification for every group: serve the repository root with `python3 -m http.server` and read the page in a browser.

## 1. Structure and navigation

- [x] 1.1 Reorder the sections of `index.html` to hero, why revenue, how it works, markets, verify, how it differs, roadmap, FAQ, final call to action, with empty shells for the new blocks; verify the order by scrolling the served page
- [x] 1.2 Rename the section ids to `how`, `markets` and `verify` and update the three references in the script; verify the drill-down still loads its lists when scrolled into view
- [x] 1.3 Replace the header with anchors to Markets, How it works and Verify, a repository link and a "Trade" link to `trade.html`; verify each anchor moves the page to its block at desktop and phone width

## 2. Hero

- [x] 2.1 Rewrite the hero copy: tagline, one sentence on what is traded and that every number traces down to transactions; remove the status line, the attention-markets sentence and the second paragraph; verify against the "Hero shows the latest print" requirement
- [x] 2.2 Change the hero rendering in the script to show the `APPS` index, the data day and a "verified" link to `#verify`, without the Merkle root; verify the served hero shows `APPS 31.35` and 2026-11-30 and the link moves to the verify block
- [x] 2.3 Reduce the hero actions to "Trade APPS on devnet" (primary, to `trade.html`, market name from the `HERO` constant) and "Check a number yourself" (to `#verify`); verify two actions and that the primary one is visually dominant

## 3. Why revenue

- [x] 3.1 Add the block with its claim heading and three statements: tokens price unlocks, $80.8M in the four weeks to 2026-11-30 at 4.6x the network (DefiLlama), and the tracked total with protocol and sector counts filled by the script from the values the board already computes; verify the third statement shows $32.6M, 59 and eleven and shows a load message, not a stored value, when the index file is renamed away

## 4. How it works

- [x] 4.1 Rewrite the heading to the fact-and-bet claim, rewrite the three steps in plain terms ("once a day" instead of "once per print"), and add a link to the trading page; verify the block has no control that opens or simulates a position
- [x] 4.2 Restructure the example: profit case first and prominent, the minimum-lot line under it, the loss case as one line; verify the figures $2,650, $156.75, $26.50, 40.43, 27.12 and the dates against the "Perp explanation with a static example" requirement
- [x] 4.3 Remove the provisional wording from the example prose while keeping the mark on the leverage value in the parameter table; verify the mark is still there

## 5. Markets and verify

- [x] 5.1 Give the markets block its claim heading and label, a one-sentence definition of the index as a share of tracked revenue, and the single provisional legend; verify the board, the chart and every provisional mark render as before
- [x] 5.2 Give the verify block its claim heading and label and an introduction in terms of a "revenue record"; verify a full pass sector → protocol → day → transaction link still works
- [x] 5.3 Replace "print" and "row" in every reader-facing string of the script, including loading and error messages; verify with a search of the served page text that "print" does not appear outside the FAQ, and that a renamed index file produces the "daily index could not be loaded" message

## 6. How it differs, roadmap, FAQ, final call to action

- [x] 6.1 Reduce the landscape block to two comparisons under a claim heading and remove the Colosseum search item; verify both named projects keep their links
- [x] 6.2 Replace the status block with the roadmap: `APPS` perp on devnet live, `LAUNCH` next, prediction markets later; verify only `APPS` is presented as live
- [x] 6.3 Add the FAQ as five `<details>` elements with answers of at most two sentences; verify the three FAQ scenarios of the spec and that the word "print" is defined here once
- [x] 6.4 Add the final call to action with its heading, the "Trade APPS on devnet" action and links to the one-pager and the repository; verify the one-pager link opens rendered Markdown

## 7. Integration check

- [x] 7.1 Read the served page top to bottom at desktop and phone width: nine blocks in order, headings readable as a pitch on their own, no form, no wallet control, no console errors, no request to a non-public service
- [x] 7.2 Run `openspec validate revise-landing-copy --strict` and see it pass

## Workflow follow-up

- Publish the page only on the day the devnet program and `trade.html` exist.
- Set the project name constant before publishing.
- Archive the change after review.
