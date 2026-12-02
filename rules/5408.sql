-- GMGN (5408): SOL and USDC received by the nine fee wallets, less SOL and stablecoins the referral wallets pay out (single payouts under 2,000 SOL or 150,000 tokens)
WITH tx AS (
  SELECT day, tx_id, mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT CAST(block_time AS date) AS day, tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(balance_change AS INT256) AS raw
    FROM solana.account_activity
    WHERE address IN ('BB5dnY55FXS1e1NXqZDwCzgdYJdMCj3B92PU6Q5Fb6DT', '7sHXjs1j7sDJGVSMSPjD1b4v3FD6uRSvRWfhRdfv5BiA', 'HeZVpHj9jLwTVtMMbzQRf6mLtFPkWNSg11o68qrbUBa3', 'ByRRgnZenY6W2sddo1VJzX9o4sMU4gPDUkcmgrpGBxRy', 'DXfkEGoo6WFsdL7x6gLZ7r6Hw2S6HrtrAQVPWYx2A1s9', '3t9EKmRiAUcQUYzTZpNojzeGP1KBAVEEbDNmy6wECQpK', 'DymeoWc5WLNiQBaoLuxrxDnDRvLgGZ1QGsEoCAM7Jsrx', 'dBhdrmwBkRa66XxBuAK4WZeZnsZ6bHeHCCLXa3a8bTJ', '6TxjC5wJzuuZgTtnTMipwwULEbMPx5JPW3QwWkdTGnrn')
      AND address_prefix IN ('BB', '7s', 'He', 'By', 'DX', '3t', 'Dy', 'dB', '6T')
      AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
      AND tx_success AND balance_change > 0
    UNION ALL
    SELECT block_date, tx_id, token_mint_address, CAST(amount AS INT256)
    FROM tokens_solana.transfers
    WHERE block_date = DATE '{{day}}' AND action = 'transfer' AND token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
      AND to_owner IN ('BB5dnY55FXS1e1NXqZDwCzgdYJdMCj3B92PU6Q5Fb6DT', '7sHXjs1j7sDJGVSMSPjD1b4v3FD6uRSvRWfhRdfv5BiA', 'HeZVpHj9jLwTVtMMbzQRf6mLtFPkWNSg11o68qrbUBa3', 'ByRRgnZenY6W2sddo1VJzX9o4sMU4gPDUkcmgrpGBxRy', 'DXfkEGoo6WFsdL7x6gLZ7r6Hw2S6HrtrAQVPWYx2A1s9', '3t9EKmRiAUcQUYzTZpNojzeGP1KBAVEEbDNmy6wECQpK', 'DymeoWc5WLNiQBaoLuxrxDnDRvLgGZ1QGsEoCAM7Jsrx', 'dBhdrmwBkRa66XxBuAK4WZeZnsZ6bHeHCCLXa3a8bTJ', '6TxjC5wJzuuZgTtnTMipwwULEbMPx5JPW3QwWkdTGnrn')
    UNION ALL
    SELECT block_date, tx_id, 'So11111111111111111111111111111111111111112', -CAST(amount AS INT256)
    FROM tokens_solana.sol_transfers
    WHERE block_date = DATE '{{day}}' AND action = 'transfer' AND from_owner IN ('EzcD6Kc7GYBqBdRo6Lnv3YiwpAUtxYtb5xKWw8r7Q7H8', 'Tw5uhE2uyApRCt9LqN6qMSiEeLYvzvC3P5ToEvTeGEi', '69SNcRC8NqjHBSXEcugCN5oFKRQoKmddmWzZYc3tqtxk')
      AND (to_owner IS NULL OR to_owner NOT IN ('EzcD6Kc7GYBqBdRo6Lnv3YiwpAUtxYtb5xKWw8r7Q7H8', 'Tw5uhE2uyApRCt9LqN6qMSiEeLYvzvC3P5ToEvTeGEi', '69SNcRC8NqjHBSXEcugCN5oFKRQoKmddmWzZYc3tqtxk', 'BCNsHAH2887uUF4gdZsph28oNYbgpjgrtVk7Fi7yN67t'))
      AND amount < 2000000000000
    UNION ALL
    SELECT block_date, tx_id, token_mint_address, -CAST(amount AS INT256)
    FROM tokens_solana.transfers
    WHERE block_date = DATE '{{day}}' AND action = 'transfer' AND token_mint_address IN ('EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', 'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB')
      AND from_owner IN ('EzcD6Kc7GYBqBdRo6Lnv3YiwpAUtxYtb5xKWw8r7Q7H8', 'Tw5uhE2uyApRCt9LqN6qMSiEeLYvzvC3P5ToEvTeGEi', '69SNcRC8NqjHBSXEcugCN5oFKRQoKmddmWzZYc3tqtxk')
      AND to_owner NOT IN ('EzcD6Kc7GYBqBdRo6Lnv3YiwpAUtxYtb5xKWw8r7Q7H8', 'Tw5uhE2uyApRCt9LqN6qMSiEeLYvzvC3P5ToEvTeGEi', '69SNcRC8NqjHBSXEcugCN5oFKRQoKmddmWzZYc3tqtxk', 'BCNsHAH2887uUF4gdZsph28oNYbgpjgrtVk7Fi7yN67t')
      AND amount < 150000000000
  )
  GROUP BY 1, 2, 3
)
