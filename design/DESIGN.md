# Kaffe: design

Status: iteration **v5**, two colour directions on Brew, waiting for the operator's pick. The sections after the next one
describe v4 (`design/restyle.css`), which the other screens still show.
Restyle only (`docs/design/BASELINE.md` §7): colours, material, edges, shadow, blur, radius, hover and focus.
No screen, size, spacing, word, number, icon or behaviour changes.

## v5: what changes from v4
The operator found v4 too close to today. Day is now **tinted glass** over a backdrop you can see, not solid porcelain.
The extra contrast risk of §6 is handled with a 60 % card tint, a more solid panel (88 %) for long text, and measured
text contrast (lowest 4.59:1). Night stays **obsidian**: near-black page, three steps, a clearly lit top edge, coloured
light behind. Cards have no blur of their own because the backdrop is already soft. Bars, menus and sheet headers are
**liquid glass** (46 to 66 % tint, blur 22 px, 14 px on phones); sheet bodies are 95 % opaque. Reduced transparency and
more contrast give solid surfaces (checked). The colours are coffee's own (roasted beans and milk in A, the fruit in B),
taken from no baseline example or product. Green stays on the logo only.

Files: `direction-base.css` (material, shared) plus `direction-a.css` or `direction-b.css` (colours), linked after
`restyle.css` in the scratch copy of the build, which loads them for `/?dir=a` and `/?dir=b` (`capture-restyle.json`,
pages `brew-a`, `brew-b`). After the pick, the chosen pair is merged into `restyle.css`.

Tells: `brew-a` and `brew-b` are within budget (2: Inter and the pulsing dot, both in today's app).

## Material today
- **Night:** "obsidian" cards (near-black, a faint white sheen, a hairline edge). Floating bars are a neutral grey
  glass; menus and sheets are plain solid cards.
- **Day:** flat white cards with a soft shadow on a pale mint-grey canvas. The backdrop glow is switched off.
- **Already good, kept:** one accent, the dark hero banner, the dark rail by day, warm only for the main action,
  solid cards under charts and forms, the opaque phone header.

## Material proposed: "green bean by day, dark roast by night"
| Layer | Day | Night |
|---|---|---|
| Canvas | sage with a still light scene (leaf green, a trace of crema) | near-black green, the same scene, fainter |
| Cards | **solid** porcelain, white lit top edge, green-grey hairline, shadow in the canvas's hue | **obsidian**: three clear steps (canvas, card, raised card), one lit top edge, leaf green deep inside |
| Bars, menus, sheets | liquid glass: tint, rim, lit edge, blur | the same, over dark |
| Running timer, Live tab | solid, no blur | solid, no blur |

**Why solid by day** (§6: obsidian by day becomes solid with a tinted neutral). Kaffe's screens are dense: up to seven
cards of 12–13 px values, charts and forms in one view. Tinted glass would lower the contrast of that small text and
put a changing backdrop behind charts. The day identity comes from the hue instead: every neutral leans to the sage of
green coffee.

**Why these colours.** They come from coffee before and after the roast, and from the mint and banner green Kaffe
already uses. The accent stays Kaffe's mint and the warm stays its crema orange. Only the neutrals, the depth steps and
the day's text greens moved. None is taken from the baseline examples or another product.

**Sheets** hold text and forms, so the glass is in the rim and header; from 76 px down the body is 97–98.5 % opaque.

**Floating layer rules.** Phone blur is 16 px, wider screens 28 px. No blur on the running timer's dock or anywhere on
the Live tab (§6 limit 2). Reduced transparency, more contrast and browsers without `backdrop-filter` get solid surfaces.

**Phone header:** left opaque. Safari 26 blurs the top edge itself (commit d3eeaba), and glass there brings that back.

**Focus:** one 2 px ring, offset 2 px (dark green by day, mint on dark surfaces). In value rows that clip their
content, the ring sits just inside the field. Keyboard order is unchanged.

## For the build
`restyle.css` finds floating surfaces by their utility classes and ARIA roles, because no app code may change in this
card. After approval the build should move the values into `src/index.css` and name the materials as utilities
(menu, sheet), not copy the selectors. The colours set in code are listed in `MOCKS.md`.

## Tells
`factory-tells` flags the captured pages for Inter, sparkle icons and the pulsing dot. All three are in today's app and
a restyle may not change them; none is added here.

## Design → code map (ADR.md §Repo layout)
| Page | Built in |
|------|----------|
| Frame (header, rail) | `src/App.tsx`, `src/shared/components/` |
| welcome | `src/shared/components/Welcome.tsx` |
| brew | `src/brew/pages/`, `src/brew/components/` |
| roast-plan, roast-live, roast-review, roast-library | `src/roast/` |
| science | `src/shared/pages/SciencePage.tsx`, `src/science/content.ts` |
| colors, material, type, spacing | `src/index.css` |
