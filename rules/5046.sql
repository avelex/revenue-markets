-- Drift Staked SOL (5046): pool tokens minted or sent to the stake pool's fee account (epoch fee and withdrawal fees)
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_token_account = '4ipvqrPR7dvkRPJ9iHhAxY7NfcgCSrZw5KLH3K8aAbCM'
    AND token_mint_address = 'Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ'
  GROUP BY 1, 2, 3
)
