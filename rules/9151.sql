-- Jupiter YOLO (9151): win fee entries (kind 04) of the program's self-CPI ledger events, in JupUSD
WITH tx AS (
  SELECT day, tx_id, 'JuprjznTrTSp2UFa3ZBUFgwdAmtZCq4MQCwysN55USD' AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM (
    SELECT block_date AS day, tx_id, bytearray_to_bigint(bytearray_reverse(bytearray_substring(data, 90, 8))) AS amount
    FROM solana.instruction_calls
    WHERE block_date = DATE '{{day}}'
      AND executing_account = 'yoLovHV5eT4DNPMG2Bu1NLmq8nVygEAPrNT1Rx6vWFA' AND is_inner AND tx_success
      AND bytearray_substring(data, 1, 16) = 0xe445a52e51cb9a1dd01500d0e9956df6 AND bytearray_length(data) = 146
      AND bytearray_substring(data, 17, 1) = 0x04
  )
  WHERE amount > 0
  GROUP BY 1, 2
)
