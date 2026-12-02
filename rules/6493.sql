-- Hylo Protocol (6493): tokens received by the six fee authorities, each in its own mint
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND (   (to_owner = '3HT6dD6APJh89XJs9rkn3BmsvkXE9jPG9dWJmUjWu6TS' AND token_mint_address = '5YMkXAYccHSGnHn9nob9xEvv6Pvka9DZWH7nTbotTu9E')
         OR (to_owner = 'FpLaqELxKRm6S3bjfNSknwZu43TL89VYkwuMDwsRMj59' AND token_mint_address = 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn')
         OR (to_owner = '925PhdF3ZXqEEWvgnSQDSSHZVoS3rhMLEfBot2cWmgpu' AND token_mint_address = 'hy1oXYgrBW6PVcJ4s6s2FKavRdwgWTXdfE69AxT7kPT')
         OR (to_owner = '39ACqviD7R5XyGBcwwV1YVru4uvSmz5Pgt7S9RxPRPkL' AND token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v')
         OR (to_owner = 'BqhiD7AdKeYfR6mex2zYhhheoEXpPTfsYG6vnTJ9ERk2' AND token_mint_address = 'cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij')
         OR (to_owner = '8Xrf6qAvuH3kXfVWJGT49aBLSEUGHyG8ETuvvnu5VRSr' AND token_mint_address = '98sMhvDwXj1RQi5c5Mndm3vPe9cBqPrbLaufMXFNMh5g'))
  GROUP BY 1, 2, 3
)
