-- Sat Rush (8382): USDC the Satrush program sends to the treasury account
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner = 'FP7MRz61w5HEhFa3s4ifn26A3yQGHVdvPjhqu34jfQPt' AND token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
    AND outer_executing_account = 'satRushGBRY2vgapeTAkoxz26vL2cYqyPi6CnBj7Tco'
  GROUP BY 1, 2, 3
)
