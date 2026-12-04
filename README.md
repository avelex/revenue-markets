# revenue-markets
revenue perps on Solana

Run the page locally: `python3 -m http.server --bind 127.0.0.1 8000` in the repository root, then open http://127.0.0.1:8000/

## Example data

`data/examples.json` holds the two index examples of the landing page: the 14-day revenue in dollars of `LAUNCH` with daily BTC and SOL prices, and of `PREDICT` and `PERPS` with the start days of two Solana hackathons. Revenue comes from DefiLlama's daily series for the registered protocols, prices from DefiLlama's coins endpoint. The file is frozen: the daily run does not touch it. To rewrite it, edit the windows in `indexer/examples.py` and run `python3 indexer/examples.py` in the repository root; `python3 indexer/examples.py --test` runs its self-check.
