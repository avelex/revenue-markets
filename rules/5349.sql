-- Manifest Trade (5349): SOL balance increases of the fee collector in transactions that name a Manifest program, program upgrades excluded
WITH tx AS (
  SELECT CAST(block_time AS date) AS day, tx_id, 'So11111111111111111111111111111111111111112' AS mint,
         CAST(MAX(IF(address = 'B6dmr2UAn2wgjdm3T4N1Vjd8oPYRRTguByW7AEngkeL6', balance_change)) AS INT256) AS raw
  FROM solana.account_activity
  WHERE address IN ('B6dmr2UAn2wgjdm3T4N1Vjd8oPYRRTguByW7AEngkeL6', 'MNFSTqtC93rEfYHB6hF82sKdZpUDFWkViLByLd1k1Ms', 'wMNFSTkir3HgyZTsB7uqu3i7FA73grFCptPXgrZjksL',
                    'UMnFStVeG1ecZFc2gc5K3vFy3sMpotq8C91mXBQDGwh', 'BPFLoaderUpgradeab1e11111111111111111111111')
    AND address_prefix IN ('B6', 'MN', 'wM', 'UM', 'BP')
    AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
    AND tx_success
  GROUP BY 1, 2
  HAVING MAX(IF(address = 'B6dmr2UAn2wgjdm3T4N1Vjd8oPYRRTguByW7AEngkeL6', balance_change)) > 0
    AND NOT bool_or(address = 'BPFLoaderUpgradeab1e11111111111111111111111')
    AND (bool_or(address IN ('MNFSTqtC93rEfYHB6hF82sKdZpUDFWkViLByLd1k1Ms', 'wMNFSTkir3HgyZTsB7uqu3i7FA73grFCptPXgrZjksL'))
         OR NOT bool_or(address = 'B6dmr2UAn2wgjdm3T4N1Vjd8oPYRRTguByW7AEngkeL6' AND signed))  -- the UI wrapper alone counts only if the collector did not sign
    AND bool_or(address IN ('MNFSTqtC93rEfYHB6hF82sKdZpUDFWkViLByLd1k1Ms', 'wMNFSTkir3HgyZTsB7uqu3i7FA73grFCptPXgrZjksL', 'UMnFStVeG1ecZFc2gc5K3vFy3sMpotq8C91mXBQDGwh'))
)
