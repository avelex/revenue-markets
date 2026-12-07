# Design

## Context

- `DAY` is read in three places of the page: `Landing.tsx` (path of the index file and the error sentence), `Trade.tsx` (the same) and `Hero.tsx` (the day printed in the loading skeleton). Every other block takes the day from `print.data_day` of the loaded file. `seed.test.ts` also imports `DAY`; `localnet.test.ts` has its own constant.
- `lib/data.ts` holds the loaders (`json`, `jsonl`, `rowsOf`). `Landing.tsx` starts its loads once per page load and passes `Loaded<T>` to the blocks, which do not call `fetch`. `Trade.tsx` has its own `loadBoard()`.
- `frontend/public/data` is a symlink to `data/`, so a file added to `data/` is served in development and copied into `dist/` by the build.
- In Devnet mode the index value and its day shown in the ticker come from the chain; the index file supplies history and the registry view. `prevIndex` in `chain/snapshot.ts` already tolerates a file whose day differs from the on-chain day.
- `add-print-publisher` adds `check(day)` to `indexer/index.py`.

## Goals / Non-Goals

**Goals:**
- A later data day reaches the page by changing one published file.
- The pointer and the index file cannot silently disagree.

**Non-Goals:**
- Choosing an earlier day in the page.
- Deciding when the pointer moves relative to the on-chain print.
- Cache configuration of a particular host.

## Decisions

### 1. One loader in `lib/data.ts`

`latestPrint()` fetches `/data/latest.json`, then `/data/<day>/index.json`, and rejects when `print.data_day` differs from the pointer's day. It is memoised per page load like the existing loads, so `/` and `/trade` share one request when a visitor moves between them. `Landing.tsx` and `Trade.tsx` call it in place of building the path from `DAY`. The blocks keep receiving `Loaded<Print>`; none of them changes its props.

The pointer is fetched with `cache: "no-cache"`: it is the one file whose content changes under a fixed address, and a revalidation request for 30 bytes costs nothing. Index files keep the default, since a day's file does not change.

Alternative considered: have the build write the day into the bundle. That keeps a rebuild per day and leaves the bundle and the data free to disagree when they are deployed separately.

### 2. Error sentences without a day

The loader rejects with one sentence a visitor reads, "The daily index could not be loaded.", for all three causes (pointer, index file, day mismatch); the cause goes to the console, as `named()` in `Landing.tsx` does today. `Trade.tsx` drops the day from its message. The landing-page vocabulary rule holds: "daily index", never "print".

### 3. The hero skeleton shows a bar, not a date

`Hero.tsx` prints `Data day ${DAY}` while loading. With no built-in day there is nothing true to print, so the skeleton gets a placeholder of the same width, like the value next to it.

### 4. The pointer is `{"data_day": "<day>"}` and `index.py --latest <day>` writes it

JSON with one field, so a later field does not need a new file. `--latest` runs `check(day)`, reads the current pointer, exits non-zero for an earlier day, zero without writing for the same day, and otherwise writes the file with a trailing newline. It is a mode of `index.py` because it reuses `check` and belongs to the same step of the daily sequence.

The initial `data/latest.json` names 2026-11-30, the day the page shows today, so this change does not move what a visitor sees.

### 5. Seed reads the pointer

`seed.test.ts` reads `data/latest.json` with `readFileSync` instead of importing `DAY`. `localnet.test.ts` keeps its fixed day: the scenario asserts values of 2026-11-30.

## Risks / Trade-offs

- **The pointer moves before the print is on-chain** and Devnet mode shows history of a day the chain does not have yet → out of scope here; the pipeline moves the pointer after publication, and `prevIndex` already handles the mismatch.
- **A host caches the pointer** → `cache: "no-cache"` forces revalidation from the browser; host-level caching is checked in the hosting change.
- **One more request before the first index value** → the file is tiny and same-origin; the skeleton covers the wait.
- **`--latest` depends on the unarchived `add-print-publisher`** → implement after it is merged.
