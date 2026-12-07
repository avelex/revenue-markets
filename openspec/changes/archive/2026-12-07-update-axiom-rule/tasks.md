# Tasks

## 1. Publishing a later rule

- [x] 1.1 Add the row check to `indexer/publish.py` as a pure function (entry, effective-from day, data directory -> why it is refused, or nothing) and cover it in a `--test` mode: no rule yet, day not after the last rule, a row on the day, a row on a later day, accepted; verify `python3 indexer/publish.py --test` passes offline
- [x] 1.2 Add `--new-rule <id> <day>`: run the check, create the query as the first-rule path does, read the text back, append `{query_id, sha256, effective_from}` and save; verify by reading the code path against the first-rule path and that `python3 registry/check.py --test` still passes

## 2. Axiom's second rule

- [x] 2.1 Add `AxiomRM2kX8uUAw3R5ZqKvvgnkN8uwvTTZw5BvYNs5uY` to the cashback leg of `rules/6049.sql` (payer and excluded receiver) and update the file's first comment line; verify the diff against the first rule's published text (query 9232001) is that wallet only
- [x] 2.2 Compare the new text with DefiLlama: `python3 indexer/verify.py 2026-12-04 2026-12-05 20 6049`; verify both days are within 5% and note the result and the credits in `research/dune-rules.md`
- [x] 2.3 Register it: `python3 indexer/publish.py --new-rule 6049 2026-12-07`, and set the entry's source commit to the adapter commit that lists the third wallet; verify `python3 registry/check.py`, `python3 indexer/rows.py --check-texts` (both rules of 6049 match their hashes) and that `rule_in_force` gives the first rule for 2026-12-06 and the second for 2026-12-07

## 3. Disclosure

- [x] 3.1 Add "Known errors in published records" to the trust section of `README.md` with Axiom's four days, our figure and DefiLlama's for each, the cause, the two transfers and the effect on the `APPS` index; record the finding in `research/dune-rules.md`; verify every number against `data/<day>/rows.jsonl` and the Dune result
- [x] 3.2 Run `openspec validate update-axiom-rule` and the offline Python tests; verify all pass

## Workflow follow-up

- Push to `main` before 2026-12-09 02:00 UTC, so that the daily run builds 2026-12-07 with the second rule.
- After that run, check Axiom's record of 2026-12-07 against DefiLlama.
- Archive the change after review.
