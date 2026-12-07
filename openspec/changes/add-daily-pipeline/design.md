# Design

## Context

- The steps exist as separate commands: `indexer/rows.py <day>`, `indexer/index.py <day>`, `index.py --check <day>`, `REM_DAY=<day> pnpm --dir frontend ops:publish`, `index.py --latest <day>`, `pnpm --dir frontend ops:keep`. Each of the last four is safe to repeat. `rows.py` writes only the records that do not exist.
- `indexer/dune.py` raises `RuntimeError` for every failure: a rejected HTTP request, a network error, a timeout while polling, and a query the service ran and reported as failed. `rows.build_day` catches `RuntimeError` and writes a record marked missing. `call()` already retries HTTP 429 four times and never repeats a `POST` after a network error, because a second execution would be charged.
- `indexer/index.py <day>` fetches the DefiLlama series for the provisional history; without it the statistic cannot be built and the command fails.
- `dune.used()` returns the credits used in the billing period.
- The repository is public. A Vercel project is connected to it through Vercel's Git integration and deploys every push to `main` to https://rem-kohl.vercel.app/. Read from that site on 2026-12-07: `/`, `/data/2026-11-30/index.json`, `/data/2026-11-30/rows.jsonl` and `/registry/protocols.json` answer 200, so the builder follows the symlinks; `/trade` answers 404; a missing data file answers 404; data files are served with `cache-control: public, max-age=0, must-revalidate`. A push made with a workflow's `GITHUB_TOKEN` does not start another GitHub workflow; Vercel's integration is not a workflow.
- The seven secrets are in the repository's `Publisher` environment, which has no protection rule and no branch restriction. The repository itself holds no secret. `frontend/public/data` and `frontend/public/registry` are symlinks out of `frontend/`, so the build needs the whole checkout.
- Operator keys are 64-number JSON arrays in `onchain/.keys/`; the commands read them from `REM_KEYS`.
- Local tool versions: Python 3.14, Node 26, pnpm 9.6. The pipeline code uses nothing newer than Python 3.9 syntax.

## Goals / Non-Goals

**Goals:**
- A data day reaches the chain and the page with no person involved, and a failure leaves a state the next run continues from.
- The same command runs on a laptop and in the workflow; the workflow adds only setup, secrets and the deploy.
- A network error never freezes a missing record.

**Non-Goals:**
- A long-running service, liquidations, or repricing quotes between prints.
- Moving `data/` out of the repository or out of the site build.
- Alerts other than GitHub's notice of a failed run.
- Any use of the admin key by automation.

## Decisions

### 1. The sequence lives in `indexer/daily.py`, the workflow is thin

`daily.py` computes the due days and runs the existing commands as subprocesses, in the spec's order, with a `git add data/<day>` / `git commit` / `git push` after the check and again after the pointer. It stops at the first non-zero exit and prints the day and the step. Options: `--dry-run`, `--from <day>`, `--max-days` (default 3), `--credit-cap` (default 3600 of the plan's 4000), `--no-push` for a local run.

The due days are `pointer + 1 .. today(UTC) - 2`, cut to `--max-days`. This function and the stop-at-first-failure loop are pure and tested in `--test` with stubbed steps.

Alternative considered: the order written as workflow steps. It cannot loop over days cleanly, cannot be run or tested locally, and puts the project's most important ordering in YAML.

### 2. Two commits per day, pushed straight to `main`

After the check: `data: revenue records and index of <day>`. After `--latest`: `data: latest data day is <day>`. Both are made by `github-actions[bot]` with the workflow's token and `contents: write`. This keeps the spec's order visible in history: files, then (on-chain) print, then pointer. `daily.py` refuses to commit when the staged paths are not all under `data/`.

A push can be rejected when a person pushed to `main` during the run. `daily.py` then runs `git pull --rebase` once and pushes again; data commits touch only new paths and `data/latest.json`, so a conflict is not expected, and a second rejection is a failure.

### 3. Unreachable versus rejected in `dune.py`

Two subclasses of `RuntimeError`: `Rejected` for a query the service ran and reported as failed (`QUERY_STATE_FAILED`, `CANCELLED`, `EXPIRED`) and for HTTP 400 on the execute request; `Unavailable` for everything else (network errors, timeouts, 5xx, 401/402/403, 429 after its retries, no completion within the wait). Unknown causes are `Unavailable`: the safe side is to write no record.

`rows.py --strict <day>` lets `Unavailable` end the protocol without a record, continues with the other protocols, and exits non-zero at the end naming the protocols left. Without `--strict` the behavior is today's: every failure becomes a missing record, which is the operator's explicit acceptance of a gap. `daily.py` always passes `--strict`.

