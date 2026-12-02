-- GODL protocol (7024): SOL balance increases of the protocol wallet
WITH tx AS (
  SELECT CAST(block_time AS date) AS day, tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(SUM(balance_change) AS INT256) AS raw
  FROM solana.account_activity
  WHERE address = '5epGzdW6veQwLQiQs1L45uUQ8jdSLQHWL8RbC7uTWVY3' AND address_prefix = '5e'
    AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
    AND tx_success AND balance_change > 0
  GROUP BY 1, 2
)
