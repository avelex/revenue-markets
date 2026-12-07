# Design

## Context

- A rule is `{query_id, sha256, effective_from}` in `registry/protocols.json`; the rule in force for a day is the latest whose effective-from is not after it (`rule_in_force` in `indexer/rows.py`). For a published rule the text comes from Dune by `query_id`, so the first rule's text does not need to stay in the repository: `rules/6049.sql` holds the current text only.
- `indexer/publish.py` creates a query for an entry with no rule, or rewrites the last rule in place with `--before-launch`. It has no way to append a rule. No protocol has two rules yet.
- Axiom's records exist for 2026-11-17 to 2026-12-06 and are frozen; prints exist for 2026-11-30 to 2026-12-03.
- Confirmed on Dune (query 9258316): on 2026-12-03 `AxiomRXZ…` sent 7,211.76 SOL and `AxiomRYA…` 770.24 SOL to `AxiomRM2k…`, and from that day `AxiomRM2k…` pays out.
- The adapter at `DefiLlama/dimension-adapters` master lists the three cashback wallets and excludes all of them, the fee wallets and the referral vault as receivers.

## Goals / Non-Goals

**Goals:**
- Axiom's record of 2026-12-07 and later is built with the three wallets.
- Appending a rule is a command, not a hand edit of the registry.

**Non-Goals:**
- Correcting the records of 2026-12-03 to 2026-12-06 or the print of 2026-12-03.
- Detecting such changes automatically.

## Decisions

### 1. The rule text mirrors the adapter

`rules/6049.sql` adds `AxiomRM2k…` to `account_from IN (...)` and to `account_to NOT IN (...)` of the cashback leg. Nothing else changes, so the difference between the two rules is exactly the wallet.

### 2. Effective-from is 2026-12-07

It is the first day without a record. An earlier day would change nothing, because records are not rewritten, and would make the registry say that 2026-12-03 was built with a rule it was not built with.

### 3. `--new-rule <id> <day>` in `publish.py`

It checks that the entry has a rule, that the day is after the last rule's effective-from, and that `data/<day>/rows.jsonl` holds no row of the protocol for that day or any later day; then creates the query exactly as the first-rule path does, reads the text back, and appends the rule. The registry is saved right after the query is created, as today, so an interrupted run does not create a second query. The row check is a pure function with a test; the Dune calls are the existing ones.

### 4. The error is disclosed, not hidden

A "Known errors in published records" list in the README's trust section names Axiom, the four days, the amounts against DefiLlama, the cause and the on-chain consequence. The project's claim is that records can be checked; a record known to be wrong is said to be wrong in the same place.

## Risks / Trade-offs

- **The new text is wrong in another way** → before registering, the range form of the new text is compared with DefiLlama for 2026-12-04 and 2026-12-05 with `indexer/verify.py`; the rule is registered only if both days are within 5%.
- **Dune changes the text on save** → the hash is taken from the text read back, as for every rule; `rows.py --check-texts` is run afterwards.
- **The change lands after 2026-12-09 02:00 UTC** → the record of 2026-12-07 is then built with the first rule and frozen; the effective-from day moves to the next day without a record.
- **The same thing happens to another protocol** → not addressed here; the daily comparison is the next change.
