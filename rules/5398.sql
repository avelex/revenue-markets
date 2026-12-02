-- Phantom Wallet (5398): transfers into the eight fee wallets, not signed by one of them
WITH tx AS (
  SELECT block_date AS day, tx_id, CASE token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE token_mint_address END AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_owner IN ('25mYnjJ2MXHZH6NvTTdA63JvjgRVcuiaj6MRiEQNs1Dq', '9yj3zvLS3fDMqi1F8zhkaWfq8TZpZWHe6cz1Sgt7djXf', '8psNvWTrdNTiVRNzAgsou9kETXNJm2SXZyaKuJraVRtf', 'CnmA6Zb8hLrG33AT4RTzKdGv1vKwRBKQQr8iNckvv8Yg', '2rQZb9xqQGwoCMDkpabbzDB9wyPTjSPj9WNhJodTaRHm', '9gnLg6NtVxaASvxtADLFKZ9s8yHft1jXb1Vu6gVKvh1J', 'wtpXRqKLdGc7vpReogsRugv6EFCw4HBHcxm8pFcR84a', 'D1NJy3Qq3RKBG29EDRj28ozbGwnhmM5yBUp8PonSYUnm')
    AND COALESCE(tx_signer, '') NOT IN ('25mYnjJ2MXHZH6NvTTdA63JvjgRVcuiaj6MRiEQNs1Dq', '9yj3zvLS3fDMqi1F8zhkaWfq8TZpZWHe6cz1Sgt7djXf', '8psNvWTrdNTiVRNzAgsou9kETXNJm2SXZyaKuJraVRtf', 'CnmA6Zb8hLrG33AT4RTzKdGv1vKwRBKQQr8iNckvv8Yg', '2rQZb9xqQGwoCMDkpabbzDB9wyPTjSPj9WNhJodTaRHm', '9gnLg6NtVxaASvxtADLFKZ9s8yHft1jXb1Vu6gVKvh1J', 'wtpXRqKLdGc7vpReogsRugv6EFCw4HBHcxm8pFcR84a', 'D1NJy3Qq3RKBG29EDRj28ozbGwnhmM5yBUp8PonSYUnm')
    AND token_mint_address NOT IN ('DWxU1Ew5yjFebSui8xzRYPE3FwgGzp8F1iKcQFyUezJX', '2xaPstY4XqJ2gUA1mpph3XmvmPZGuTuJ658AeqX3gJ6F', 'Dsx5h4jk8vyQjd8B9JF9cydNTz87KgPqUG2QCGH9PjCh')
  GROUP BY 1, 2, 3
)
