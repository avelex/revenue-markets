-- Privacy Cash (6642): fee field of the pool program's transact instructions (bytes 497-504), in the withdrawn mint
WITH tx AS (
  SELECT day, tx_id, mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT block_date AS day, tx_id,
           IF(bytearray_substring(data, 1, 8) = 0xd995828fdd34fc77, 'So11111111111111111111111111111111111111112', account_arguments[8]) AS mint,
           CAST(bytearray_to_uint256(bytearray_reverse(bytearray_substring(data, 497, 8))) AS INT256) AS raw
    FROM solana.instruction_calls
    WHERE block_date = DATE '{{day}}'
      AND executing_account = '9fhQBbumKEFuXtMBDw8AaQyAjCorLGJQiS3skWZdQyQD'
      AND bytearray_substring(data, 1, 8) IN (0xd995828fdd34fc77, 0x9a42f4cc4ee1a397)
      AND tx_success
  )
  WHERE raw > INT256 '0'
  GROUP BY 1, 2, 3
)
