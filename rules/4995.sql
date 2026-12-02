-- Helius Staked SOL (4995): pool tokens minted or sent to the stake pool's fee account (epoch fee and withdrawal fees)
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_token_account = 'C1mXWyT6CpiatsC2ob4tTTdT6nHJBVmcPzrV5oAXXDT5'
    AND token_mint_address = 'he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A'
  GROUP BY 1, 2, 3
)
