-- Imperial (9300): platform fee in the fill records of Imperial's perp program, in USDC base units
WITH accept_lines AS (
  SELECT DISTINCT s.block_date AS day, s.tx_id, l.msg, IF(l.msg LIKE 'Program data:%', try(from_base64(split_part(l.msg, ' ', 4)))) AS payload
  FROM solana.instruction_calls s CROSS JOIN UNNEST(s.log_messages) AS l(msg)
  WHERE s.block_date = DATE '{{day}}'
    AND s.executing_account = 'ARmavNtb6xs7SpH3geahw434fwTrVw5BSvJf36CAbWKB' AND s.tx_success
    AND bytearray_substring(s.data, 1, 1) IN (0x04, 0x17)  -- ACCEPT, PRIME_EXECUTE
    AND (l.msg LIKE 'Program log: SunriseAccept %' OR l.msg LIKE 'Program data: c25yQWNwdDE= %' OR l.msg LIKE 'Program data: c25yQWNwdDI= %')
)
, fills AS (
  SELECT day, tx_id, IF(payload IS NULL, CAST(regexp_extract(msg, ' fee=([0-9]+)', 1) AS UINT256),
                   IF(bytearray_length(payload) IN (184, 192), bytearray_to_uint256(bytearray_reverse(bytearray_substring(payload, 113, 8))))) AS fee
  FROM accept_lines
)
, tx AS (
  SELECT day, tx_id, 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v' AS mint, CAST(SUM(fee) AS INT256) AS raw
  FROM fills
  WHERE fee IS NOT NULL
  GROUP BY 1, 2
)
