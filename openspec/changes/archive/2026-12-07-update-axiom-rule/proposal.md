# Proposal

## Why

Axiom's revenue record for 2026-12-03 states -$334,783, and its records for 2026-12-04 to 2026-12-06 are about $90,000 to $110,000 a day too high. The rule `rules/6049.sql` knows two cashback wallets. On 2026-12-03 Axiom moved 7,982 SOL from them to a third, `AxiomRM2kX8uUAw3R5ZqKvvgnkN8uwvTTZw5BvYNs5uY` (two transfers, read from Dune: 7,211.76 SOL and 770.24 SOL). The rule counted that move as cashback paid to users, and since then it does not deduct the cashback the new wallet pays. DefiLlama's adapter already lists the third wallet and reports $169,955 for 2026-12-03.

The print for 2026-12-03 is on-chain with an `APPS` index of 27.08 where about 28.26 was right. That cannot be changed. What can be stopped is the error entering every later record: the daily run builds 2026-12-07 on 2026-12-09 at 02:00 UTC.

## What Changes

- **A second rule for Axiom.** The rule text gains the third cashback wallet, both as a payer of cashback and as an account whose receipts are not cashback. It is published as a new public Dune query and registered with effective-from 2026-12-07, the first day without a record. The first rule stays in the registry and on Dune for the days before.
- **`publish.py --new-rule <id> <effective-from>`.** The tool can so far only create a protocol's first rule or rewrite it before launch. The new mode publishes the current rule text as a new query and appends it to the protocol's rules.
- **A rule cannot take effect on a day that has a record.** The new mode refuses an effective-from day for which a record of that protocol exists, since that record would keep the earlier rule while the registry claims the later one.
- **The error is stated where a reader looks.** `README.md` gets a short list of known errors in published records: protocol, days, size, cause, and that the records and the print stay as published. `research/dune-rules.md` records the finding.
- The entry's public source moves to the adapter commit that contains the third wallet.

Out of scope: rewriting any record or print; a daily comparison with DefiLlama that would have caught this on the day (the next change); a general way to follow address changes of protocols.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `protocol-registry`: adds that a later rule's effective-from day must be a day without a row of that protocol.

## Impact

- `rules/6049.sql`, `registry/protocols.json` (second rule and source commit of entry `6049`), `indexer/publish.py`, `README.md`, `research/dune-rules.md`.
- Dune: creating a query costs nothing; checking the new text against DefiLlama for two days costs a few credits.
- The `APPS` index stays about 1.2 percentage points low while 2026-12-03 is in the window (until data day 2026-12-16), partly offset by the three overstated days. Records from 2026-12-07 on are right.
- Must be merged and pushed before 2026-12-09 02:00 UTC.
