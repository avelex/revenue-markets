# Proposal

## Why

The page shows the data day written in `DAY` in `frontend/src/config.ts`. Publishing a later daily index therefore needs a code edit and a commit by a person, which is the last manual step between a new index and the page, and the one a scheduled daily run cannot do safely. The page on devnet today shows 2026-11-30 while later days are being built.

## What Changes

- **Pointer file.** `data/latest.json` names the data day the page shows: `{"data_day": "2026-11-30"}`. It is a published file like the index files, served from the same place.
- **The page reads the pointer first.** The landing page and the trading page load `data/latest.json`, then the index file of the day it names. `DAY` is removed from `frontend/src/config.ts`. A later day needs no change to the page.
- **Failure states.** When the pointer cannot be loaded, or names a day whose index file cannot be loaded or states another day, the affected blocks say that the daily index could not be loaded and show no value. No day is built into the page as a fallback.
- **Before the day is known** the hero shows a placeholder where it now prints the built-in day.
- **A command moves the pointer.** `python3 indexer/index.py --latest <day>` writes the pointer after the index file check passes for that day, and refuses a day earlier than the one the pointer names.
- The devnet seed reads the day from the pointer instead of `DAY`.

Out of scope: when the pointer moves relative to the on-chain publication (the order belongs to the daily pipeline change), hosting and cache headers of a host, and showing a visitor a choice of earlier days.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `sector-index`: adds the pointer to the latest published data day and the rule for moving it.
- `landing-page`: "Values come from the published files" now says which day the page shows and what it does when the pointer fails.
- `trading-page`: "Daily index values come from published files" gains the same for `/trade`.

## Impact

- `frontend/src/lib/data.ts` (loading the pointer and the index it names), `frontend/src/landing/Landing.tsx`, `frontend/src/landing/Hero.tsx`, `frontend/src/trade/Trade.tsx`, `frontend/src/config.ts`, `frontend/src/trade/chain/seed.test.ts`.
- `indexer/index.py` (`--latest`), new file `data/latest.json`.
- `README.md` and `CLAUDE.md`: the rule "the page shows one fixed data day" is replaced.
- One more request per page load, for a file of about 30 bytes.
- Depends on `add-print-publisher` for `index.py --check`, which `--latest` reuses.
