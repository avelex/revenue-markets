-- Binance Staked SOL (5135): pool tokens minted or sent to the stake pool's fee account (epoch fee and withdrawal fees)
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_token_account = '3ZC6mkJr9hnFSrVHzXXcPopw3SArgKGm8agcah1vhy2Z'
    AND token_mint_address = 'BNso1VUJnh4zcfpZa6986Ea66P6TCp59hvtNJ8b1X85'
  GROUP BY 1, 2, 3
)
