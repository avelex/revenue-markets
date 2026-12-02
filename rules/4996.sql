-- Jupiter Staked SOL (4996): pool tokens minted or sent to the stake pool's fee account (epoch fee, deposit and withdrawal fees)
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_token_account = 'GbvFCpMqKX65gQ8KNeob9JUAL7vHCHFSg8YN5bnpPT8g'
    AND token_mint_address = 'jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v'
  GROUP BY 1, 2, 3
)
