-- Meteora DLMM (4148): protocol fee of swap events (after the host fee), in the pool's fee token
WITH e AS (
  SELECT evt_block_date AS day, evt_tx_id AS tx_id, "lbPair" AS pool, "swapForY" AS fee_on_x, CAST("protocolFee" AS INT256) AS fee
  FROM dlmm_solana.lb_clmm_evt_swap
  WHERE evt_block_date = DATE '{{day}}' AND evt_inner_executing_account = 'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo'
    AND "amountIn" IS NOT NULL  -- drops empty rows duplicated by Swap2Evt
  UNION ALL
  SELECT evt_block_date, evt_tx_id, lb_pair, fees_on_token_x, CAST(protocol_fee AS INT256)
  FROM dlmm_solana.lb_clmm_evt_swap2evt
  WHERE evt_block_date = DATE '{{day}}' AND evt_inner_executing_account = 'LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo'
)
, pools AS (
  SELECT pool, MAX(x) AS x, MAX(y) AS y
  FROM (
    SELECT COALESCE(account_lb_pair, "account_lbPair") AS pool, COALESCE(account_token_x_mint, "account_tokenXMint") AS x, COALESCE(account_token_y_mint, "account_tokenYMint") AS y
    FROM dlmm_solana.lb_clmm_call_swap WHERE call_block_date = DATE '{{day}}'
    UNION ALL
    SELECT COALESCE(account_lb_pair, "account_lbPair"), COALESCE(account_token_x_mint, "account_tokenXMint"), COALESCE(account_token_y_mint, "account_tokenYMint")
    FROM dlmm_solana.lb_clmm_call_swap2 WHERE call_block_date = DATE '{{day}}'
    UNION ALL
    SELECT account_lb_pair, account_token_x_mint, account_token_y_mint
    FROM dlmm_solana.lb_clmm_call_swap_exact_out WHERE call_block_date = DATE '{{day}}'
    UNION ALL
    SELECT account_lb_pair, account_token_x_mint, account_token_y_mint
    FROM dlmm_solana.lb_clmm_call_swap_exact_out2 WHERE call_block_date = DATE '{{day}}'
    UNION ALL
    SELECT account_lb_pair, account_token_x_mint, account_token_y_mint
    FROM dlmm_solana.lb_clmm_call_swap_with_price_impact WHERE call_block_date = DATE '{{day}}'
    UNION ALL
    SELECT account_lb_pair, account_token_x_mint, account_token_y_mint
    FROM dlmm_solana.lb_clmm_call_swap_with_price_impact2 WHERE call_block_date = DATE '{{day}}'
  )
  GROUP BY 1
)
, tx AS (
  -- LEFT JOIN: a pool without mints shows up as an unpriced asset instead of vanishing
  SELECT e.day, e.tx_id, IF(e.fee_on_x, p.x, p.y) AS mint, CAST(SUM(e.fee) AS INT256) AS raw
  FROM e LEFT JOIN pools p ON p.pool = e.pool
  WHERE e.fee > INT256 '0'
  GROUP BY 1, 2, 3
)
