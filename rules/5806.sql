-- Bloom Trading Bot (5806): SOL received by the fee wallet and stablecoins it receives in Bloom transactions, less SOL paid out by the reward relayers and, from 2026-01-20, by the fee wallet
WITH own(address) AS (
  VALUES '7HeD6sLLqAnKVRuSfc1Ko3BSPMNKWgGTiWLKXJF31vKM', '77k7gzmr7UAtGUrWeL3oA5ZHvmufavZWFzCkQstb3w1c', '6yjgxVSev9QRe7CB3H3xziWysgtCa3qEuwnUWQQuQfAi', '9PbhcxBs4u6v6a21seg1SGCNxhqSVb2rChDHgSBZhjm8', '8LMsKein81fYRsoyvMjNhNrTiZu5WsS1uqM9itSJZY8N', '5iJius1vmqAAUYYYU8fHLAJR9Mf2F8tYAZLfrG7VCYu4', 'FBaFVAhRztehfyY1eGufZZib7XpvZZG53HkM6nGzaoG', '9JcLbWSVjBMujSfqxUBeZgFwgTu9VJZVfXoYzeu5WQxB', 'CTyFguG69kwYrzk24P3UuBvY1rR5atu9kf2S6XEwAU8X', '2PjC7fw76prHWxP4sKRnvjUdXT5QX4AKeKSXMeJsigfb', '7P7sHjhTeSCdeR6zD8MmLA3yvE8gUvHXztHhgpSQ6S72', 'Bu1WfCjd8xF3VhArDWf1CgiDu6r3dbmu5hVrWo8QrZKy', '7uobGeZaqfMELPLPTPkk14eijBFCiWmVdXjzrpQTKciZ', 'BdiaKYXV69zuu2iJmPapxvoRS3Y1xuK875V4zDLoQs5f', 'C9zDTyy9GeuoZNoTuJ5fXcx8KH6KWzecyU5Pie1tuUAe', 'sBWcWyiG51qdad9f7xkJPe4vjkQyNBw1TZF3wG5p3NN', '3SSV7AbKcjgtUrTQXM8QuJroLBbSnmEAQerYHGHT6yiV', 'EgMp6MRqnJ7RNiJAMymXA518bma8pfsuqCp6RdcJpx5e', '5sUSHnxvcKzDkkj9xQuxj5rzqj1bkvnwMUVQbfRMtJpY', 'toAPhdPcxDZsm2ziAgKcLLb5FMvhsUxqWpRvxTnYfnP', '3YtdHj6fyWtxax9mEcyXsah5Gff2E8C9cBPLa6DSDLcy'
)
, bloom AS (
  SELECT DISTINCT tx_id FROM tokens_solana.transfers
  WHERE block_date = DATE '{{day}}' AND action = 'transfer' AND outer_executing_account = 'b1oomGGqPKGD6errbyfbVMBuzSC8WtAAYo8MwNafWW1'
)
, tx AS (
  SELECT day, tx_id, mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT t.block_date AS day, t.tx_id, CASE t.token_mint_address WHEN 'So11111111111111111111111111111111111111111' THEN 'So11111111111111111111111111111111111111112' ELSE t.token_mint_address END AS mint,
           CASE WHEN t.to_owner = '7HeD6sLLqAnKVRuSfc1Ko3BSPMNKWgGTiWLKXJF31vKM' THEN IF(f.address IS NULL AND (t.token_mint_address IN ('So11111111111111111111111111111111111111111', 'So11111111111111111111111111111111111111112') OR b.tx_id IS NOT NULL), CAST(t.amount AS INT256))
                WHEN t.token_mint_address IN ('So11111111111111111111111111111111111111111', 'So11111111111111111111111111111111111111112') AND t.to_owner IS NOT NULL AND o.address IS NULL
                     AND (t.from_owner <> '7HeD6sLLqAnKVRuSfc1Ko3BSPMNKWgGTiWLKXJF31vKM' OR t.block_date >= DATE '2026-01-20') THEN -CAST(t.amount AS INT256)
           END AS raw
    FROM tokens_solana.transfers t
    LEFT JOIN own f ON f.address = t.from_owner
    LEFT JOIN own o ON o.address = t.to_owner
    LEFT JOIN bloom b ON b.tx_id = t.tx_id
    WHERE t.block_date = DATE '{{day}}' AND t.action = 'transfer'
      AND t.token_mint_address IN ('So11111111111111111111111111111111111111111', 'So11111111111111111111111111111111111111112', 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v', 'Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB', 'USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB')
      AND (t.to_owner = '7HeD6sLLqAnKVRuSfc1Ko3BSPMNKWgGTiWLKXJF31vKM' OR t.from_owner IN ('7HeD6sLLqAnKVRuSfc1Ko3BSPMNKWgGTiWLKXJF31vKM', '77k7gzmr7UAtGUrWeL3oA5ZHvmufavZWFzCkQstb3w1c', '6yjgxVSev9QRe7CB3H3xziWysgtCa3qEuwnUWQQuQfAi'))
  )
  WHERE raw IS NOT NULL
  GROUP BY 1, 2, 3
)
