-- BONKbot (4227): SOL and tokens received by the fee wallet in transactions with a DEX trade by someone else, less SOL it sends to the referral wallet
WITH fee_in AS (
  SELECT CAST(block_time AS date) AS day, tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(balance_change AS INT256) AS raw
  FROM solana.account_activity
  WHERE address = 'ZG98FUCjb8mJ824Gbs6RsgVmr1FhXb2oNiJHa2dwmPd' AND address_prefix = 'ZG'
    AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
    AND tx_success AND balance_change > 0
  UNION ALL
  SELECT block_date, tx_id, token_mint_address, CAST(amount AS INT256)
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}' AND action = 'transfer' AND token_mint_address <> 'So11111111111111111111111111111111111111111'
    AND to_owner = 'ZG98FUCjb8mJ824Gbs6RsgVmr1FhXb2oNiJHa2dwmPd'
)
, trades AS (
  SELECT DISTINCT tx_id FROM dex_solana.trades
  WHERE block_month = date_trunc('month', DATE '{{day}}') AND block_date = DATE '{{day}}'
    AND trader_id <> 'ZG98FUCjb8mJ824Gbs6RsgVmr1FhXb2oNiJHa2dwmPd'
    AND tx_id IN (SELECT tx_id FROM fee_in)
)
, tx AS (
  SELECT day, tx_id, mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT f.day, f.tx_id, f.mint, f.raw FROM fee_in f JOIN trades t ON t.tx_id = f.tx_id
    UNION ALL
    SELECT block_date, tx_id, 'So11111111111111111111111111111111111111112', -CAST(amount AS INT256)
    FROM tokens_solana.sol_transfers
    WHERE block_date = DATE '{{day}}' AND action = 'transfer' AND from_owner = 'ZG98FUCjb8mJ824Gbs6RsgVmr1FhXb2oNiJHa2dwmPd' AND to_owner = '84DGj4Qpypcaa5uxdzphYzkutEUTvxLWSuWq3BoJLxkp'
  )
  GROUP BY 1, 2, 3
)
