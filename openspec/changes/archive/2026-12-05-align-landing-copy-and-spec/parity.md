# Parity

Each scenario of the two spec deltas, checked against the running page (Vite dev server, data day 2026-11-30) with a headless Chromium at 1440×900 and 390×844, on 2026-12-05.

## landing-page

| Requirement | Scenario | Status | Evidence |
| --- | --- | --- | --- |
| Page structure | Judge scrolls the page | Met | Blocks in DOM order: `hero`, `calc`, `markets`, `verify`, then the final call to action in the footer (`start`). |
| Page structure | Visitor jumps from the header | Met | Header "Markets" and "Verify" move their block to the top (64px, under the sticky header) and set `aria-current` on the link. |
| Page structure | Long form | Met | Footer links "One-pager: limitations, landscape and next steps"; the page lists no limitations, landscape or roadmap. No form or input on `/`. |
| Page structure | No examples link | Met | Header: Markets, Verify, GitHub, Start Trading. Mobile menu: Markets, Verify, GitHub, Start Trading. Footer: Markets, Verify, Start Trading, one-pager, repository, licence. No request for `examples.json`. |
| Hero shows the latest print | Print for 2026-11-30 | Met | Hero shows `APPS 31.35` and "Data day 2026-11-30"; no root is printed. |
| Hero shows the latest print | Sentence of the hero | Met | "Access 10+ sector revenue markets with zero trading fees and on-chain settlement." |
| Hero shows the latest print | Root leads to the drill-down | Met | The only link in the hero is "Start Trading"; the verify block is reached from the header. |
| Hero shows the latest print | Primary action | Met | Activating the hero's "Start Trading" opens `/trade`. |
| Claims match the published state | Invitation to trade | Met | Both actions say "Start Trading" and name no market or network. |
| Claims match the published state | Devnet is named | Met | Markets block: "APPS is the market open on devnet." Footer: "The market runs on Solana devnet." |
| Claims match the published state | Trading page missing | Publishing rule | Not checkable on the running page. The trading page is still a placeholder, so the page is not to be published yet. |
| Claims match the published state | Coverage wording | Met | One coverage statement: "major Solana protocols whose revenue can be computed from public chain data". No "all … protocols". No volume, user count or mainnet claim. |
| Headings carry the pitch | Visitor reads only the headings | Met | "An index is one sector's share of revenue" / "LAUNCH earns the largest share: 35.40 pp" / "You can check every revenue record down to the transaction" / "Take a side on a Solana sector's revenue". |
| Verify block offers only published days | Verify block for the index of 2026-11-30 | Met | Day choice offers 2026-11-17 to 2026-11-30, the 14 day folders under `data/`, and no other day. |
| Hero names Solana | First screen | Met | "Solana sector perps" in the hero, at 756px of 900 (1440 wide) and 600px of 844 (390 wide). |
| One name for the index unit | Unit in the markets heading | Met | "LAUNCH earns the largest share: 35.40 pp". |
| One name for the index unit | Unit across the page | Met | Rendered text of `/` contains no "points"; the worked note reads "roughly +3.1 pp". |
| Motion can be paused | Visitor pauses the diagram | Met | After one activation every animation of `.diff-dot` and `.flow-pulse` has `playState` "paused"; the label reads "Play animation". |
| Motion can be paused | Visitor resumes the diagram | Met | After a second activation every such animation is "running"; the label reads "Pause animation". |
| Motion can be paused | Keyboard | Met | Tab order: hero "Start Trading", the control, the markets chart. Enter and Space each toggle it. The control is 44px high and shows the 2px accent focus ring. |
| Motion can be paused | Reduced motion | Met | With `prefers-reduced-motion: reduce`, no animation runs inside `#flow` and the control has `display: none`. |

## web-app

| Requirement | Scenario | Status | Evidence |
| --- | --- | --- | --- |
| Trading page placeholder | Visitor opens the trading page before trading exists | Met | `/trade` shows "The trading page is not open yet" (tab title "The trading page is not open yet · REM") and "Back to the landing page" linking to `/`. |
| Trading page placeholder | No contradiction with the landing page | Met | `/trade` text: the title, "Until it opens, you can follow the sector indexes on the landing page." and the back link. It does not say the market is closed or that trading is not open. |
| Trading page placeholder | No trading controls | Met | No input, select, form or button on `/trade`. |

## Other checks from the tasks

- Markets chart SVG at 1440 and 390px is byte-identical before and after the removal of event marks.
- Screenshots of the calculation, markets and verify blocks at 1440 and 390px (reduced motion, to freeze the diagram) differ only in the sticky header that overlaps each block's top edge (the "Examples" link is gone) and in single anti-aliasing pixels of the native select carets, which sit at a different page offset now that the page is shorter.
- Every class used in a `className` has a rule, except `hero-text`, `nav` and `site-footer`, which had no rule before this change either.
- Peer series `#66666d` on `--surface` is 3.11:1. The accent line still leads at 1440 and 390px, so the peer line width stays 1.
