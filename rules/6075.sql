-- Beezie (6075): fee field of USDC BuybackExecuted events + USDC transfers into the two marketplace fee wallets
WITH buybacks AS (
  SELECT block_date, tx_id, data, CAST(bytearray_to_uint256(bytearray_reverse(bytearray_substring(data, 65, 4))) AS BIGINT) * 32 AS mints_len
  FROM solana.instruction_calls
  WHERE block_date = DATE '{{day}}' AND executing_account = 'BZCjgSRmWWGijSDrSBEzx47Yx9WTvqrhWCff5kVA7VsM' AND tx_success
    AND bytearray_substring(data, 1, 16) = 0xe445a52e51cb9a1d966d9d0a7c1826bd
)
, tx AS (
  SELECT day, tx_id, mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT block_date AS day, tx_id, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' AS mint, CAST(bytearray_to_uint256(bytearray_reverse(bytearray_substring(data, 149 + mints_len, 8))) AS INT256) AS raw
    FROM buybacks
    WHERE bytearray_substring(data, 157 + mints_len, 32) = from_base58('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
    UNION ALL
    SELECT block_date, tx_id, token_mint_address, CAST(amount AS INT256)
    FROM tokens_solana.transfers
    WHERE block_date = DATE '{{day}}' AND token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
      AND to_owner IN ('ppUYoqfCmntA9MBtH5PjD1HS3WQQUw58PmpzbNA4e4p', 'DVNnFArZavoagFdyHyEYH9gmRRoma2vLW5dsy8Y2q9WR')
  )
  GROUP BY 1, 2, 3
)
