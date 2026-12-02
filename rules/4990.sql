-- DEX Screener (4990): USDC and SOL transfers into the three listing fee wallets
WITH tx AS (
  SELECT block_date AS day, tx_id, CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner IN ('23vEM5NAmK68uBHFM52nfNtZn7CgpHDSmAGWebsjg5ft', 'AJENSD55ZJBwipZnEf7UzW2pjxex1cV2jSKPz7aMwJo5', '21wG4F3ZR8gwGC47CkpD6ySBUgH9AABtYMBWFiYdTTgv')
    AND token_mint_address IN ('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'So11111111111111111111111111111111111111111', 'So11111111111111111111111111111111111111112')
  GROUP BY 1, 2, 3
)
