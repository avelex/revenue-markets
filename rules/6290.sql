-- Meteora Dynamic Bonding Curve (6290): protocol fee of swap events taken in the quote token (SOL, USDC and JUP pools)
WITH configs AS (
  SELECT account_config AS config, MAX(account_quote_mint) AS mint,
         MAX(CAST(JSON_EXTRACT_SCALAR(config_parameters, '$.ConfigParameters.collect_fee_mode') AS INT)) AS collect_fee_mode
  FROM meteora_solana.dynamic_bonding_curve_call_create_config
  GROUP BY 1
)
, tx AS (
  SELECT day, tx_id, mint, CAST(SUM(fee) AS INT256) AS raw
  FROM (
    SELECT s.evt_block_date AS day, s.evt_tx_id AS tx_id, c.mint, CAST(JSON_EXTRACT_SCALAR(s.swap_result, '$.SwapResult.protocol_fee') AS DECIMAL(38,0)) AS fee
    FROM meteora_solana.dynamic_bonding_curve_evt_evtswap s
    JOIN configs c ON c.config = s.config
    WHERE s.evt_block_date = DATE '{{day}}' AND s.evt_executing_account = 'dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN'
      AND c.mint IN ('So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN')
      AND NOT (COALESCE(c.collect_fee_mode, 0) = 1 AND s.trade_direction = 1)  -- fee in the base token
  )
  WHERE fee > 0
  GROUP BY 1, 2, 3
)
