-- Anoncoin (7706): partner fees claimed from Meteora's pool authority by Anoncoin's claimer
WITH tx AS (
  SELECT block_date AS day, tx_id, CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner = 'BKPxAdgwPHXE3ZPZt5XsAovDgUaUufHgZnSAZ3eRWQNW' AND from_owner = 'FhVo3mqL8PW5pH5U2CN4XE33DokiyZnUwuGpH2hmHLuM'
  GROUP BY 1, 2, 3
)
