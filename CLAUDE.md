# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

REM: perpetual markets on Solana where a trader goes long or short a sector's share of protocol revenue. The repository holds the data pipeline that produces the daily sector index, the web application that shows it, and the two on-chain programs in `onchain/`: `oracle-print` publishes the daily index and `perp-market` trades against it. The programs have no tests and are not wired to the page: `/trade` still runs on the local simulation in `frontend/src/trade/mockClient.ts`.

## Commands

Frontend (`frontend/`, pnpm):

```sh
pnpm --dir frontend install
pnpm --dir frontend dev          # http://127.0.0.1:5173/
pnpm --dir frontend test         # vitest, once
pnpm --dir frontend exec vitest run src/lib/format.test.ts -t amount   # one test
pnpm --dir frontend typecheck
pnpm --dir frontend build        # typecheck, then frontend/dist
pnpm --dir frontend preview
```

There is no linter. Vite allows one dev or preview process per project: a second one fails with `Found another Vite dev process`, so reuse the one that is running.

Pipeline (Python, standard library only, run from the repository root):

```sh
python3 registry/check.py            # validate registry/protocols.json
python3 registry/check.py --test
python3 indexer/rows.py --test
python3 indexer/index.py --test
python3 indexer/merkle.py            # self-check
python3 indexer/rows.py --check-texts   # published Dune query texts still match their rule hashes
python3 indexer/rows.py 2026-11-30 [protocol id ...]   # writes data/<day>/rows.jsonl and data/<day>/tx/<id>.jsonl
python3 indexer/index.py 2026-11-30                    # writes data/<day>/index.json
```

`rows.py <day>`, `ranges.py` and `verify.py` run Dune queries and spend credits; `DUNE_API_KEY` comes from the environment or `.env`. Do not run them to "check something". The `--test` forms and `merkle.py` are offline.

On-chain programs (`onchain/`, Rust, Anchor 1.2.2, Solana CLI 4.1.2):

```sh
cargo check --manifest-path onchain/Cargo.toml   # type-check both programs, no Anchor CLI needed
cd onchain && anchor build                       # target/deploy/*.so and target/idl/*.json
```

`anchor build` needs the Anchor CLI version pinned in `onchain/Anchor.toml`; without it the command stops with `anchor-cli 1.2.2 ... is not installed` and `avm install 1.2.2` fixes that.

## Architecture

One direction of flow, each stage reading only the files of the stage before:

```
registry/protocols.json   59 protocols: id, sector, source, rules[{query_id, sha256, effective_from}]
rules/<id>.sql            the revenue rule of a protocol, published as a public Dune query (indexer/publish.py)
        |  indexer/rows.py
data/<day>/rows.jsonl     one revenue row per protocol and day; data/<day>/tx/<id>.jsonl lists its transactions
        |  indexer/index.py (+ merkle.py)
data/<day>/index.json     sector indexes, Merkle root over the 14-day window, window revenue, history
        |  symlinks frontend/public/data and frontend/public/registry
frontend/                 reads those files with fetch; no API, no RPC, no key
```

Rules that are not visible from one file:

- **Rows are frozen.** A line of `rows.jsonl` is, byte for byte, a leaf of the Merkle tree. A row that exists is never rewritten, and reformatting the file changes the root.
- **A rule's identity is the hash of the text Dune returns**, not of the local `.sql` file. After the first print a changed rule is a new rule with its own query and `effective_from`; `publish.py --before-launch` is the only in-place rewrite.
- **`SECTORS` in `registry/check.py` is append-only.** Its order is the tie-break of index rounding and the order of the print.
- **Index values are integers in units of 0.0001 percentage point** (313508 is 31.35 pp) and the sectors sum to 1,000,000.
- **The window is 14 days.** `WINDOW` exists in both `indexer/index.py` and `frontend/src/config.ts`.
- **The page shows one fixed data day**: `DAY` in `frontend/src/config.ts`. Publishing a later day means changing that constant.

### Frontend

Vite, React 19, TypeScript, React Router: `/` is the landing page, `/trade` a placeholder for the trading page, anything else a not-found page.

- `landing/Landing.tsx` is the only place that loads data at start. Blocks receive a `Loaded<T>` (`loading`, `error` or `ready`) as props and do not call `fetch`, so a block can be rendered with fixture data from outside. `Verify` loads on demand and takes its loaders as props with real defaults.
- Styles are one global `src/styles.css` with CSS custom properties as tokens; class names in JSX refer to it. No CSS modules, no Tailwind, no component library.
- Charts are hand-drawn SVG. `components/LineChart.tsx` draws at the measured width of its container (`useWidth`), so one SVG unit is one CSS pixel and text keeps its size. Follow that for new charts; a fixed `viewBox` scaled by CSS shrinks labels on phones.
- `frontend/public/data` and `registry` are symlinks to the repository root. The build copies their targets into `dist/`.

## Specs come first

The project uses OpenSpec. `openspec/specs/<capability>/spec.md` is the behavior contract; work arrives as a change under `openspec/changes/` (proposal, spec delta, design, tasks) and is archived into the specs when done. Read the spec of a capability before changing its code, and check `openspec list` for a change in flight that already covers the files you are about to touch.

- Artifacts are written in English. Commits use the conventional commit style.
- A `MODIFIED` requirement in a delta must carry every scenario of the current requirement; to drop a scenario, remove the requirement and add its replacement.
- Vocabulary the `landing-page` spec fixes for text shown to a visitor: "daily index", not "print"; "revenue record", not "row"; coverage is "major Solana protocols", never "all".

## Verifying interface work

A passing build does not show that the page is right. Acceptance for the landing page is its spec plus what a browser renders: check at 1440, 390 and 320px wide, with the keyboard, and with a data file blocked to see the error states. The skills in `.claude/skills/` (`better-interface` and the `better-*` set, `state-machine`) are the review standard for interface changes.
