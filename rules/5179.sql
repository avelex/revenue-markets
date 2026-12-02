-- Bybit Staked SOL (5179): pool tokens minted or sent to the stake pool's fee account (epoch fee and withdrawal fees)
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_token_account = 'HcacehDEp8W4wSdy2oi4HgVoSWwMJDr1kZwXUBSuFfKK'
    AND token_mint_address = 'Bybit2vBJGhPF52GBdNaQfUJ6ZpThSgHBobjWZpLPb4B'
  GROUP BY 1, 2, 3
)
