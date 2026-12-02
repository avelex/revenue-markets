-- Photon (4981): transfers into the fee wallet, except in transactions where the wallet also sends
WITH moves AS (
  SELECT block_date, tx_id, to_owner, from_owner, CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint, amount
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND (to_owner = 'AVUCZyuT35YSuj4RH7fwiyPu82Djn2Hfg7y2ND2XcnZH' OR from_owner = 'AVUCZyuT35YSuj4RH7fwiyPu82Djn2Hfg7y2ND2XcnZH')
)
, tx AS (
  SELECT block_date AS day, tx_id, mint, CAST(SUM(amount) AS INT256) AS raw
  FROM moves
  WHERE to_owner = 'AVUCZyuT35YSuj4RH7fwiyPu82Djn2Hfg7y2ND2XcnZH'
    AND tx_id NOT IN (SELECT tx_id FROM moves WHERE from_owner = 'AVUCZyuT35YSuj4RH7fwiyPu82Djn2Hfg7y2ND2XcnZH')
  GROUP BY 1, 2, 3
)
