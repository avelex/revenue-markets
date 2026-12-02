-- Trojan (4293): SOL received by the bot and terminal fee wallets and USDC received by the terminal wallets, less SOL the bot wallet pays to two or more recipients in one transaction
WITH tx AS (
  SELECT day, tx_id, mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT CAST(block_time AS date) AS day, tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(balance_change AS INT256) AS raw
    FROM solana.account_activity
    WHERE address IN ('9yMwSPk9mrXSN7yDHUuZurAh1sjbJsfpUqjZ7SvVtdco', '92Med3qeK7duC5iiYsHX38H2f2twJfRsSx93oNrza2VH', '2jwHNxavSoMZMEDbT1eV9PcPt5dDcayCqM6MkgaPpmWQ', '65gDv7pZQCZELsNpNYSFEBtNFpWZAbxmRFB6BGMqFkHH', 'BWgb8wR1FEGiu1jCDSKuHKf752W27b4iN6SvoNCiK4qp', '8jgg7moFJkHyTtAv9M6RBSPMp2oXeXhuiUMKW8YbYCWn')
      AND address_prefix IN ('9y', '92', '2j', '65', 'BW', '8j')
      AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
      AND tx_success AND token_mint_address IS NULL AND balance_change > 0
    UNION ALL
    SELECT block_date, tx_id, token_mint_address, CAST(amount AS INT256)
    FROM tokens_solana.transfers
    WHERE block_date = DATE '{{day}}' AND action = 'transfer' AND token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
      AND to_owner IN ('92Med3qeK7duC5iiYsHX38H2f2twJfRsSx93oNrza2VH', '2jwHNxavSoMZMEDbT1eV9PcPt5dDcayCqM6MkgaPpmWQ', '65gDv7pZQCZELsNpNYSFEBtNFpWZAbxmRFB6BGMqFkHH', 'BWgb8wR1FEGiu1jCDSKuHKf752W27b4iN6SvoNCiK4qp', '8jgg7moFJkHyTtAv9M6RBSPMp2oXeXhuiUMKW8YbYCWn')
    UNION ALL
    SELECT block_date, tx_id, 'So11111111111111111111111111111111111111112', -CAST(SUM(amount) AS INT256)
    FROM tokens_solana.sol_transfers
    WHERE block_date = DATE '{{day}}' AND from_owner = '9yMwSPk9mrXSN7yDHUuZurAh1sjbJsfpUqjZ7SvVtdco'
      AND to_owner NOT IN ('DrXMnPrFSiHA4JKKrSktTbAFrfvQCixHKvD7zGHxkzJP', 'CvdzGdvw9P4eo1wHFCESKqKCtZ3yMaKVydfMJpyKv4pr')
    GROUP BY block_date, tx_id
    HAVING COUNT(*) >= 2
  )
  GROUP BY 1, 2, 3
)
