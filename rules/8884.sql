-- Nullmask (8884): ProtocolFeeCharged (SOL) and TokenFeeCharged self-CPI events of the Solana pool + ZEC from the rewards distributor to the team wallet
WITH events AS (
  SELECT block_date AS day, tx_id, data
  FROM solana.instruction_calls
  WHERE block_date = DATE '{{day}}'
    AND executing_account = 'Ee6we6Bnbok55FzHfa8fU8td7NDwbKa1qgLehP4iH1Uj' AND is_inner AND tx_success
    AND bytearray_substring(data, 1, 16) IN (0xe445a52e51cb9a1db9c92d1cb5b6292f, 0xe445a52e51cb9a1dd8ca51d5a79a0916)
)
, tx AS (
  SELECT day, tx_id, mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT day, tx_id, 'So11111111111111111111111111111111111111112' AS mint,
           CAST(bytearray_to_bigint(bytearray_reverse(bytearray_substring(data, 50, 8))) AS INT256) AS raw
    FROM events WHERE bytearray_substring(data, 9, 8) = 0xb9c92d1cb5b6292f AND bytearray_length(data) = 57
    UNION ALL
    SELECT day, tx_id, to_base58(bytearray_substring(data, 17, 32)),
           CAST(bytearray_to_bigint(bytearray_reverse(bytearray_substring(data, 82, 8))) AS INT256)
    FROM events WHERE bytearray_substring(data, 9, 8) = 0xd8ca51d5a79a0916 AND bytearray_length(data) = 89
    UNION ALL
    SELECT block_date, tx_id, token_mint_address, CAST(amount AS INT256)
    FROM tokens_solana.transfers
    WHERE block_date = DATE '{{day}}'
      AND to_owner = 'FrXTvkebakR2oNctgsHz1yeijmu9wTZifL3FmffJP5xJ'
      AND from_owner = 'HuBMeYW3aDn8BH65fo8xxbP4oiexyup8udzKyccgi8Ga'
      AND token_mint_address = 'A7bdiYdS5GjqGFtxf17ppRHtDKPkkRqbKtR27dxvQXaS'
  )
  GROUP BY 1, 2, 3
)
