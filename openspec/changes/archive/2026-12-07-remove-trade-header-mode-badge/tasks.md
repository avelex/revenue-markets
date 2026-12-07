# Tasks

## 1. Remove the header mode badge

- [x] 1.1 In `frontend/src/trade/TradeHeader.tsx`, remove the `tr-net-badge` from the header and from the mobile menu, and drop the `badge` and `title` fields of `DISCLOSURE` that become unused; verify `pnpm --dir frontend typecheck` passes and `grep -rn "tr-net-badge" frontend/src/trade` finds nothing
- [x] 1.2 In `frontend/src/styles.css`, remove the `.tr-net-badge` rule and its selector in the 768px media query; verify `grep -n "tr-net-badge" frontend/src/styles.css` finds nothing

## 2. Check the page

- [x] 2.1 Run `pnpm --dir frontend test` and `pnpm --dir frontend build`; verify both pass
- [x] 2.2 Open `/trade` and `/trade?mode=simulation` at 1440, 390 and 320px wide, with the mobile menu open at 390 and 320px; verify no mode badge appears in the header or the menu, the status bar states the mode in both modes, the header does not overflow, and the console has no error

## Workflow follow-up

- Archive the change after review.
