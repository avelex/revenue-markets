-- Axiom (6049): SOL received by the fee wallets in transactions that name Axiom's router, less SOL the three cashback wallets pay out
WITH fee_wallets(address) AS (
  VALUES '7LCZckF6XXGQ1hDY6HFXBKWAtiUgL9QY5vj1C4Bn1Qjj', '4V65jvcDG9DSQioUVqVPiUcUY9v6sb6HKtMnsxSKEz5S', 'CeA3sPZfWWToFEBmw5n1Y93tnV66Vmp8LacLzsVprgxZ', 'AaG6of1gbj1pbDumvbSiTuJhRCRkkUNaWVxijSbWvTJW',
         '7oi1L8U9MRu5zDz5syFahsiLUric47LzvJBQX6r827ws', '9kPrgLggBJ69tx1czYAbp7fezuUmL337BsqQTKETUEhP', 'DKyUs1xXMDy8Z11zNsLnUg3dy9HZf6hYZidB6WodcaGy', '4FobGn5ZWYquoJkxMzh2VUAWvV36xMgxQ3M7uG1pGGhd',
         '76sxKrPtgoJHDJvxwFHqb3cAXWfRHFLe3VpKcLCAHSEf', 'H2cDR3EkJjtTKDQKk8SJS48du9mhsdzQhy8xJx5UMqQK', '8m5GkL7nVy95G4YVUbs79z873oVKqg2afgKRmqxsiiRm', '4kuG6NsAFJNwqEkac8GFDMMheCGKUPEbaRVHHyFHSwWz',
         '8vFGAKdwpn4hk7kc1cBgfWZzpyW3MEMDATDzVZhddeQb', '86Vh4XGLW2b6nvWbRyDs4ScgMXbuvRCHT7WbUT3RFxKG', 'DZfEurFKFtSbdWZsKSDTqpqsQgvXxmESpvRtXkAdgLwM', '5L2QKqDn5ukJSWGyqR4RPvFvwnBabKWqAqMzH4heaQNB',
         'DYVeNgXGLAhZdeLMMYnCw1nPnMxkBN7fJnNpHmizTrrF', 'Hbj6XdxX6eV4nfbYTseysibp4zZJtVRRPn2J3BhGRuK9', '846ah7iBSu9ApuCyEhA5xpnjHHX7d4QJKetWLbwzmJZ8', '5BqYhuD4q1YD3DMAYkc1FeTu9vqQVYYdfBAmkZjamyZg'
)
, router AS (
  SELECT DISTINCT tx_id FROM solana.account_activity
  WHERE address = 'FLASHX8DrLbgeR8FcfNV1F5krxYcYMUdBkrP1EPBtxB9' AND address_prefix = 'FL' AND tx_success
    AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
)
, tx AS (
  SELECT day, tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT CAST(a.block_time AS date) AS day, a.tx_id, CAST(a.balance_change AS INT256) AS raw
    FROM solana.account_activity a JOIN router r ON r.tx_id = a.tx_id
    WHERE a.address_prefix IN ('7L', '4V', 'Ce', 'Aa', '7o', '9k', 'DK', '4F', '76', 'H2', '8m', '4k', '8v', '86', 'DZ', '5L', 'DY', 'Hb', '84', '5B')
      AND a.address IN (SELECT address FROM fee_wallets) AND a.tx_success AND a.balance_change > 0
      AND a.block_time >= TIMESTAMP '{{day}} 00:00:00' AND a.block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
    UNION ALL
    SELECT call_block_date, call_tx_id, -CAST(CAST(lamports AS BIGINT) AS INT256)
    FROM system_program_solana.system_program_call_Transfer
    WHERE call_block_date = DATE '{{day}}'
      AND account_from IN ('AxiomRXZAq1Jgjj9pHmNqVP7Lhu67wLXZJZbaK87TTSk', 'AxiomRYAid8ZDhS1bJUAzEaNSr69aTWB9ATfdDLfUbnc', 'AxiomRM2kX8uUAw3R5ZqKvvgnkN8uwvTTZw5BvYNs5uY')
      AND account_to NOT IN ('VAULTkV5rgY9WqZtvaMHvctrKMwQw8bCfSJF4nga2D4', 'AxiomRXZAq1Jgjj9pHmNqVP7Lhu67wLXZJZbaK87TTSk', 'AxiomRYAid8ZDhS1bJUAzEaNSr69aTWB9ATfdDLfUbnc', 'AxiomRM2kX8uUAw3R5ZqKvvgnkN8uwvTTZw5BvYNs5uY')
      AND account_to NOT IN (SELECT address FROM fee_wallets)
  )
  GROUP BY 1, 2
)
