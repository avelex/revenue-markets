-- Render Network BME (7966): RENDER burned by the burn wallet
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}' AND action = 'burn'
    AND from_owner = 'rbrnm7nPhfhBxPSh8qhRFrhB5MLnJGMNoyNQPvSi7vq'
    AND token_mint_address = 'rndrizKT3MK1iimdxRdWabcF7Zg7AR5T4nud4EkHBof'
  GROUP BY 1, 2, 3
)
