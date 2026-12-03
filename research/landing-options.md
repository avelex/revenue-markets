# Landing page redesign: options review

Date: 2026-12-03. Status: no option chosen yet.

Seven full-page previews. Each keeps the nine blocks of the `landing-page` spec in order, uses the current copy with small changes, and shows the data of the 2026-11-30 index. The links are private to the owner until shared from the page's Share menu.

## Options

The first palette listed opens by default. Each preview has a palette switcher at the bottom of the page; it is not part of the design.

| Option | First screen | Palettes | Strength | Weakness |
|---|---|---|---|---|
| [A. Share map](https://claude.ai/artifact/ArbP3SZbt261X6wkGjLqwd) | Map of sectors and protocols, areas to scale | Poster, Solana | Explains "share" in one second | Static and loud |
| [B. Rotation](https://claude.ai/artifact/LNcpVzeBxURjKSMVn8cKwG) | One year of sector shares as a stream | Pine, Midnight, Graphite, Oxblood, Frost, Solana | Trading feel | Almost all of the hero data is provisional |
| [C. Traced number](https://claude.ai/artifact/5WzhPYYxVZLfAvmVLbgaRV) | 31.35 fans out to protocols, days and transactions | Yellow, Quiet yellow, Ledger green, Ink blue, Wine, Solana | Shows the proof before any scroll | Dense; the phone gets a fixed list |
| [D. Counted dots](https://claude.ai/artifact/WGWh8132XcYbj1TX8PSN7y) | Dots worth $2,500 each ($5,000 on phones), grouped by sector or protocol | Vermilion, Night, Solana | Fits "what they pay for" | Circles are hard to compare; some labels sit tight |
| [E. Product window](https://claude.ai/artifact/UrTXuPoSKojWLrBA7F9Tjp) | Working market window under a centred title | Sage, Daylight, Solana | Looks like a finished product | Least distinctive |
| [F. Scale model](https://claude.ai/artifact/AgboGsMu6hds2KKNBM5995) | 3D blocks: 11 sectors by 14 days, height is daily revenue | Plaster, Dusk, Solana | Strongest picture; the blocks use only own data | Tall blocks hide others; shows dollars, not the index |
| [G. Model and trace](https://claude.ai/artifact/UaHrw2ZvXZbqk3Ra6VKirv) | F's model; a click on a block opens its trace in the verify block | Plaster, Ledger green, Dusk, Solana | Picture and proof together | No ribbons on the phone; for `LAUNCH`, `pump.fun` (94%) fills most of the trace |

## Ranking

Best palette for each option:

1. G in Ledger green
2. F in Plaster
3. C in Ledger green
4. B in Solana
5. E in Sage
6. D in Vermilion
7. A in Poster

Recommendation: G in Ledger green. For the clearest Solana look at the hackathon, B in Solana. The safest choice is E in Sage.

## Colour notes

- **Black and yellow (C).** Yellow works as a thin marker on the trace and on single figures. In full blocks ("The price is the bet", the closing section) it looks cheap: sale poster, warning sign, Binance. The other C palettes use a dark closing block, a softer marker and ink instead of pure black.
- **Solana.** The palettes use purple `#9945FF`, green `#14F195` and near-black `#19161C`, flat, without the gradient. The values were written from memory and must be checked against Solana's brand page. They signal a Solana project at once but are shared by many Solana apps. In C and G the purple and green "fact / bet" pair is loud and should be softened.

## Spec changes needed at build

- **Hero.** The hero requirement does not mention a transaction trace (C) or a model with click-to-trace (G).
- **Verify.** The drill-down requirement needs the trace (G).
- **Headings.** "The index is the fact. The price is the bet." becomes two headings in C and G.
- **Loss case.** The spec asks for one line. B and C give it a panel, and E places it in its own card.
- **Network figure.** All seven options show $17.7M for the network's own revenue. It comes from `One-Pager.md` and is not on the current page.

## Preview limits

- "Revenue Markets" stands in for `[NAME]`.
- "Trade" buttons lead to the closing block, because `trade.html` does not exist.
- Transaction lists show the first six entries.
- The previews are separate from `index.html`; nothing in the page has changed.

## Checks

- No script errors and no sideways scroll at 1440, 720 and 390 px. After the palette switcher was added, A, B and C were rechecked only at 390 px. G's last fix was rechecked at 1440, 900 and 390, not 720.
- Palettes were viewed at 1440 px on selected screens only.
- Not done: contrast ratios and the taste-skill finish gate. Both belong to the real build.
