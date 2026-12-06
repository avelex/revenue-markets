# Tasks

## 1. Hero Repositioning

- [x] 1.1 Update `frontend/src/landing/Hero.tsx` headline to "Unlock new markets." / "Solana sector <em>revenue.</em>", lead sentence to describe the three revenue instruments (removing the "zero trading fees" claim), and tape origin label to "revenue markets" (both loaded and loading states); verify by running `pnpm --dir frontend typecheck` and inspecting rendered hero text.
- [x] 1.2 Update Hero headline CSS in `frontend/src/styles.css` to replace the blurred `.line-noise` treatment with a crisp two-tone editorial contrast while keeping Signal Vermilion emphasis on `<em>`; verify visually in the browser at 1440px and 390px.

## 2. Products Section

- [x] 2.1 Create `frontend/src/landing/Products.tsx` (`<section id="products" className="surface">`) displaying the claim heading ("One revenue layer, three instruments") and three cards in order: Revenue Index (with dynamic sector count, registered protocol count, and 14-day revenue total read from `Loaded<Board>`, omitted without fallback numbers when loading or unavailable, linking to `#markets`), Perpetual Markets (linking to `/trade`), and Revenue Oracle (linking to `#verify`), with no status badges, leverage tiers, margin figures, or raw hashes; verify with `pnpm --dir frontend typecheck`.
- [x] 2.2 Add compact `#products` layout and responsive 3-column-to-1-column card grid styles in `frontend/src/styles.css` (`min-height: auto`, sharp `--radius`, consistent spacing and hover/focus states); verify no horizontal overflow or clipped text at 1440px, 768px, 390px, and 320px.

## 3. Page Assembly, Surface Rhythm, and Navigation

- [x] 3.1 Wire `<Products data={board} />` immediately after `<Hero print={print} />` in `frontend/src/landing/Landing.tsx` and update surface classes on `Calc.tsx` (`--ground`) and `Markets.tsx` (`surface`) so every adjacent block alternates cleanly; verify block order and contrast across all six sections in the browser.
- [x] 3.2 Update `frontend/src/components/Header.tsx` (`SECTIONS` array and mobile drawer) and `frontend/src/components/Footer.tsx` (page nav links and footer summary copy) to include `Products` (`#products`) and describe the three revenue market instruments while keeping the devnet notice; verify desktop nav, mobile drawer, and scrollspy active state jump cleanly to `#products`, `#markets`, and `#verify`.

## 4. End-to-End Verification

- [x] 4.1 Run `pnpm --dir frontend test`, `pnpm --dir frontend typecheck`, and `pnpm --dir frontend build` and confirm all checks exit 0.
- [x] 4.2 Verify the built landing page in a browser at 1440px, 390px, and 320px widths, with keyboard-only Tab navigation across header and `#products` links, and with `/data/2026-11-30/index.json` blocked to confirm Revenue Index omits numeric counts cleanly without fallback values.

## Workflow follow-up

- Archive the change with `openspec archive landing-products-positioning` after implementation and review pass.
