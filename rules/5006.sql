-- DEXTools (5006): transfers into the three listing fee wallets
WITH tx AS (
  SELECT block_date AS day, tx_id, CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner IN ('4sdKYA9NLD1XHThXGPTmFE973mNs1UeVkCH4dFL3Wgho', 'e24SXSTq1AkusXQEKgZW389taxTTzSuGF8JQqjhbTfc', 'Hz77efVEvgUHUN55WAY97BiEEFg3DbgYBiCNo4UrQx9r')
  GROUP BY 1, 2, 3
)
