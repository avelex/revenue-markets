-- Closer (9102): BUY fee of the FillEvent log lines the Closer program writes in settle_fill
WITH fills AS (
  SELECT DISTINCT block_date AS day, tx_id, log_messages
  FROM solana.instruction_calls
  WHERE block_date = DATE '{{day}}'
    AND executing_account = 'CLoseukDtTCoUe5ECMjiLABYTCtC94qJz9LpN8tSHPM4' AND tx_success
    AND bytearray_substring(data, 1, 8) = 0xc5518732bf03ab4b
)
, log_lines AS (
  -- last_runtime: the runtime line before this one, i.e. the program that was running (settle_fill makes no CPI)
  SELECT f.day, f.tx_id, l.msg,
         last_value(CASE WHEN regexp_like(l.msg, '^Program [1-9A-HJ-NP-Za-km-z]{32,44} (invoke \[|consumed |success$|failed)') THEN l.msg END)
           IGNORE NULLS OVER (PARTITION BY f.tx_id ORDER BY l.idx ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING) AS last_runtime
  FROM fills f CROSS JOIN UNNEST(f.log_messages) WITH ORDINALITY AS l(msg, idx)
)
, events AS (
  SELECT day, tx_id, TRY(from_base64(split_part(substr(msg, 15), ' ', 1))) AS ev
  FROM log_lines
  WHERE msg LIKE 'Program data: DVkp5Gmy%' AND last_runtime LIKE 'Program CLoseukDtTCoUe5ECMjiLABYTCtC94qJz9LpN8tSHPM4 invoke [%'
)
, tx AS (
  SELECT day, tx_id, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' AS mint, CAST(SUM(fee) AS INT256) AS raw
  FROM (
    SELECT day, tx_id, bytearray_to_bigint(bytearray_reverse(bytearray_substring(ev, 74, 8))) AS fee
    FROM events WHERE bytearray_substring(ev, 1, 8) = 0x0d5929e469b22d70
  )
  WHERE fee > 0
  GROUP BY 1, 2
)
