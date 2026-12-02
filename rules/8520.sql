-- Phase Delegation (8520): pool tokens minted or sent to the stake pool's fee account (epoch fee and withdrawal fees)
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_token_account = 'HC77HUgE6XpEVnS6RtNwe1yf7a1BoBdQzdxyWrAsxVac'
    AND token_mint_address = 'aeroXvCT6tjGVNyTvZy86tFDwE4sYsKCh7FbNDcrcxF'
  GROUP BY 1, 2, 3
)
