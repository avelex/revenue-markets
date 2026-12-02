-- ORE Protocol (6893): SOL balance increases of the protocol wallet
WITH tx AS (
  SELECT CAST(block_time AS date) AS day, tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(SUM(balance_change) AS INT256) AS raw
  FROM solana.account_activity
  WHERE address = '45db2FSR4mcXdSVVZbKbwojU6uYDpMyhpEi7cC8nHaWG' AND address_prefix = '45'
    AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
    AND tx_success AND balance_change > 0
  GROUP BY 1, 2
)
