# Proposal

## Why

The README images still show the brand from before the landing redesign: a vermilion accent on cold charcoal, other typefaces, and the old line "Trade the signal." The site now uses a gold accent on a warm ground, Onest and JetBrains Mono, and the headline "Solana revenue, unlocked for trading". The banner is a PNG with no source in the repository, so it drifts with every redesign. The README also shows the brand only and never the product.

## What Changes

- `assets/wordmark-badge.svg` takes the current colors: ground `#0c0a08`, rule `#2b2620`, accent `#c9a45a`. The geometry stays the same.
- New `assets/banner.html` is the source of the banner. It uses the site's tokens, fonts and mark, the headline "Solana revenue, unlocked for trading", and three chips: "11 sectors", "Verifiable revenue records", "Built on Solana". "per-tx" goes, because visitor-facing text says "revenue record".
- `assets/readme-banner.png` is rendered from `banner.html` with headless Chrome at 2400×880 (1200×440 at 2x). The command sits in a comment at the top of `banner.html`. No new dependency.
- New `assets/readme-trade.png`: `/trade` at 1440×900, 2x, with a connected wallet and a 0.50-contract Long on `APPS`. The chart shows the entry and liquidation lines and the fill marker, and `Positions` shows the row. It is captured once with Playwright and a fake Wallet Standard wallet. The fake wallet is saved as `assets/fake-wallet.js` so the capture can be repeated.
- `README.md` keeps the banner at the top and shows the trading screenshot in "Run the page".

Out of scope: README text beyond the image lines, the one-pager, the landing page and its assets in `frontend/public/assets`, any automated screenshot script.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The README and its images are not part of any spec, and product behavior does not change; the change sets `skip_specs: true`.

## Impact

- Files: `assets/wordmark-badge.svg`, new `assets/banner.html`, new `assets/fake-wallet.js`, `README.md`. The images ended up as lossless WebP (the two PNGs weighed 743 KB together): `assets/readme-banner.png` is replaced by `assets/readme-banner.webp`, and the screenshot is `assets/readme-trade.webp`.
- Repository size: the two PNGs together should weigh less than the current banner (742 KB). If they do not, both are stored as WebP instead.
- No code, data, or dependency change.
