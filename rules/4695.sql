-- bloXroute (4695): SOL received by the seven tip collectors, less wrapped SOL the payer wallets send to the Jito tip accounts
WITH tx AS (
  SELECT day, tx_id, 'So11111111111111111111111111111111111111112' AS mint, CAST(SUM(raw) AS INT256) AS raw
  FROM (
    SELECT CAST(block_time AS date) AS day, tx_id, CAST(balance_change AS INT256) AS raw
    FROM solana.account_activity
    WHERE address IN ('HWEoBxYs7ssKuudEjzjmpfJVX7Dvi7wescFsVx2L5yoY', '7ks326H4LbMVaUC8nW5FpC5EoAf5eK5pf4Dsx4HDQLpq', '95cfoy472fcQHaw4tPGBTKpn6ZQnfEPfBgDQx6gcRmRg',
                      '6GZVKMaoWry4UFiydjeQU9nmAxj3hEARAStQ7Hc2z6TB', 'HZTmLyC683y74TW3HtGbNX5orxjm2sPuZBEYwwSgAM8v', 'FogxVNs6Mm2w9rnGL1vkARSwJxvLE8mujTv3LK8RnUhF',
                      '3UQUKjhMKaY2S6bjcQD6yHB7utcZt5bfarRCmctpRtUd')
      AND address_prefix IN ('HW', '7k', '95', '6G', 'HZ', 'Fo', '3U')
      AND block_time >= TIMESTAMP '{{day}} 00:00:00' AND block_time < TIMESTAMP '{{day}} 00:00:00' + INTERVAL '1' DAY
      AND tx_success AND balance_change > 0 AND token_mint_address IS NULL
    UNION ALL
    SELECT block_date, tx_id, -CAST(amount AS INT256)
    FROM tokens_solana.transfers
    WHERE block_date = DATE '{{day}}'
      AND token_mint_address = 'So11111111111111111111111111111111111111112'  -- wrapped SOL only, as in the adapter; native SOL tips are not subtracted
      AND from_owner IN ('HWEoBxYs7ssKuudEjzjmpfJVX7Dvi7wescFsVx2L5yoY', '6hdYtb9J7tsjxmLrYRFt2dBQBZdPwuhwuqN6PJvW6jr8', '3HvzU9NjPHGPJRiKjhWtzJj2tpUEYvnd5Gd9BQJ2CY14', 'H5XW7pfEfBY4J89WSJywcU3ioqyyAaLBXSdyGa6yHjn1',
                         '6eVdneurMzjX6NQkRvDJeBMmREy5vBFe6UD1DzApywr6', 'BCqV8d56F9QiYWyFCY3Q2nGaRHb5kRsTEzD5juAbZCZ1', 'HKXPPT7hoqqP84aMJZbkBRDUudDzqaD4RDBtjSeteECz', 'C2mqAimGSCmH3GswkBhrZLjiFJiVaM2umMuDCpibqoKG',
                         '5V5e274Ryp2sU9HgCwbTjoCz1fYycJLnsQet4ZXBMPGK', 'ASYG4VzWea823JE7TUp8WxFgh8pmjQqVmuc25mDaAxA9', 'GhXabK217qeLooycvKyd4okcBDSTyzXefS8o7xBPfK6w', 'D8b8W3anZbmgKi38oHYKD3AganRFyznS4zXqFSzCw5iy',
                         'EhoHfiEooZYkEYJfWfVkPtWiBxnLLuZhfDrPZdHentda', 'DGgAJynzGt9NzwJJEMHVZXnEUGHtjUdTem1X923qW8U4', 'A7acuGYiyGoHCRjp54qmE3WL1FPjZkEWgiSXqwyBRmET', 'CDMohwhWrwX8HU1PM4zmUGZ7scBqZT3CzUjp8HPAovLZ',
                         '7oPG3Tdgvp76J4DtA92TDipRE9sSuXdvDYgBsoucuT3c', 'DWefypurz5psZ4b1pBcW23pBKtiEpXjddZ5oeLU2pF1e', '4Y1rM889ZicH94m8vYMAgRxH6izYfy2N7QYpwiRYTsGg', '9a6qjHKGAEcFf8L43tZszqXuCDG3F2gYmhSyPFNUpbkh',
                         'E39tezXPmZwaunHXK2UCvsUNkChNvTPFF5kWoAVBrNGn', 'nWKzRJxu8tWU54x5eMnnUoFqvMFR5ZMdaBwm5svKwR6', '9vTpfGYN2jtjZgXQ7gihyHmN3FseLP7uW1CWMdsgcny', '2h2JLfaWg9QNVCqP2N7ynTz5vMBpytXBiDjKvewCqV9H',
                         'Ai3gvnvUYNKrhNgzPohTBpJrff3BJZ8EfDYRA8oEtrHD', 'GS9GRPgQjTBrJamgT2R1Q8YX2uYCikPQM6n8PnbPw91n', '7h7C6BmUMzPDzf8CsW26PmDsB5hRmBsSADp9AvYvqaZL', '8F4EjyYvxoYViug5CwDs94C6Tw2hhjFWTRwzpJ6BmZQQ',
                         '3Tjrxwr16AnE3fZ4EYeeHRNQSk2rvFyCG3zBDsFp1dBv', '3wMPWfuxoXw2kahQubEDDfdySghF2p6bVpmSpqugbu2g', 'GJu2DrGiLgyLMJu8evJuAec6Q5QG6Bqy9RmaNd3pV7vF', '9C7PEmDoN2Y8Berwp2rCV7fNkkGHUGFMVFMNpQ5uFSA4',
                         '6ndTFQA2G4Ff1Kpf6HLUbjMB9iDad8EgCvqMZFvK1kbo', '5afiZP4mK8pkedULx1znPu4WxJ1EgimERYqhsvxWnwZZ', '27wfkTE5i7LsJyZAJpA9zfzarVnKxaRt4KTujkahZxJz', 'Btw8oKwNh6wc9XYKBhwBMNrxaJU8GaLGLK3vkzssmkSA',
                         'BpH7zAZspzUdWFBJf4pu4Vx2rory2GAjgEJfurwkJGGe', 'JBdB3uFvA3886SmTcPaqGXUg6S1AAbDPEqoy2JG8muib', 'Ln5Cc1EwFMe8UnyWsCQZmh9C27zAu4MYBW1kpJ4vrUX', 'p8UB2eiJHVwhENxVNPTJjxBevusErHtXb2GSgiG7pYw')
      AND to_owner IN ('96gYZGLnJYVFmbjzopPSU6QiEV5fGqZNyN9nmNhvrZU5', 'HFqU5x63VTqvQss8hp11i4wVV8bD44PvwucfZ2bU7gRe', 'Cw8CFyM9FkoMi7K7Crf6HNQqf4uEMzpKw6QNghXLvLkY', 'ADaUMid9yfUytqMBgopwjb2DTLSokTSzL1zt6iGPaS49',
                       'DfXygSm4jCyNCybVYYK6DwvWqjKee8pbDmJGcLWNDXjh', 'ADuUkR4vqLUMWXxW9gh6D6L8pMSawimctcNZ5pGwDcEt', 'DttWaMuVvTiduZRnguLF7jNxTgiMBZ1hyAumKUiL2KRL', '3AVi9Tg9Uo68tJfuvoKvqKNWKkC5wPdSSdeBnizKZ6jT')
  )
  GROUP BY 1, 2
)
