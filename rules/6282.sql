-- BONK.fun Launchpad (6282): transfers into the platform fee wallet, in full
WITH tx AS (
  SELECT block_date AS day, tx_id, CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}' AND action = 'transfer'
    AND to_owner = '56XVRVAsgWv6ADaxzoNnbL38LMoWKM5WiSAhrAWUbd2p'
  GROUP BY 1, 2, 3
)
