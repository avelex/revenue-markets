# Proposal

## Why

For the Solana Foundation "Perps and Prediction Markets" hackathon, most submissions pitch standard token perpetual DEXs or prediction market clones. Our current landing page lead ("Access 10+ sector revenue markets with zero trading fees and on-chain settlement") reads like a generic perp pitch—and contradicts the trading page's actual fees—hiding our real wedge: unlocking Solana sector protocol revenue as a new tradable market built on three connected instruments (Revenue Index, Perpetual Markets, and Revenue Oracle).

## What Changes

- Reframe the Hero headline, lead sentence, and tape badge around unlocking sector revenue markets on Solana instead of a generic perp DEX pitch or social-noise tagline, while removing the inaccurate "zero trading fees" claim.
- Insert a compact `Products` section (`#products`) immediately after the Hero presenting the three-instrument stack in order: **Revenue Index**, **Perpetual Markets**, and **Revenue Oracle**, each linking directly to its proof or interactive surface (`#markets`, `/trade`, `#verify`) with live index counts loaded from published data and no deployment-status badges.
- Update header, mobile menu, and footer page navigation to include `Products` (`#products`) alongside `Markets` and `Verify`.
- Update the footer project summary to describe the three-instrument revenue market stack rather than perpetuals alone.
- Keep all downstream sections (`Calc`, `Markets`, `Verify`, `Closing`) intact as proof and conversion for the three instruments.

## Capabilities

### New Capabilities

_(None)_

### Modified Capabilities

- `landing-page`: Update page structure from five to six blocks (inserting `Products` after `Hero` and adding `#products` to navigation), update Hero copy and Solana positioning requirements, update heading-pitch flow, and add requirements for the `Products` block (three instruments, live published counts, destination links, no status badges).

## Impact

- `frontend/src/landing/Landing.tsx` (block order and passing `board` data to `Products`)
- `frontend/src/landing/Hero.tsx` (headline, lead copy, tape origin label, crisp headline styling without blur)
- `frontend/src/landing/Products.tsx` (new section component)
- `frontend/src/components/Header.tsx` and `frontend/src/components/Footer.tsx` (`Products` nav link and updated footer summary)
- `frontend/src/styles.css` (Hero headline crisp styling, `#products` compact 3-column architectural grid and responsive breakpoints, section surface alternation)
- `openspec/specs/landing-page/spec.md` (via delta spec)
