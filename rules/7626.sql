-- Ave.ai (7626): SOL transferred into the fee wallet in transactions that name the Ave program and contain a DEX trade by someone else
WITH fee_in AS (
  SELECT block_date, tx_id, amount
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}' AND action = 'transfer'
    AND token_mint_address IN ('So11111111111111111111111111111111111111111', 'So11111111111111111111111111111111111111112')
    AND to_owner = '2416yFoX5ep69Ae8u4EoWN2b1jRMC8diygQDf4zqNAQG' AND (from_owner IS NULL OR from_owner <> '2416yFoX5ep69Ae8u4EoWN2b1jRMC8diygQDf4zqNAQG')
)
, program AS (
  SELECT DISTINCT tx_id FROM solana.account_activity
  WHERE address = 'AveaiuA1emN71q9mS2QQ9BEWNAAHmp8sHSvwLFHQjufM' AND address_prefix = 'Av' AND tx_success
    AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
)
, trades AS (
  SELECT DISTINCT tx_id FROM dex_solana.trades
  WHERE block_month = date_trunc('month', DATE '{{day}}') AND block_date = DATE '{{day}}'
    AND trader_id <> '2416yFoX5ep69Ae8u4EoWN2b1jRMC8diygQDf4zqNAQG'
    AND tx_id IN (SELECT tx_id FROM fee_in)
)
, tx AS (
  SELECT f.block_date AS day, f.tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(SUM(f.amount) AS INT256) AS raw
  FROM fee_in f
  JOIN program p ON p.tx_id = f.tx_id
  JOIN trades t ON t.tx_id = f.tx_id
  GROUP BY 1, 2
)
