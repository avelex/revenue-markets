# revenue-markets
revenue perps on Solana

## Run the page

The page is a Vite and React application in `frontend/`. It needs Node and `pnpm`.

```sh
pnpm --dir frontend install
pnpm --dir frontend dev
```

Then open http://127.0.0.1:5173/. The landing page is at `/`, the trading page at `/trade`. The application reads the published `data/` and `registry/` files from the repository root through the symlinks `frontend/public/data` and `frontend/public/registry`.

Other commands: `pnpm --dir frontend test` runs the unit tests, `pnpm --dir frontend build` typechecks and writes `frontend/dist`, and `pnpm --dir frontend preview` serves that build.

## Example data

`data/examples.json` holds the two index examples of the landing page: the 14-day revenue in dollars of `LAUNCH` with daily BTC and SOL prices, and of `PREDICT` and `PERPS` with the start days of two Solana hackathons. Revenue comes from DefiLlama's daily series for the registered protocols, prices from DefiLlama's coins endpoint. The file is frozen: the daily run does not touch it. To rewrite it, edit the windows in `indexer/examples.py` and run `python3 indexer/examples.py` in the repository root; `python3 indexer/examples.py --test` runs its self-check.
