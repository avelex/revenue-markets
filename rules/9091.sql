-- Raflux (9091): USDC paid into the gacha pool by spins, less USDC the pool returns to players (refunds, cash-outs, sell-backs, prizes)
WITH ix AS (
  SELECT tx_id, outer_instruction_index, bytearray_substring(data, 1, 8) IN (0xc291a268e0402f05, 0x162c1305c6ac8a9a) AS is_spin,
         bytearray_substring(data, 1, 8) IN (0x964514d0309934bf, 0xcd20bedd39f0962e) AS is_refund
  FROM solana.instruction_calls
  WHERE block_date = DATE '{{day}}'
    AND executing_account = 'RFLX1rk1Bv4WxWkQPVTaYY6PYZFkmwE7k3ZZTUfHF6f'
    AND NOT is_inner AND tx_success
    AND bytearray_substring(data, 1, 8) IN (0xc291a268e0402f05, 0x162c1305c6ac8a9a, 0x964514d0309934bf, 0xcd20bedd39f0962e,
                                            0x40f37576542605db, 0x1f11ddd3022ebb96, 0x9de98b79f63eeaeb, 0x57eb00ff3014087c, 0x408339599e85f91e)
)
, tx AS (
  SELECT t.block_date AS day, t.tx_id, t.token_mint_address AS mint, CAST(SUM(IF(ix.is_spin, CAST(t.amount AS INT256), -CAST(t.amount AS INT256))) AS INT256) AS raw
  FROM tokens_solana.transfers t JOIN ix ON ix.tx_id = t.tx_id AND ix.outer_instruction_index = t.outer_instruction_index
  WHERE t.block_date = DATE '{{day}}'
    AND t.token_mint_address = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v'
    AND (   (ix.is_spin AND t.to_owner = 'FhbAGTpqG9JaWvVWQgks7dLsZGycGqjDb7vDL2jBpPVX')
         OR (NOT ix.is_spin AND t.from_owner = 'FhbAGTpqG9JaWvVWQgks7dLsZGycGqjDb7vDL2jBpPVX'
             AND (ix.is_refund OR t.to_owner <> '4ypyGqvxFMcvYVnWTHnhjQmcbPpXP86RNFyQnv1if63r')))  -- that owner takes the 10% fee
  GROUP BY 1, 2, 3
)
