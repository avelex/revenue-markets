-- Sanctum Validator LSTs (4371): pool tokens minted or sent to Sanctum's manager fee wallet in stake pool transactions (epoch, deposit and withdrawal fees)
WITH pool_txs AS (
  SELECT DISTINCT tx_id FROM solana.account_activity
  WHERE address IN ('SP12tWFxD9oJsVWNavTTBZvMbA6gkAmxtVgxdqvyvhY', 'SPMBzsVUuoHA4Jm6KunbsotaahvVikZs1JyTW6iJvbn') AND address_prefix = 'SP' AND tx_success
    AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
)
, tx AS (
  SELECT t.block_date AS day, t.tx_id, t.token_mint_address AS mint, CAST(SUM(t.amount) AS INT256) AS raw
  FROM tokens_solana.transfers t JOIN pool_txs p ON p.tx_id = t.tx_id
  WHERE t.block_date = DATE '{{day}}'
    AND t.to_owner = 'EeQmNqm1RcQnee8LTyx6ccVG9FnR8TezQuw2JXq2LC1T'
    AND (t.from_owner IS NULL OR t.from_owner <> 'EeQmNqm1RcQnee8LTyx6ccVG9FnR8TezQuw2JXq2LC1T')
    AND t.token_mint_address NOT IN ('So11111111111111111111111111111111111111111', 'So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v',
      -- pool tokens that have their own listing: BNSOL, hSOL, bbSOL, dSOL, cPQ, jupSOL, bSOL, aeroSOL
      'BNso1VUJnh4zcfpZa6986Ea66P6TCp59hvtNJ8b1X85', 'he1iusmfkpAdwvxLNGV8Y1iSbj4rUy6yMhEA3fotn9A', 'Bybit2vBJGhPF52GBdNaQfUJ6ZpThSgHBobjWZpLPb4B', 'Dso1bDeDjCQxTrWHqUUi63oBvV7Mdm6WaobLbQ7gnPQ',
      'cPQPBN7WubB3zyQDpzTK2ormx1BMdAym9xkrYUJsctm', 'jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v', 'bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1', 'aeroXvCT6tjGVNyTvZy86tFDwE4sYsKCh7FbNDcrcxF')
  GROUP BY 1, 2, 3
)
