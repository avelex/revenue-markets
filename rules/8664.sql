-- copyfomo (8664): USDC and USDT into the Solana treasury, less USDC and USDT out of it, less SOL the fee payer spends in its transactions (treasury co-signed ones excluded)
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint,
         CAST(SUM(IF(to_owner = 'PRYvrMW7TBLGydidijJviy2oC3nQHP2zAWBbeqVSNAb', CAST(amount AS INT256), INT256 '0')
                - IF(from_owner = 'PRYvrMW7TBLGydidijJviy2oC3nQHP2zAWBbeqVSNAb', CAST(amount AS INT256), INT256 '0')) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND (to_owner = 'PRYvrMW7TBLGydidijJviy2oC3nQHP2zAWBbeqVSNAb' OR from_owner = 'PRYvrMW7TBLGydidijJviy2oC3nQHP2zAWBbeqVSNAb')
    AND token_mint_address IN ('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB')
  GROUP BY 1, 2, 3
  UNION ALL
  -- failed transactions too: their fee is paid
  SELECT CAST(block_time AS date), tx_id, 'So11111111111111111111111111111111111111112',
         CAST(MAX(IF(address = '4pF8Qxdu2pDjWdx1tzGn7or3dbyVn1DQpqZKJx7ALGzH', balance_change)) AS INT256)
  FROM solana.account_activity
  WHERE address IN ('4pF8Qxdu2pDjWdx1tzGn7or3dbyVn1DQpqZKJx7ALGzH', 'PRYvrMW7TBLGydidijJviy2oC3nQHP2zAWBbeqVSNAb') AND address_prefix IN ('4p', 'PR')
    AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
    AND signed
  GROUP BY 1, 2
  HAVING bool_or(address = '4pF8Qxdu2pDjWdx1tzGn7or3dbyVn1DQpqZKJx7ALGzH') AND NOT bool_or(address = 'PRYvrMW7TBLGydidijJviy2oC3nQHP2zAWBbeqVSNAb')
)
