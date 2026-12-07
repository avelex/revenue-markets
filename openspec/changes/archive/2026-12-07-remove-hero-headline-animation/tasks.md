# Tasks

## 1. Remove the headline animations

- [x] 1.1 In `frontend/src/landing/Hero.tsx`, delete `useLiquidType` and the headline's `ref`, `className="mo-lt__type"` and `data-moment`, and drop imports that become unused; verify `pnpm --dir frontend typecheck` passes
- [x] 1.2 Delete `frontend/public/assets/moments/`; verify `grep -rn "moments\|mo-lt" frontend/src frontend/index.html` finds nothing
- [x] 1.3 In `frontend/src/styles.css`, exclude `h1` from the `rise` entrance of `.hero-copy` and keep the delays of the eyebrow, the sentence and the action; verify in a browser that on reload the headline is in place from the first paint while the other three still rise

## 2. Check the page

- [x] 2.1 Run `pnpm --dir frontend test` and `pnpm --dir frontend build`; verify both pass
- [x] 2.2 Open `/` at 1440, 390 and 320px wide; verify the headline does not move on load or under the pointer, the network log has no request for `/assets/moments/`, and the console has no error

## Workflow follow-up

- Archive the change after review.
