-- Sanctum Reserve (3388): SOL received by the Reserve's fee account in unstake transactions (Router fees not included)
WITH unstakes AS (
  SELECT call_tx_id AS tx_id FROM sanctum_unstake_solana.unstake_call_unstake WHERE call_block_date = DATE '{{day}}'
  UNION
  SELECT call_tx_id FROM sanctum_unstake_solana.unstake_call_unstakewsol WHERE call_block_date = DATE '{{day}}'
)
, tx AS (
  SELECT CAST(block_time AS date) AS day, tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(SUM(balance_change) AS INT256) AS raw
  FROM solana.account_activity
  WHERE address = 'EeQmNqm1RcQnee8LTyx6ccVG9FnR8TezQuw2JXq2LC1T' AND address_prefix = 'Ee'
    AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
    AND tx_success AND balance_change > 0
    AND tx_id IN (SELECT tx_id FROM unstakes)
  GROUP BY 1, 2
)
