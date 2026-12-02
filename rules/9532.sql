-- CardsIQ (9532): USDC transfers into the fee wallet, not sent by itself or by the treasury
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner = '8zyBnSAbfmUTEPTsdVChxfWxjDkskiZpCMKy6u6T9p4H' AND token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
    AND from_owner NOT IN ('8zyBnSAbfmUTEPTsdVChxfWxjDkskiZpCMKy6u6T9p4H', 'BGx64qJyoNx9GjuPsVLPLKqLeKW9HsXd9THEZ4Wgcv37')
  GROUP BY 1, 2, 3
)
