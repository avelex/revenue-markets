# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

REM: perpetual markets on Solana where a trader goes long or short a sector's share of protocol revenue. The repository holds the data pipeline that produces the daily sector index, the web application that shows it, and the three on-chain programs in `onchain/`: `oracle-print` publishes the daily index, `perp-market` trades against it, and `test-faucet` hands out the test USDC that trading on devnet needs. The programs are tested end to end by a local-validator scenario that drives the page's on-chain client (`frontend/src/trade/chain/`). `/trade` runs in one of two modes: `Devnet` (that client, against the programs on devnet) or `Simulation` (the local simulation in `frontend/src/trade/mockClient.ts`).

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
python3 indexer/index.py --check 2026-11-30            # recompute index, window revenue and root from the records and compare; offline
python3 indexer/index.py --latest 2026-11-30           # point data/latest.json at that day after --check passes; never moves it back
```

`rows.py <day>`, `ranges.py` and `verify.py` run Dune queries and spend credits; `DUNE_API_KEY` comes from the environment or `.env`. Do not run them to "check something". The `--test` forms and `merkle.py` are offline.

On-chain programs (`onchain/`, Rust, Anchor 1.2.2, Solana CLI 4.1.2):

```sh
cargo check --manifest-path onchain/Cargo.toml   # type-check the three programs, no Anchor CLI needed
cd onchain && anchor build                       # target/deploy/*.so and target/idl/*.json
pnpm --dir frontend gen:chain                    # after anchor build: program clients from target/idl into frontend/src/trade/chain/generated
cd onchain && anchor localnet --skip-build       # local validator with the three programs, on 127.0.0.1:8899
REM_LOCALNET=1 pnpm --dir frontend exec vitest run src/trade/chain/localnet.test.ts   # bootstrap it, then claim test USDC, deposit, quote, open, reduce, close, withdraw, then a second print, keeper and funding
```

Each data day, after `index.py`, in this order (devnet by default; `REM_RPC`, `REM_KEYS`, `REM_DRY_RUN=1`):

```sh
python3 indexer/index.py --check <day>
REM_DAY=<day> pnpm --dir frontend ops:publish   # publish_print with onchain/.keys/publisher.json; skips a day already on-chain
pnpm --dir frontend ops:keep                    # settle_funding and settle_trader in every market, then the quotes of maker-a.json and maker-b.json
python3 indexer/index.py --latest <day>         # the page shows that day from its next load
```

Both send devnet transactions; do not run them to "check something" (`REM_DRY_RUN=1` sends nothing). They never create a key and never take the admin key.

The daily run does the whole sequence for every due data day (the days after `data/latest.json`, up to two days before today in UTC), oldest first:

```sh
python3 indexer/daily.py --test
python3 indexer/daily.py --dry-run      # due days and steps; no query, no transaction, no file
python3 indexer/daily.py                # spends Dune credits, sends devnet transactions, commits and pushes data/ to main
```

`.github/workflows/daily.yml` runs it at 02:00 UTC with the secrets of the `Publisher` environment: `DUNE_API_KEY`, `REM_PUBLISHER_KEY`, `REM_MAKER_A_KEY`, `REM_MAKER_B_KEY` (the `VERCEL_*` secrets there are unused). Vercel deploys every push to `main` to https://rem-kohl.vercel.app/; `frontend/vercel.json` holds the rewrite for `/trade`.

The local scenario needs a fresh validator: it creates the oracle and the markets, which exist once per cluster. Restart `anchor localnet` before running it again. Without `REM_LOCALNET`, `pnpm --dir frontend test` skips it and makes no network request. `src/trade/chain/seed.test.ts` (`REM_SEED=devnet`) runs the same bootstrap once against devnet and spends the deployer's devnet SOL.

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
frontend/                 reads those files with fetch; on /trade in Devnet mode also a Solana RPC endpoint; no key
```

Rules that are not visible from one file:

