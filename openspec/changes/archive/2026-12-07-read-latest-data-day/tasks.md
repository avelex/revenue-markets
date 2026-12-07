# Tasks

## 1. Pointer file and command

- [x] 1.1 Add `--latest <day>` to `indexer/index.py`: run `check(day)`, refuse a day earlier than the current pointer, write nothing for the same day, otherwise write `data/latest.json` as `{"data_day": "<day>"}`; cover later, earlier, same and invalid day in `demo()` on a temporary directory; verify `python3 indexer/index.py --test` passes
- [x] 1.2 Create `data/latest.json` for 2026-11-30 with the command; verify `python3 indexer/index.py --latest 2026-11-30` then exits 0 and `git status` shows only the new file

## 2. Loader

- [x] 2.1 Add `latestPrint()` to `frontend/src/lib/data.ts`: pointer with `cache: "no-cache"`, then the index file, rejecting when the days differ, memoised per page load; verify with unit tests using a stubbed `fetch`: normal load, pointer 404, index 404, day mismatch, and one pointer request for two calls
- [x] 2.2 Use it in `Landing.tsx` and `Trade.tsx`, with the error sentence of design decision 2; replace the date in the `Hero.tsx` skeleton with a placeholder; remove `DAY` from `config.ts`; verify `grep -rn "\bDAY\b" frontend/src` finds only `localnet.test.ts` and `pnpm --dir frontend typecheck` passes
- [x] 2.3 Read the day from `data/latest.json` in `seed.test.ts`; verify `pnpm --dir frontend test` passes and makes no network request

## 3. In the browser

- [x] 3.1 Check `/` and `/trade?mode=simulation` at 1440, 390 and 320px: values equal to before the change, the hero skeleton holds its layout while loading; verify by comparing the hero and board values with `data/2026-11-30/index.json`
- [x] 3.2 Block `data/latest.json`, then `data/2026-11-30/index.json`, on both pages; verify each shows the daily index error with no value and no date, and `/trade` offers a reload
- [x] 3.3 Point `data/latest.json` at a day with another index file in a scratch copy of `data/`, or by serving a modified response; verify both pages show that day's values with no code change, then restore the pointer

## 4. Documentation

- [x] 4.1 Replace "The page shows one fixed data day" in `CLAUDE.md` and the `DAY` sentence in `README.md` with the pointer and `--latest`; verify no text in either file still names `DAY` in `config.ts`
- [x] 4.2 Run `openspec validate read-latest-data-day`, `pnpm --dir frontend test`, `pnpm --dir frontend build`; verify all pass and `frontend/dist/data/latest.json` exists

## Workflow follow-up

- Archive the change after review.
