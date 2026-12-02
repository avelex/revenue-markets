-- Sanctum Infinity (4368): INF minted to Sanctum by withdrawProtocolFeesV2
WITH tx AS (
  SELECT day, tx_id, '5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm' AS mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT block_date AS day, tx_id, CAST(bytearray_to_uint256(bytearray_reverse(bytearray_substring(from_base58(inner_instructions[1].data), 2, 8))) AS INT256) AS raw
    FROM solana.instruction_calls
    WHERE block_date = DATE '{{day}}'
      AND executing_account = '5ocnV1qiCgaQR8Jb8xWnVbApfaygJ8tNoZfgPwsgx9kx'
      AND data = 0x19 AND tx_success
  )
  GROUP BY 1, 2
)