- **Rows are frozen.** A line of `rows.jsonl` is, byte for byte, a leaf of the Merkle tree. A row that exists is never rewritten, and reformatting the file changes the root.
- **A rule's identity is the hash of the text Dune returns**, not of the local `.sql` file. After the first print a changed rule is a new rule with its own query and `effective_from` (`publish.py --new-rule <id> <day>`, refused for a day that already has a row of the protocol); `publish.py --before-launch` is the only in-place rewrite.
- **`SECTORS` in `registry/check.py` is append-only.** Its order is the tie-break of index rounding and the order of the print.
- **Index values are integers in units of 0.0001 percentage point** (313508 is 31.35 pp) and the sectors sum to 1,000,000.
- **The order of a data day is fixed** (`STEPS` in `indexer/daily.py`): records, index, check, push of `data/<day>`, print, pointer, push of the pointer, keeper. Records are public before the print; the page moves only after it.
- **A day that cannot be finished blocks the later days.** Prints go in increasing order and a skipped day is never published later, so giving a day up is a person's decision: admin override for a guard refusal, `daily.py --from <later day>`, or `rows.py <day>` without `--strict`.
- **An unreachable Dune writes no record in the daily run** (`rows.py --strict`, `Unavailable` in `dune.py`); only a query the service rejected (`Rejected`) or a hash mismatch marks a record missing. Without `--strict` every failure marks it missing, and a record is never rewritten.
- **The window is 14 days.** `WINDOW` exists in both `indexer/index.py` and `frontend/src/config.ts`.
- **The page shows the day `data/latest.json` names**, read before the index file (`latestPrint()` in `lib/data.ts`); no day is built into the page. `index.py --latest <day>` moves the pointer. `localnet.test.ts` keeps its own fixed day.

### Frontend

Vite, React 19, TypeScript, React Router: `/` is the landing page, `/trade` the trading page (loaded on demand), anything else a not-found page.

- `landing/Landing.tsx` is the only place that loads data at start. Blocks receive a `Loaded<T>` (`loading`, `error` or `ready`) as props and do not call `fetch`, so a block can be rendered with fixture data from outside. `Verify` loads on demand and takes its loaders as props with real defaults.
- Styles are one global `src/styles.css` with CSS custom properties as tokens; class names in JSX refer to it. No CSS modules, no Tailwind, no component library.
- Charts are hand-drawn SVG. `components/LineChart.tsx` draws at the measured width of its container (`useWidth`), so one SVG unit is one CSS pixel and text keeps its size. Follow that for new charts; a fixed `viewBox` scaled by CSS shrinks labels on phones.
- `frontend/public/data` and `registry` are symlinks to the repository root. The build copies their targets into `dist/`.
- `/trade` runs in one of two modes, picked by the `mode` query parameter and otherwise by `TRADE_MODE` in `config.ts`. `Simulation` uses `trade/mockClient.ts` and makes no network request beyond the data files. `Devnet` imports `trade/chain/devnet.ts` with `import()`, so `/` and Simulation never download Solana code; that client reads `DEVNET_RPC` and gets transactions signed by the wallet. The page holds no key. `VITE_RPC_URL`, `VITE_TEST_USDC_MINT` and `VITE_VIEW_PAYER` point a development server at a local validator.
- Both clients implement `TradeClient` in `trade/contract.ts`: reads are synchronous from a snapshot, writes return promises. `trade/chain/generated/` is rendered by `gen:chain` and is not edited by hand.

## Specs come first

The project uses OpenSpec. `openspec/specs/<capability>/spec.md` is the behavior contract; work arrives as a change under `openspec/changes/` (proposal, spec delta, design, tasks) and is archived into the specs when done. Read the spec of a capability before changing its code, and check `openspec list` for a change in flight that already covers the files you are about to touch.

- Artifacts are written in English. Commits use the conventional commit style.
- A `MODIFIED` requirement in a delta must carry every scenario of the current requirement; to drop a scenario, remove the requirement and add its replacement.
- Vocabulary the `landing-page` spec fixes for text shown to a visitor: "daily index", not "print"; "revenue record", not "row"; coverage is "major Solana protocols", never "all".

## Verifying interface work

A passing build does not show that the page is right. Acceptance for the landing page is its spec plus what a browser renders: check at 1440, 390 and 320px wide, with the keyboard, and with a data file blocked to see the error states. The skills in `.claude/skills/` (`better-interface` and the `better-*` set, `state-machine`) are the review standard for interface changes.
