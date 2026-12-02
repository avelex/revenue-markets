-- GeckoTerminal (6724): transfers into the listing fee wallet
WITH tx AS (
  SELECT block_date AS day, tx_id, CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner = '3h5SPEzotUQDznpgCQev8jpDnBCtLkRj4PH997517C5j'
  GROUP BY 1, 2, 3
)
