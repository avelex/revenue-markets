-- pump.fun (4449): bonding-curve event fee + Mayhem fee wallet inflow + app fee on web trades and orders
WITH fee_in AS (
  SELECT block_date, tx_id, to_owner, tx_signer, outer_executing_account, amount,
         CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner IN ('GesfTA3X2arioaHp8bbKdjG9vJtskViWACZoYvxp4twS',
                     'BNrYNyQZhdGRs8Rvi98WGTjhxab2wFTdGtVjW72RGyh4', 'KfHbT5Jrr5SV3CDkQVCLiSNWyVv5DmuVaCzbAHrzMFQ')
)
, app_in AS (
  SELECT * FROM fee_in
  WHERE to_owner <> 'GesfTA3X2arioaHp8bbKdjG9vJtskViWACZoYvxp4twS'
    AND tx_signer NOT IN ('BNrYNyQZhdGRs8Rvi98WGTjhxab2wFTdGtVjW72RGyh4', 'KfHbT5Jrr5SV3CDkQVCLiSNWyVv5DmuVaCzbAHrzMFQ')
    AND mint IN ('So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
)
, trades AS (
  SELECT tx_id, MAX(IF(trade_source = '6Vo3245eszAb5wuqEMw8mGdbfRUdKbHhDHP5LcaGuTAB', 1, 0)) AS is_app
  FROM dex_solana.trades
  WHERE block_month = date_trunc('month', DATE '{{day}}') AND block_date = DATE '{{day}}'
    AND tx_id IN (SELECT tx_id FROM app_in)
  GROUP BY 1
)
, tx AS (
  SELECT day, tx_id, mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT evt_block_date AS day, evt_tx_id AS tx_id,
           CASE WHEN quote_mint IS NULL OR quote_mint IN ('', '11111111111111111111111111111111') THEN 'So11111111111111111111111111111111111111112' ELSE quote_mint END AS mint,
           fee AS raw
    FROM pumpdotfun_solana.pump_evt_tradeevent
    WHERE evt_block_date = DATE '{{day}}' AND fee > 0
    UNION ALL
    SELECT block_date, tx_id, mint, amount FROM fee_in WHERE to_owner = 'GesfTA3X2arioaHp8bbKdjG9vJtskViWACZoYvxp4twS'
    UNION ALL
    SELECT f.block_date, f.tx_id, f.mint, f.amount
    FROM app_in f LEFT JOIN trades t ON t.tx_id = f.tx_id
    WHERE (f.outer_executing_account = 'Dsug6JqUcLJaTJCx7ufPREeHjnMakmVEAYSi5oaAEnzK' OR t.tx_id IS NOT NULL)
      AND COALESCE(t.is_app, 0) = 0
  )
  GROUP BY 1, 2, 3
)
