# Kaffe: design

Status: iteration **v7**, three colour styles and the "Colours" setting, waiting for review.
Restyle only (`docs/design/BASELINE.md` §7): colours, material, edges, shadow, blur, radius, hover and focus.
No screen, size, spacing, word, number, icon meaning or behaviour changes. Approved exceptions: logo and icon colours, and one
new setting, "Colours".

## Material today
- **Night:** near-black "obsidian" cards with a faint white sheen; neutral grey glass bars; solid menus and sheets.
- **Day:** flat white cards on a pale mint-grey canvas, backdrop glow off.
- **Kept:** one accent, the dark hero banner and rail, warm for the main action, the opaque running timer.

## Colour styles
| Style | Mood | Material by day | Night |
|---|---|---|---|
| **Honey latte** (default) | beans and steamed milk: espresso, caramel, honey | tinted glass over a soft latte backdrop | obsidian, amber light |
| **Coffee cherry** | the ripe fruit: cherry red and plum over cacao | tinted glass over a soft rose backdrop | obsidian, cherry and plum light |
| **Kaffe green** | the previous look (v4) | solid porcelain cards on sage | obsidian with a trace of leaf green |

A style is one named set of tokens for day and one for night (`design/restyle.css`, part 1); the rules (part 2) only read
tokens, so another style needs two new sets, a sample and a logo, and no screen changes. `data-style` on `<html>` picks the
set; `data-theme` still picks day or night. The installed icon, tab and share picture do not follow the style.

**"Colours" interaction:** three buttons in a labelled group, in the menu's Tab order after "Theme"; Space or Enter picks;
the menu stays open and the colours change at once.

## Material proposed (Honey latte and Coffee cherry)
| Layer | Day | Night |
|---|---|---|
| Canvas | soft latte backdrop | near-black brown with amber light |
| Cards | **tinted cream glass** (60 %), white lit edge | **obsidian**: three steps, one clear gold top edge |
| Long text, steps | 88 % solid panel | 92 % solid panel |
| Bars, menus, sheet headers | liquid glass | liquid glass |
| Sheet bodies | 95 % opaque | 95 % opaque |
| Running timer, Live tab | solid, no blur | solid, no blur |

**Why tinted glass by day.** The operator asked to see the new style at first glance. §6's risk (small text on a
changing backdrop) is handled with the solid panel for long text, a backdrop that is one still soft scene, and measured
contrast (`tokens.md`). Cards have no blur of their own.

**Why Honey latte's colours.** Roasted beans and steamed milk: espresso, mocha, caramel and honey. Taken from no baseline
example or product.

**Clean glass over the dark banner.** By day the blur behind sheet headers is brightened, so the banner shows as a warm tint.
Menus are 90 to 95 % opaque, nearly solid on a phone, so the banner's buttons never show through in patches.

**Logo and icon.** Same bean, same size. In the app the tile follows the theme (for example caramel by day, latte cream by night;
both read on the dark rail and on the header). The installed icon is one fixed version, because a launcher cannot
follow the app's theme.

**Phone header:** glass, with the strip under the status bar opaque (Safari 26, commit d3eeaba). Needs a real iPhone.

**Fallbacks:** reduced transparency, more contrast and no `backdrop-filter` give solid surfaces.

**Focus:** one 2 px ring, offset 2 px; inside the field in value rows that clip. Keyboard order is unchanged.

## For the build
`restyle.css` finds surfaces by utility classes, ARIA roles and colour attributes, because this card may not change app
code. The build should move the values into `src/index.css` and the files listed in `MOCKS.md`, with named material
utilities, and not copy the selectors.

## Tells
`factory-tells` flags Inter, the pulsing dot and, on Brew and the Roast pages, sparkle icons (3 tells, over the budget of 2).
All are in today's app and a restyle may not change them: kept, none added.

## Design → code map (ADR.md §Repo layout)
| Page | Built in |
|------|----------|
| Frame (header, rail) | `src/App.tsx`, `src/shared/components/` |
| welcome | `src/shared/components/Welcome.tsx` |
| brew | `src/brew/pages/`, `src/brew/components/` |
| roast-plan, roast-live, roast-review, roast-library | `src/roast/` |
| science | `src/shared/pages/SciencePage.tsx`, `src/science/content.ts` |
| colours, material | `src/index.css` |
| "Colours" row | `src/shared/components/AppMenu.tsx`, `src/shared/lib/theme.ts` |
| logo, app icon, share picture | `public/icons/`, `public/og.png` |
