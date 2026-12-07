# Proposal

## Why

Every step of a data day now exists as a command (`rows.py`, `index.py`, `--check`, `ops:publish`, `--latest`, `ops:keep`), but a person has to run them in order on their own machine, and the page is not published anywhere. The index on devnet is a week behind for that reason. One more thing stands in the way of an unattended run: a network error while a rule's query is running writes a revenue record marked missing, and a record is never rewritten, so a timeout would damage a day for good.

## What Changes

- **Daily run.** One command, `python3 indexer/daily.py`, takes every data day between the pointer and `T - 2`, oldest first, through the whole sequence: revenue records, index file, check, commit and push of the day's files, print publication, pointer, commit and push of the pointer, keeper. It stops at the first step that fails and leaves everything before it in place, so the next run continues from there.
- **Schedule.** A GitHub Actions workflow runs that command every day at 02:00 UTC and on manual start, with a dry-run input and a starting-day input. Runs do not overlap. A failed run fails the workflow, which sends GitHub's failure notice.
- **A query service that cannot be reached no longer creates a record.** A failed request is retried; if the service still cannot be reached, no record is written for that protocol and the run stops. A record is marked missing only when the service ran the query and reported an error, or when the query text does not match the rule's hash. **BREAKING** for the `revenue-indexer` requirement "Failed query yields a missing row".
- **Limits.** A run handles at most three data days and stops before a day when the Dune credits used in the billing period exceed a cap.
- **Published site.** The page is already built and deployed by the Vercel project connected to the repository, on every push to `main`. This change adds what that site lacks: a direct link to `/trade` shows the trading page instead of not-found, and a data file that does not exist still returns not-found from the host. The daily run's push of the pointer is what publishes a new day.
- **Keys in the run.** The publisher and maker keys and the Dune key come from the secrets of the repository's `Publisher` environment, are written to files outside the checkout for the duration of the job, and the admin key is not among them.

Out of scope: moving data out of the repository, a custom domain, mainnet, alerts beyond GitHub's own notice, and repricing maker quotes between prints.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `daily-operations`: adds the daily run (order, catch-up, where it stops, limits, schedule, secrets).
- `revenue-indexer`: "Failed query yields a missing row" is replaced by two requirements that separate a query the service rejected from a service that could not be reached.
- `web-app`: adds the published site: what is deployed, when, and how a missing data file answers.

## Impact

- New: `indexer/daily.py`, `.github/workflows/daily.yml`, `frontend/vercel.json`.
- Changed: `indexer/dune.py` and `indexer/rows.py` (error classes, retries, `--strict`), `README.md`, `CLAUDE.md`.
- The repository is public and a Vercel project is connected to it through Vercel's Git integration; the site is https://rem-kohl.vercel.app/. Observed there on 2026-12-07: the build follows the symlinks to `data/` and `registry/` and serves their files, a missing data file answers 404, and `/trade` opened directly answers 404.
- The Git integration stays the only deploy path. The order the specs require holds without a deploy step in the workflow: the page shows the day the pointer names, and the run pushes the pointer only after the print is on-chain. The push of a day's files deploys a site that still shows the previous day.
- Secrets are in the `Publisher` environment of a public repository: a pull request from a fork does not receive them, and the workflow is started only by the schedule and by hand.
- Dune: about 71 credits per data day, so about 2,200 a month of the 4,000 in the plan.
- Owner steps outside the code are done: the Vercel project and the secrets `DUNE_API_KEY`, `REM_PUBLISHER_KEY`, `REM_MAKER_A_KEY`, `REM_MAKER_B_KEY` in the `Publisher` environment. The three `VERCEL_*` secrets there are not used by this change; they are the fallback of design decision 5. Remaining: devnet SOL on the publisher and the makers.
