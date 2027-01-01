# Kaffe: design

Status: restyle (iteration **v4**) waiting for the operator's review. Stylesheet: `design/restyle.css`.
Restyle only (`docs/design/BASELINE.md` §7): colours, material, edges, shadow, blur, radius, hover and focus.
No screen, size, spacing, word, number, icon or behaviour changes.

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

## App icon per colour style (v5)
- **Icon limit:** every pair of installed icons differs by 9.0 % or less (Chrome's `imageDiffValue`, 192 px). Measure
  again on the PNGs that ship, and keep a test for it. A new tile colour has to pass this first.
- **Manifest:** one per style with the same `id` (`/kaffe/`) and versioned icon URLs; only the icons differ. The
  manifest link and `apple-touch-icon` follow the style, both at first paint (`index.html` script) and on change.
- **PNG set per new style:** 192, 512, maskable 512 and apple-touch 180, cached by the service worker.
- **Note:** `colours.note.{android,ios,desktop}`, only when `pwa.installed`, under the three style buttons
  (`text-[12px] leading-relaxed text-muted`). `isIos()` first, then an Android user agent, else computer. Plain text,
  nothing focusable. Exact wording: `MOCKS.md`.
- **Install guide:** `InstallGuide` reads the style itself (`useTheme`), so the menu and the header button agree.
  The picture stays decorative (`alt=""`).

### Design to code map
| Design | Built in |
|---|---|
| Note under Colours | `src/shared/components/AppMenu.tsx`, `src/i18n/en.ts`, `src/i18n/es.ts` |
| Guide icon | `src/shared/components/InstallGuide.tsx` |
| Icons and manifests | `public/icons/`, `public/` (from `design/icons/*.svg`) |
| Manifest and touch icon switch | `src/shared/lib/theme.ts`, `index.html` |

## Send to another device (v6, waiting for review)
- **One dialog, one view at a time:** choose → what is in the file → result. Only one accent button per view. When a
  file is chosen, the send buttons leave.
- **Sync is by hand** and the texts say so. Never “synced”, “received” or “up to date on both”.
- **Tone:** a closed share menu is muted text; a failure is orange with a way out and “Nothing changed”; Replace is
  red, below a divider, with the confirmation it has today.
- **Keyboard:** (i), main button, download, folder, open a file, Close. In the file view: Merge, Replace, Close.
  Escape closes. After a view changes, move focus to its title or message; results use `role="status"`, failures
  `role="alert"`. Result titles are normal text with a green tick (the green text fails on Coffee cherry).
- **Counts:** number first (17 px, tabular), label after, two columns; zero rows hidden.
- **Small screens:** the dialog scrolls inside 90 % of the height, as today.
- **Tells:** none added; the captured ones are the shipped app's.

### Design to code map
| Design | Built in |
|---|---|
| Dialog and its states | `src/shared/components/BackupDialog.tsx` |
| Menu line, all texts | `src/shared/components/AppMenu.tsx`, `src/i18n/en.ts`, `src/i18n/es.ts` |
| Merge rules, edit times, `.txt` | `src/shared/lib/backup.ts` |

## Your grinder's real number (v7, waiting for review)
- **One control** replaces “My grinder offset”: − number +. The number can be typed. It is the number on the grinder,
  in its own units (clicks, dial number, rotation.number.tick). One press is one real notch. No “+3”.
- **The big number is always the one to turn to:** in the card, the tile and the recipe steps. With a lesson from
  tasted cups it differs from “Your setting”, and the line under the control says why.
- **Limits:** only the burr-safe stop disables −. Past the usual range the number is kept and a pill says so.
- **Back:** “Use {Kaffe’s number}” removes the correction; “Restore {yours}” brings it back until the view is left.
- **Desktop card:** the control sits above the Grinder row, so its words show without scrolling. Sheets keep Grinder first.
- **Keyboard and screen readers:** order −, number, +, Use/Restore. The number is a spin button (arrow keys move one
  notch, Enter saves what was typed). − and + say where they lead (“One click finer, to 23”). The line under it is
  `role="status"`. Targets are 44 px on touch, 32 px in the desktop card.
- **Contrast:** existing text tokens only (`fg`, `muted`, `accent-ink`); the pill's orange is its border, not its text.
  No new token.
- **Help (i):** replaces the “Starting clicks from Honest Coffee Guide…” text in the Grind (i). Texts: `MOCKS.md`.

### Design to code map
| Design | Built in |
|---|---|
| Control, card, tile, sheet, Kitchen setup | `src/brew/pages/BrewPage.tsx`, `src/brew/components/` |
| Correction per grinder, safe stop, past range | `src/brew/lib/grinders.ts`, `src/brew/lib/dialIn.ts` |
| Texts | `src/i18n/en.ts`, `src/i18n/es.ts` |
