-- Collector Crypt (6675): USDC pack sales and royalties received, less USDC the gacha wallets pay out, plus LP fees claimed from the CARDS/USDC pool
WITH team(address) AS (
  VALUES 'BAxTk97HsaJqbnbFmTiQTaL4KSRvJ8Y65ArZCsP6vA5M', '21KhtC7y2JGYvwc8dcGqTdbrudbM8fgMPJsVwxRQqdY8', 'DFEstpYN3fsz93AC9v2ujzPPngPgodqH2xxopuyfSsAE', 'HW2HRqN1pXQGH9GfP9xet4XwqtLqFyYGDNRKjUAVgh9u', 'HighJBfnAaqH9cKkeMErQFJZ4ATxQJwxqFupX6zaKTns', 'LGNDXqcm6U57QQ6Ad7icZ6oizkAVKRWrw97KwZy5nVf', 'EpicWWZspT1trKndbDDr29ULViN56rN5vofWSKZp8ePF', 'Mid9NeCpPNxP59fAdsLgMLy7BYexxXFw52ZP58Jrney', 'Lowq9dkpY43VpjfYeRjtKfGA6JtB7HaMmwQgXkjHLvN', 'Low6UekJP3QrFVMfNRTL8CPK2SiGFhvp57sgF2pkmVu', 'miDtj3vgdxVykHzRyFwyG8MXpvK8eQqamSLVdBr7WPt', 'HiGHqwYddP5N2waqUmXPdaASpMpUEvfqPr2fSawctEb', 'epiC3zkqa1RfcPMMM1Kc8m3GZGDwF2RmjbfA3g1BBjn', 'LGNDfXQFMiRMz3qqTNAREmRFQutMvazqqRrzn5i98uj', 'SPrT7eFrCM9UJ4j7Xf9iktKCoBwJjfykFbiNbRsKQm8', 'Cc4pHGnoaRWL1WnHsV517T3YvQn5gLDBMiuVXkF9rZhK', '8373hLiAEXxaJ3oV7SRzx4KHwurEg9rEG98tUPj1sdtX', 'onePMfirJs2Rx3eixoPnjY6NHiaC74pkQ2k313K2Lxs', 'SportGmqffp9zC3VZV7Wwz6s2nCkEB5Q3nVwKGU4esD', 'DQPERZ9e86pNJ4mhUnCEP8V75yxZofsipoVrRWT5Wdxd', 'cc3novbXuNSe292qKH2gGhxToaWjuBvJbA7zQf8NVxi', 'GachaNgyXTU3zFogQ8Z5jR2BLXs8215X2AtEH18VxJq3', 'GachazZscHZ5bn3vnq1yEC4zpYdhAYJBzuKJwSJksc9z', '96DULv1BqYfe5wyMr6pVUNC6Uyrtj6yr3tNi6VtfwW9s', 'jrS7Pbn38wKiPsXbyNhGCr3icfXuJxdytZr1N4TwdFu', '3nGNwiz1qevPjhEoQi1dLj16oTkjmbevTnpV9piWY7Kq', 'DwMFE83LZM8AsHyyPTPncp2BD7uqHFmc4Q4CV6Yejqwa', '3PnVBrb4wPLFLW38oaYR7dA6HSfKpawxHGESPj5kF1QB'
)
, lp_claims AS (
  SELECT tx_id FROM solana.instruction_calls
  WHERE block_date = DATE '{{day}}' AND executing_account = 'CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK' AND tx_success
    AND tx_id IN (SELECT tx_id FROM tokens_solana.transfers WHERE block_date = DATE '{{day}}' AND from_owner = 'HnhpJPJgBG2KwniMTNW8cVBHvk1hFog3RC3kjnyc23tD' AND to_owner = '3PnVBrb4wPLFLW38oaYR7dA6HSfKpawxHGESPj5kF1QB')
    AND bytearray_substring(data, 1, 8) IN (0x3a7fbc3e4f52c460, 0xa026d06f685b2c01)
    AND element_at(account_arguments, 1) = '3PnVBrb4wPLFLW38oaYR7dA6HSfKpawxHGESPj5kF1QB'
  GROUP BY 1
  HAVING MAX(IF(bytearray_substring(data, 9, 16) = 0x00000000000000000000000000000000, 0, 1)) = 0  -- fee-only claims, no liquidity withdrawn
)
, tx AS (
  SELECT day, tx_id, mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT m.block_date AS day, m.tx_id, m.token_mint_address AS mint,
           CASE WHEN m.from_owner = 'HnhpJPJgBG2KwniMTNW8cVBHvk1hFog3RC3kjnyc23tD' AND m.to_owner = '3PnVBrb4wPLFLW38oaYR7dA6HSfKpawxHGESPj5kF1QB' THEN IF(c.tx_id IS NOT NULL, CAST(m.amount AS INT256))
                WHEN m.to_owner = 'DQPERZ9e86pNJ4mhUnCEP8V75yxZofsipoVrRWT5Wdxd' THEN CAST(m.amount AS INT256)
                WHEN m.to_owner IN ('GachazZscHZ5bn3vnq1yEC4zpYdhAYJBzuKJwSJksc9z', 'GachaNgyXTU3zFogQ8Z5jR2BLXs8215X2AtEH18VxJq3', '96DULv1BqYfe5wyMr6pVUNC6Uyrtj6yr3tNi6VtfwW9s') AND m.from_owner IS NOT NULL AND tf.address IS NULL THEN CAST(m.amount AS INT256)
                WHEN m.from_owner IN ('GachazZscHZ5bn3vnq1yEC4zpYdhAYJBzuKJwSJksc9z', 'GachaNgyXTU3zFogQ8Z5jR2BLXs8215X2AtEH18VxJq3') AND m.to_owner IS NOT NULL AND tt.address IS NULL THEN -CAST(m.amount AS INT256)
           END AS raw
    FROM tokens_solana.transfers m
    LEFT JOIN team tf ON tf.address = m.from_owner
    LEFT JOIN team tt ON tt.address = m.to_owner
    LEFT JOIN lp_claims c ON c.tx_id = m.tx_id
    WHERE m.block_date = DATE '{{day}}'
      AND ((m.token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
            AND (m.to_owner IN ('GachazZscHZ5bn3vnq1yEC4zpYdhAYJBzuKJwSJksc9z', 'GachaNgyXTU3zFogQ8Z5jR2BLXs8215X2AtEH18VxJq3', '96DULv1BqYfe5wyMr6pVUNC6Uyrtj6yr3tNi6VtfwW9s', 'DQPERZ9e86pNJ4mhUnCEP8V75yxZofsipoVrRWT5Wdxd') OR m.from_owner IN ('GachazZscHZ5bn3vnq1yEC4zpYdhAYJBzuKJwSJksc9z', 'GachaNgyXTU3zFogQ8Z5jR2BLXs8215X2AtEH18VxJq3')))
        OR (m.token_mint_address IN ('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'CARDSccUMFKoPRZxt5vt3ksUbxEFEcnZ3H2pd3dKxYjp')
            AND m.from_owner = 'HnhpJPJgBG2KwniMTNW8cVBHvk1hFog3RC3kjnyc23tD' AND m.to_owner = '3PnVBrb4wPLFLW38oaYR7dA6HSfKpawxHGESPj5kF1QB'))
  )
  WHERE raw IS NOT NULL
  GROUP BY 1, 2, 3
)
