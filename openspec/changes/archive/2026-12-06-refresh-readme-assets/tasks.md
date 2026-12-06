# Tasks

## 1. Brand assets

- [x] 1.1 Recolor `assets/wordmark-badge.svg` to ground `#0c0a08`, stroke `#2b2620` and accent `#c9a45a`, keeping its geometry. Verify: `git diff` shows only color values changed, and the badge renders on both GitHub light and dark backgrounds.
- [x] 1.2 Write `assets/banner.html` (1200×440 CSS px): the mark from `frontend/public/assets/logo.svg`, "Solana revenue, unlocked for trading", the chips "11 sectors", "Verifiable revenue records" and "Built on Solana" with `frontend/public/assets/solana-logo.svg`, Onest and JetBrains Mono, the site's tokens. Put the render command in a comment at its top. Verify: the page opened in a browser matches the landing page palette and type.
- [x] 1.3 Render `assets/readme-banner.png` with the command from 1.2 (headless Chrome, `--window-size=1200,440`, `--force-device-scale-factor=2`). Verify: `sips -g pixelWidth -g pixelHeight` reports 2400×880 and the image shows no cut-off text or missing font.

## 2. Product screenshot

- [x] 2.1 Save the fake Wallet Standard wallet used to check `connect-solana-wallet` as `assets/fake-wallet.js`, with a header comment saying it is for README captures only. Verify: loaded as a Playwright init script, `/trade` lists the fake wallet in the wallet dialog.
- [x] 2.2 Capture `assets/readme-trade.png`: the full `/trade` page at 1440 px wide (1053 px tall, so the `Positions` row fits), 2x, wallet connected, a 0.50-contract Long on `APPS`, with the `Positions` tab visible. Verify: the image shows the shortened address with "Simulated USDC", the entry line and fill marker on the chart, and the position row with its liquidation index. The liquidation line itself sits at 1.62 pp, outside the chart's 24–44 pp scale, so it is shown in the row instead of on the chart.

## 3. README

- [x] 3.1 Add the trading screenshot to "Run the page" in `README.md` with alt text that describes it. Keep the banner line, and update its alt text to the new headline. Verify: a local render of the README's image lines in Chrome loads the badge, the banner and the screenshot.
- [x] 3.2 Check the weight of the images. Verify: `readme-banner.png` and `readme-trade.png` together weigh less than 742 KB; if not, store both as WebP, update the README links, and check again. Result: the PNGs weighed 743 KB together, so both are lossless WebP, 257 KB together.

## Workflow follow-up

- Archive this change; it has no spec deltas (`skip_specs: true`).
