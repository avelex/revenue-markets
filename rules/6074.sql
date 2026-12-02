-- LaunchLab (6074): protocol fee of trade events, in the pool's quote token
WITH pools AS (
  SELECT pool, MAX(quote_mint) AS quote_mint
  FROM (
    SELECT account_pool_state AS pool, account_quote_mint AS quote_mint FROM raydium_solana.raydium_launchpad_call_initialize
    UNION ALL
    SELECT account_pool_state, account_quote_mint FROM raydium_solana.raydium_launchpad_call_initialize_v2
    UNION ALL
    SELECT account_pool_state, account_quote_mint FROM raydium_solana.raydium_launchpad_call_initialize_with_token_2022
  )
  GROUP BY 1
)
, tx AS (
  SELECT t.evt_block_date AS day, t.evt_tx_id AS tx_id, p.quote_mint AS mint, CAST(SUM(t.protocol_fee) AS INT256) AS raw
  FROM raydium_solana.raydium_launchpad_evt_tradeevent t
  JOIN pools p ON p.pool = t.pool_state
  WHERE t.evt_block_date = DATE '{{day}}' AND t.protocol_fee > 0
  GROUP BY 1, 2, 3
)
