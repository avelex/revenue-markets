-- PumpSwap (5936): protocol fee of buy and sell events, in the pool's quote token
WITH pools AS (
  SELECT pool, MAX(quote_mint) AS quote_mint FROM pumpdotfun_solana.pump_amm_evt_createpoolevent GROUP BY 1
)
, tx AS (
  SELECT e.day, e.tx_id, p.quote_mint AS mint, CAST(SUM(e.fee) AS INT256) AS raw
  FROM (
    SELECT evt_block_date AS day, evt_tx_id AS tx_id, pool, protocol_fee AS fee FROM pumpdotfun_solana.pump_amm_evt_buyevent
    WHERE evt_block_date = DATE '{{day}}' AND quote_amount_in IS NOT NULL AND protocol_fee > 0
    UNION ALL
    SELECT evt_block_date, evt_tx_id, pool, protocol_fee FROM pumpdotfun_solana.pump_amm_evt_sellevent
    WHERE evt_block_date = DATE '{{day}}' AND quote_amount_out IS NOT NULL AND protocol_fee > 0
  ) e
  JOIN pools p ON p.pool = e.pool
  GROUP BY 1, 2, 3
)
