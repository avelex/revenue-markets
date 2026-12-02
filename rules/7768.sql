-- Terminal (7768): SOL balance increases of the fee and cashback wallets, less the cashback wallet's decreases; top-ups from the fee wallet to the cashback wallet are not income
WITH moves AS (
  SELECT CAST(block_time AS date) AS day, tx_id, SUM(IF(address = 'J5XGHmzrRmnYWbmw45DbYkdZAU2bwERFZ11qCDXPvFB5', balance_change, 0)) AS main_change,
         SUM(IF(address = 'DoAsxPQgiyAxyaJNvpAAUb2ups6rbJRdYrCPyWxwRxBb', balance_change, 0)) AS cashback_change
  FROM solana.account_activity
  WHERE address IN ('J5XGHmzrRmnYWbmw45DbYkdZAU2bwERFZ11qCDXPvFB5', 'DoAsxPQgiyAxyaJNvpAAUb2ups6rbJRdYrCPyWxwRxBb') AND address_prefix IN ('J5', 'Do')
    AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
    AND tx_success
  GROUP BY 1, 2
)
, tx AS (
  SELECT day, tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(change AS INT256) AS raw
  FROM (
    SELECT day, tx_id, GREATEST(main_change, 0) + IF(main_change < 0 AND cashback_change > 0, 0, cashback_change) AS change
    FROM moves
  )
  WHERE change <> 0
)
