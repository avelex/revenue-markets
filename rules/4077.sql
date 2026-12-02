-- Jupiter Perpetual Exchange (4077): tokens the perps program sends to Jupiter's fee wallet (its 25% of pool fees)
WITH tx AS (
  SELECT block_date AS day, tx_id, CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner = '7JQeyNK55fkUPUmEotupBFpiBGpgEQYLe8Ht1VdSfxcP'
    AND outer_executing_account = 'PERPHjGBqRHArX4DySjwM6UJHiR3sWAatqfdBS2qQJu'
  GROUP BY 1, 2, 3
)
