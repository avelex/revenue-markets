-- Forward Industries SOL (7160): pool tokens minted or sent to the stake pool's fee account (epoch fee and withdrawal fees)
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_token_account = '65Yk58ozpXDEgywHewvP1Z7KWhW4w7aSftwiDrsj48V8'
    AND token_mint_address = 'cPQPBN7WubB3zyQDpzTK2ormx1BMdAym9xkrYUJsctm'
  GROUP BY 1, 2, 3
)
