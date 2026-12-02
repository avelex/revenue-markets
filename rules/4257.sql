-- Definitive (4257): transfers into the fee wallet, except from the six excluded senders (Jupiter authorities and others)
WITH tx AS (
  SELECT block_date AS day, tx_id, CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner = 'Ggp9SGTqAKiJWRXeyEb2gEVdmD6n7fgHD7t4s8DrAqwf'
    AND COALESCE(from_owner, '') NOT IN ('BQ72nSv9f3PRyRKCBnHLVrerrv37CYTHm5h3s9VSGQDV', 'ByRijnGjExGxNcidASSZcySmrvnB5NwgVK3QQacWXXvM', '9XLonXfbZqBp66WRDScfRp1MJYKd4k4tUDibMQBLJehJ',
                                         'CapuXNQoDviLvU1PxFiizLgPNQCxrsag1uMeyk6zLVps', '5Dr7kc6U9hrwv1PQz67nyvhUpvXdQibt6L8RHwUrt2L4', 'A1GC8eqyezWb5gbgaLxzg93LgP84SXhLZymmv7g4t87a')
  GROUP BY 1, 2, 3
)
