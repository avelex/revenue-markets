-- common part, identical in every rule: the body above defines tx(day, tx_id, mint, raw)
, px AS (
  SELECT contract_address_varchar AS mint, max_by(price, timestamp) AS price, max_by(decimals, timestamp) AS decimals,
         max(timestamp) AS price_time
  FROM prices.minute
  WHERE blockchain = 'solana' AND timestamp >= TIMESTAMP '{{day}} 23:00:00 UTC'
    AND timestamp < TIMESTAMP '{{day}} 00:00:00 UTC' + INTERVAL '1' DAY
  GROUP BY 1
)
, listed AS (  -- price list of the registry: the latest rate that is not after the day
  SELECT mint, max_by(decimals, effective_from) AS decimals, max_by(rate, effective_from) AS rate
  FROM (VALUES /*price_list*/) AS v(mint, decimals, rate, effective_from)
  WHERE effective_from <= DATE '{{day}}'
  GROUP BY 1
)
, priced AS (
  SELECT COALESCE(p.mint, l.mint) AS mint, COALESCE(p.decimals, l.decimals) AS decimals,
         COALESCE(p.price, l.rate * MAX(IF(p.mint = 'So11111111111111111111111111111111111111112', p.price)) OVER ()) AS price,
         COALESCE(p.price_time, MAX(IF(p.mint = 'So11111111111111111111111111111111111111112', p.price_time)) OVER ()) AS price_time,
         IF(p.price IS NULL, 'sol_rate', 'dune') AS price_kind
  FROM px p FULL JOIN listed l ON l.mint = p.mint
)
, ranked AS (
  SELECT t.tx_id, t.mint, t.raw, p.decimals, p.price, p.price_time, p.price_kind, p.price IS NULL AS unpriced,
         SUM(t.raw) OVER (PARTITION BY t.mint) AS mint_raw,
         ROW_NUMBER() OVER (PARTITION BY t.mint ORDER BY t.tx_id) AS rn,
         ROW_NUMBER() OVER (PARTITION BY p.price IS NULL ORDER BY t.mint, t.tx_id) AS any_rn,
         DENSE_RANK() OVER (PARTITION BY p.price IS NULL ORDER BY t.tx_id) AS rk
  FROM tx t LEFT JOIN priced p ON p.mint = t.mint
)
, counted AS (
  SELECT *, MAX(rk) OVER (PARTITION BY unpriced) AS txs, COUNT_IF(unpriced AND rn = 1) OVER () AS unpriced_assets
  FROM ranked
)
SELECT IF(unpriced, NULL, tx_id) AS tx_id, IF(unpriced, NULL, mint) AS mint, IF(unpriced, NULL, CAST(raw AS varchar)) AS raw,
       (NOT unpriced AND (rk <= 100 OR txs <= 1000)) AS listed, (NOT unpriced AND rn = 1) AS is_asset,
       IF(unpriced, NULL, CAST(mint_raw AS varchar)) AS mint_raw, decimals, price, price_time, price_kind, IF(unpriced, 0, txs) AS txs, unpriced_assets
FROM counted
WHERE (NOT unpriced AND (rn = 1 OR rk <= 100 OR txs <= 1000)) OR (unpriced AND any_rn = 1)
UNION ALL
SELECT NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, 0, 0  -- always one row, so a zero day is not an empty result
