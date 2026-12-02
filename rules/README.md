# Rules

`<DefiLlama id>.sql` is the body of a protocol's rule; the rule text is the body followed by `common.sql`, with `{{day}}` as the only parameter. The body must define a CTE `tx(day, tx_id, mint, raw)`:

- `day` is the UTC date of the block; one row per transaction and mint, `raw` is `CAST(... AS INT256)` in base units, negative allowed (a payout that reduces revenue);
- native SOL and wrapped SOL both use mint `So11111111111111111111111111111111111111112`;
- only amounts that moved on chain in that transaction. No fixed share, no price, no USD value;
- only raw, decoded and Spellbook tables. Nothing from `dune.*`, uploads or materialized views;
- the body starts with `-- Name (id): what is measured` and `WITH`.

Filters that decide the cost:

- `solana.account_activity`: always `address = '...'` together with `address_prefix = '<first two characters>'` (or both as IN lists), plus `block_time`.
- `tokens_solana.transfers`: `block_date = DATE '{{day}}'`, `to_owner` / `from_owner` / `to_token_account`.
- decoded tables: `evt_block_date = DATE '{{day}}'` for events, `call_block_date` for calls. Event columns are prefixed (`evt_tx_id`, `call_tx_id`).
- `dex_solana.trades`: `block_month = date_trunc('month', DATE '{{day}}') AND block_date = DATE '{{day}}'`.
- `solana.transactions` and `solana.instruction_calls` need `block_date` and are the most expensive.

Day bounds on a timestamp: `>= TIMESTAMP '{{day}} 00:00:00'` and `< TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY`.

In `tokens_solana.transfers` the native SOL mint is `So11111111111111111111111111111111111111111`; `amount` is UINT256. Map it to wrapped SOL.

The same text serves one day and a range: `indexer/ranges.py` rewrites the day filters, so write them exactly as above.
