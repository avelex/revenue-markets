-- Rapid Launch (8550): SOL transfers into the two fee collectors, not sent or signed by one of them
WITH tx AS (
  SELECT block_date AS day, tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner IN ('rapidXMVLw5uBieKHDGvF9k4xSSDXyD2FC5wLTAajaJ', 'feesEi65EDHZ7jVMPUicJtnCyTnsoqnQB93GHqLZ6BC')
    AND token_mint_address IN ('So11111111111111111111111111111111111111111', 'So11111111111111111111111111111111111111112')
    AND COALESCE(from_owner, '') NOT IN ('rapidXMVLw5uBieKHDGvF9k4xSSDXyD2FC5wLTAajaJ', 'feesEi65EDHZ7jVMPUicJtnCyTnsoqnQB93GHqLZ6BC')
    AND COALESCE(tx_signer, '') NOT IN ('rapidXMVLw5uBieKHDGvF9k4xSSDXyD2FC5wLTAajaJ', 'feesEi65EDHZ7jVMPUicJtnCyTnsoqnQB93GHqLZ6BC')
  GROUP BY 1, 2
)
