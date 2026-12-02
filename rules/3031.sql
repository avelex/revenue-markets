-- MetaMask Wallet (3031): transfers into the four fee wallets, not sent or signed by one of them
WITH tx AS (
  SELECT block_date AS day, tx_id, CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner IN ('47YRE7eLAdYzvGqSH1XLg2o8xUtywk7sS5BKv1oR4Y7i', 'HbBHuvgWoChfztoqz2izLRF5mSoLKQXfU68kueBmhcmL', '4cLUBQKZgCv2AqGXbh8ncGhrDRcicUe3WSDzjgPY2oTA', '8ZCzZnSxhbZp2oBGYYUeXMwqHCsAweXdgvyqNrAzGHWV')
    AND COALESCE(tx_signer, '') NOT IN ('47YRE7eLAdYzvGqSH1XLg2o8xUtywk7sS5BKv1oR4Y7i', 'HbBHuvgWoChfztoqz2izLRF5mSoLKQXfU68kueBmhcmL', '4cLUBQKZgCv2AqGXbh8ncGhrDRcicUe3WSDzjgPY2oTA', '8ZCzZnSxhbZp2oBGYYUeXMwqHCsAweXdgvyqNrAzGHWV') AND COALESCE(from_owner, '') NOT IN ('47YRE7eLAdYzvGqSH1XLg2o8xUtywk7sS5BKv1oR4Y7i', 'HbBHuvgWoChfztoqz2izLRF5mSoLKQXfU68kueBmhcmL', '4cLUBQKZgCv2AqGXbh8ncGhrDRcicUe3WSDzjgPY2oTA', '8ZCzZnSxhbZp2oBGYYUeXMwqHCsAweXdgvyqNrAzGHWV')
  GROUP BY 1, 2, 3
)
