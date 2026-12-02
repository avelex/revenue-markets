-- Jito DAO (6571): JitoSOL to the stake pool fee accounts, Interceptor, TipRouter and JTX inflow to the DAO wallets, SOL change of the DAO wallets in tip transactions
WITH tip_txs AS (
  SELECT DISTINCT tx_id FROM solana.account_activity
  WHERE address = 'T1pyyaTNZsKv2WcRAB8oVnk93mLJw2XzjtVYqCsaHqt' AND address_prefix = 'T1' AND tx_success
    AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
)
, tx AS (
  SELECT day, tx_id, mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(amount AS INT256) AS raw
    FROM tokens_solana.transfers
    WHERE block_date = DATE '{{day}}'
      AND (
        (outer_executing_account IN ('SPoo1Ku8WFXoNDMHPsrGSTSG1Y47rzgn41SLUNakuHy', 'SMPLecH534NA9acpos4G6x7uf3LWbCAwZQE9e8ZekMu')
         AND to_token_account IN ('feeeFLLsam6xZJFc6UQFrHqkvVt4jfmVvi2BRLkUZ4i', '8yoigZfzZ1nNaadumY9uPVD118225UYHTDpmjpr2nrSa', '6wY8tM91fQqX6aFgH3W9haPpuXqzHDVhV7HDS31xGwEt')
         AND (from_token_account IS NULL OR from_token_account NOT IN ('feeeFLLsam6xZJFc6UQFrHqkvVt4jfmVvi2BRLkUZ4i', '8yoigZfzZ1nNaadumY9uPVD118225UYHTDpmjpr2nrSa', '6wY8tM91fQqX6aFgH3W9haPpuXqzHDVhV7HDS31xGwEt')))
        OR
        (to_owner IN ('5eosrve6LktMZgVNszYzebgmmC7BjLK8NoWyRQtcmGTF', 'GSyXx6WRm2o6Qu4RWxTH17swLZKpTKQdQTS2uGcus1NF')
         AND ((outer_executing_account IN ('5TAiuAh3YGDbwjEruC1ZpXTJWdNDS7Ur7VeqNNiHMmGV', 'RouterBmuRBkPUbgEDMtdvTZ75GBdSREZR5uGUxxxpb')
               AND token_mint_address = 'J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn')
              OR (outer_executing_account = 'JTXJTXfr1wVRMEzqiPhXUr69zJtfGuLh5qEiXG772Zj'
                  AND token_mint_address = 'jtojtomepa8beP8AuQc6eXt5FriJwfFMwQx2v2f9mCL')))
      )
    UNION ALL
    SELECT CAST(a.block_time AS date), a.tx_id, 'So11111111111111111111111111111111111111112', CAST(a.balance_change AS INT256)
    FROM solana.account_activity a JOIN tip_txs t ON t.tx_id = a.tx_id
    WHERE a.address IN ('5eosrve6LktMZgVNszYzebgmmC7BjLK8NoWyRQtcmGTF', 'GSyXx6WRm2o6Qu4RWxTH17swLZKpTKQdQTS2uGcus1NF') AND a.address_prefix IN ('5e', 'GS')
      AND a.tx_success AND a.balance_change <> 0
      AND a.block_time >= TIMESTAMP '{{day}} 00:00:00' AND a.block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
  )
  GROUP BY 1, 2, 3
)
