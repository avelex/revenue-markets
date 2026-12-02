-- BlazeStake (2931): pool tokens minted or sent to the stake pool's fee account (epoch fee and withdrawal fees)
WITH tx AS (
  SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(SUM(amount) AS INT256) AS raw
  FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}'
    AND to_token_account = 'Dpo148tVGewDPyh2FkGV18gouWctbdX2fHJopJGe9xv1'
    AND token_mint_address = 'bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1'
  GROUP BY 1, 2, 3
)
