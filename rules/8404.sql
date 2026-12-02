-- pump.fun Mobile App (8404): app fee inflow in mobile-app trades
WITH fee_in AS (
  SELECT block_date, tx_id, to_owner, tx_signer, outer_executing_account, amount,
         CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner IN ('BNrYNyQZhdGRs8Rvi98WGTjhxab2wFTdGtVjW72RGyh4', 'KfHbT5Jrr5SV3CDkQVCLiSNWyVv5DmuVaCzbAHrzMFQ')
)
, app_in AS (
  SELECT * FROM fee_in
  WHERE tx_signer NOT IN ('BNrYNyQZhdGRs8Rvi98WGTjhxab2wFTdGtVjW72RGyh4', 'KfHbT5Jrr5SV3CDkQVCLiSNWyVv5DmuVaCzbAHrzMFQ')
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
  SELECT f.block_date AS day, f.tx_id, f.mint, CAST(SUM(f.amount) AS INT256) AS raw
  FROM app_in f JOIN trades t ON t.tx_id = f.tx_id
  WHERE t.is_app = 1
  GROUP BY 1, 2, 3
)
