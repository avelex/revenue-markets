<h1>
  <img alt="REM" src="assets/wordmark-badge.svg" height="36">
</h1>

REM indexes daily protocol revenue across major Solana sectors and turns each sector's share into a tradeable perpetual market — see the [one-pager](One-Pager.md) for full details.

![REM — Perpetual Revenue Markets. Trade the signal.](assets/readme-banner.png)

---

## Run the page

The page is a Vite and React application in `frontend/`. It needs Node and `pnpm`.

```sh
pnpm --dir frontend install
pnpm --dir frontend dev
```

Then open http://127.0.0.1:5173/. The landing page is at `/`, the trading page at `/trade`. The application reads the published `data/` and `registry/` files from the repository root through the symlinks `frontend/public/data` and `frontend/public/registry`.

Other commands: `pnpm --dir frontend test` runs the unit tests, `pnpm --dir frontend build` typechecks and writes `frontend/dist`, and `pnpm --dir frontend preview` serves that build.
