-- Maestro (3019): native SOL transfers into the two fee wallets, less SOL they send to the referral relay wallet
WITH tx AS (
  SELECT day, tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT block_date AS day, tx_id, IF(to_owner = 'BNuebGMyAsrLytsS13whc3qUqbnM9mVwUJcumD31m5zA', -CAST(amount AS INT256), CAST(amount AS INT256)) AS raw
    FROM tokens_solana.sol_transfers
    WHERE block_date = DATE '{{day}}' AND action = 'transfer'
      AND ((to_owner IN ('MaestroUL88UBnZr3wfoN7hqmNWFi3ZYCGqZoJJHE36', 'FRMxAnZgkW58zbYcE7Bxqsg99VWpJh6sMP5xLzAWNabN') AND from_owner NOT IN ('MaestroUL88UBnZr3wfoN7hqmNWFi3ZYCGqZoJJHE36', 'FRMxAnZgkW58zbYcE7Bxqsg99VWpJh6sMP5xLzAWNabN'))
        OR (to_owner = 'BNuebGMyAsrLytsS13whc3qUqbnM9mVwUJcumD31m5zA' AND from_owner IN ('MaestroUL88UBnZr3wfoN7hqmNWFi3ZYCGqZoJJHE36', 'FRMxAnZgkW58zbYcE7Bxqsg99VWpJh6sMP5xLzAWNabN')))
  )
  GROUP BY 1, 2
)
