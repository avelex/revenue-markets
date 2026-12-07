# Tasks

## 1. Unreachable versus rejected

- [x] 1.1 Add `Rejected` and `Unavailable` (subclasses of `RuntimeError`) to `indexer/dune.py` and raise them as design decision 3 classifies; verify with cases added to `dune.py`'s `test()` for a failed execution state, HTTP 400, HTTP 503, HTTP 402, a network error and a wait that times out
- [x] 1.2 Add `--strict` to `indexer/rows.py`: an `Unavailable` protocol gets no record, the others are still built, the exit status is non-zero and the protocols left are named; without `--strict` the behavior is unchanged; verify in `rows.py --test` that a strict run leaves no record for the unreachable protocol, that a second run with a working query creates only that record, and that a `Rejected` query writes a missing record in both modes
- [x] 1.3 Verify `python3 indexer/rows.py --test`, `python3 indexer/dune.py` and `python3 indexer/index.py --test` pass and make no network request

## 2. The daily run

- [x] 2.1 Create `indexer/daily.py` with the due-day computation (`pointer + 1 .. today - 2`, `--from`, `--max-days`) and the step loop that stops at the first failure and names day and step; verify in `daily.py --test` with stubbed steps: nothing due, two days due in order, five days due cut to three, `--from` skipping a day, a failure in the publication leaving later steps and days unrun
- [x] 2.2 Wire the real steps: `rows.py --strict`, `index.py`, `--check`, commit and push of `data/<day>`, `ops:publish`, `--latest`, commit and push of `data/latest.json`, `ops:keep`; refuse a commit whose staged paths are not all under `data/`; one `git pull --rebase` and retry on a rejected push; `--no-push` for a local run; verify in `--test` on a temporary git repository that the two commits hold only `data/` paths and that staged files elsewhere stop the run
- [x] 2.3 Add the credit cap: read `dune.used()` before each day and stop above `--credit-cap`; verify in `--test` with a stubbed `used` that no step of that day runs
- [x] 2.4 Add `--dry-run`: list days and steps, run no query, send nothing, change no file; verify `python3 indexer/daily.py --dry-run` on the repository prints the due days and leaves `git status` unchanged

## 3. Scheduled workflow

- [x] 3.1 Create `.github/workflows/daily.yml` as design decision 6 describes (schedule, manual inputs, concurrency, permissions, `environment: Publisher`, timeout, setup, key files in `$RUNNER_TEMP`, the run); verify the file parses as YAML, passes `actionlint` if it is installed, and that no step echoes a secret
- [x] 3.2 After the workflow is on `main`, verify on GitHub with a manual start and `dry_run` set: the job enters the `Publisher` environment, installs dependencies, finds the key files, lists the due days and changes nothing; record the run's link in the change (done 2026-12-07: https://github.com/avelex/revenue-markets/actions/runs/47781331452, three key files ok, due 2026-12-01 to 2026-12-03, no query needed)

## 4. Published site

- [x] 4.1 Confirm the rewrite syntax against Vercel's documentation and note the confirmed form in `design.md`
- [x] 4.2 Add `frontend/vercel.json` with rewrites to `/index.html` that leave `/data/`, `/registry/` and `/assets/` alone; verify with `vercel build` locally, or by serving the build output with the same rule applied, that `/trade` and `/trade.html` return the application and `/data/1999-01-01/index.json` returns 404
- [x] 4.3 After the change is pushed to `main`, verify on https://rem-kohl.vercel.app/: `/` and `/trade` open by direct link at 1440, 390 and 320px, the hero shows the pointer's day, `/trade?mode=simulation` trades, `/data/latest.json` answers 200 and `/data/1999-01-01/index.json` answers 404; record the site address in `README.md` (checked 2026-12-07 after the push: every item; the simulated trade was driven in a headless browser with the test wallet: deposit 1,000, long 0.5 APPS, close, withdraw 1,000, no console error)

## 5. Documentation

- [x] 5.1 Describe the daily run in `README.md` (architecture diagram, Run it, Trust assumptions) and `CLAUDE.md` (Commands, the rules for a failed day from design decision 4, the list of secrets by name); verify `python3 indexer/daily.py --dry-run` runs as written
- [x] 5.2 Run `openspec validate add-daily-pipeline`, the offline Python tests, `pnpm --dir frontend test`, `pnpm --dir frontend typecheck` and `pnpm --dir frontend build`; verify all pass

## Workflow follow-up

- Owner: restrict the `Publisher` environment to the `main` branch (Settings → Environments → Publisher → Deployment branches).
- Owner: commit the data days built by hand (2026-12-01 to 2026-12-06) so the first runs publish them without spending credits, and check the devnet SOL of the publisher and the makers.
- Owner: start the workflow by hand without `dry_run` for the first real run, read its log to the end, and check that Vercel deployed the pointer commit made by the bot. If it did not, the fallback of design decision 5 becomes a small follow-up change.
- Archive the change after review.