Retrying is what `call()` already does: status polls and result pages are `GET` requests and are repeated; the execute `POST` is repeated only for 429, where the service refused before starting. No new retry loop is added around an execution, because repeating it could charge twice. The repetition across runs comes from the next daily run, which creates only the records that are still absent.

### 4. A day that cannot be finished blocks the days after it

Prints must be published in increasing order and a skipped day cannot be published later. So when a day has no index (tolerance exceeded), or its print is refused by the guard, the run stops and every later run stops at the same day until a person acts: the admin override for a guard refusal, `--from <later day>` to give a day up, or a run of `rows.py` without `--strict` to accept gaps. This is deliberate: skipping a day is a decision about the index, not something a schedule should take.

### 5. Vercel's Git integration deploys; the workflow does not

The site is published by the integration that already exists. The daily run pushes twice per day: the day's files, then the pointer. Each push deploys. The first deploy serves the new day's files next to a pointer that still names the previous day, so the page is unchanged; the second deploy, made after the print is on-chain, moves the page. The spec's order (files public, print, page) therefore holds with no deploy step, no deploy workflow and no Vercel secret in the run.

`frontend/vercel.json` adds one thing: rewrites of `/trade` and of unknown page addresses to `/index.html`, written so that paths under `/data/`, `/registry/` and `/assets/` are not rewritten and a missing file there stays a 404. Confirmed form: `{"rewrites": [{"source": "/((?!data/|registry/|assets/).*)", "destination": "/index.html"}]}`. Vercel's own guide on 404s of deployed projects gives this negative-lookahead catch-all (there for `api/`) with the destination `/index.html`. That an existing file is served before the rewrite is applied is not stated in the pages found; it is checked on the deployed site in task 4.3.

The redundant first deploy of each day is accepted; an ignored-build rule to save it is not added.

Unverified until the first real run: that a push authored by `github-actions[bot]` is deployed by the integration. If it is not, the fallback is to deploy from the workflow with the Vercel CLI (`vercel pull`, `vercel build --prod`, `vercel deploy --prebuilt --prod`) using the three `VERCEL_*` secrets that already exist, and to set `git.deploymentEnabled` to `false` in `vercel.json`, the setting Vercel documents for an external pipeline. That fallback is a follow-up, not part of the tasks.

Alternative considered: deploy only from the workflow. It was the plan while the repository was private and before the integration was seen to follow the symlinks. It needs a second workflow, three more secrets in the run and a rule to keep the two paths from deploying the same commit, for an order that the pointer already gives.

### 6. The workflow

`daily.yml`: `schedule: 0 2 * * *` and `workflow_dispatch` with inputs `dry_run` and `from_day`; `concurrency: daily` without cancelling a running job; `timeout-minutes: 120`; `permissions: contents: write`; `environment: Publisher`, which is where the secrets are. Steps: checkout with full history of `main`, Python 3.12, Node 24 and pnpm 9 with the lockfile, `pnpm --dir frontend install --frozen-lockfile`, write the three key secrets to `$RUNNER_TEMP/keys/*.json` with mode 600 and export `REM_KEYS`, then `python3 indexer/daily.py`. The Dune key is passed as `DUNE_API_KEY`. The endpoint is public devnet, the commands' default; `REM_RPC` is not passed, because an unset secret arrives as an empty string and would replace the default. The key step also checks that each key file is a 64-number array and says only whether it is.

Secrets read by the job: `DUNE_API_KEY`, `REM_PUBLISHER_KEY`, `REM_MAKER_A_KEY`, `REM_MAKER_B_KEY`. The `Publisher` environment should be restricted to the `main` branch in its settings, so that a workflow file on another branch cannot use it; that is an owner step.

02:00 UTC with `D = T - 2` leaves 26 hours between the end of the data day and the queries, the lag the `sector-index` spec fixes.

## Risks / Trade-offs

- **GitHub's schedule is late or skips a day** → the next run catches up, since due days are computed from the pointer.
- **Dune is unreachable for days** → days accumulate; three per run clears a backlog, and the credit cap stops a run that would exhaust the plan.
- **The queue stops on one day** (decision 4) → the failed run's last line says which day, which step and which of the three ways out apply.
- **Keys in repository secrets** → devnet keys with a little SOL and test USDC; the admin key is not there. A mainnet deployment needs a different custody and is out of scope.
- **The publisher or a maker runs out of devnet SOL** → `ops:publish` already fails before sending and says so; topping up is an owner step.
- **`data/` grows by about 1.3 MB a day** in the repository and in every site build → acceptable for months; moving data to its own origin is a later change.
- **Secrets in a public repository** → they are environment secrets, the workflow starts only by schedule and by hand, and it has no `pull_request` or `pull_request_target` trigger. Until the environment is restricted to `main`, a collaborator's branch could reference it.
- **A bot's push is not deployed by Vercel** → seen at the first real run; the fallback is in decision 5.
