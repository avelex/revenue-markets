-- Phygitals (6684): USDC received by the gacha, lucky draw and royalty wallets, less USDC the gacha wallet pays out
WITH tx AS (
  SELECT day, tx_id, mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT block_date AS day, tx_id, token_mint_address AS mint, CAST(amount AS INT256) AS raw
    FROM tokens_solana.transfers
    WHERE block_date = DATE '{{day}}' AND token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
      AND ((to_owner IN ('62Q9eeDY3eM8A5CnprBGYMPShdBjAzdpBdr71QHsS8dS', '4SabGkbLc9uxzrq4f1Es9tJPZfHVzP28kwSosR2sYJRt', '2CEe9G68EqWmer21DhRhxJ3coUvRspDxT9NJuc2PJYo5') AND from_owner NOT IN ('42oNTirN62M3MkA52KiTTGyf9RnDh2YvqNdpFSgkf97e', '5sn2nniGv88bxzxBDkqWP6i8bejsr9WwCpZXq2ZkLHgf'))
        OR (to_owner = '42oNTirN62M3MkA52KiTTGyf9RnDh2YvqNdpFSgkf97e' AND from_owner NOT IN ('62Q9eeDY3eM8A5CnprBGYMPShdBjAzdpBdr71QHsS8dS', '5sn2nniGv88bxzxBDkqWP6i8bejsr9WwCpZXq2ZkLHgf')))
    UNION ALL
    SELECT block_date, tx_id, token_mint_address, -CAST(amount AS INT256)
    FROM tokens_solana.transfers
    WHERE block_date = DATE '{{day}}' AND token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
      AND from_owner = '62Q9eeDY3eM8A5CnprBGYMPShdBjAzdpBdr71QHsS8dS' AND to_owner NOT IN ('42oNTirN62M3MkA52KiTTGyf9RnDh2YvqNdpFSgkf97e', '5sn2nniGv88bxzxBDkqWP6i8bejsr9WwCpZXq2ZkLHgf')
  )
  GROUP BY 1, 2, 3
)
