# Kaffe mocks (v7): three colour styles and a "Colours" setting

**Answers** the changes requested on v6 and the operator's addition of 2026-12-24:
- **Coffee cherry** (direction B) and **Kaffe green** (the v4 look) are back, next to **Honey latte** (default), each by day and night.
- **"Colours" setting** in the app menu, directly under "Theme".
- Logo inside the app: same bean and size, colours by style and by day or night.
- Phone app menu over the dark banner: no more pink and yellow smudges, in every style. On a phone the menu is now nearly solid.
- Long pages: the hard line comes from the full-page capture only (below).
- Also fixed, seen while checking: a box around the roast "Start" button (phone, tablet) and around the roast banner (computer).

Removed screens: brew-a, brew-b

**Start with** `design/pairs/styles-0-overview.jpg`: the three styles side by side. Then `styles-<screen>.jpg` (welcome, brew,
science, roast-plan, roast-live, roast-review, roast-library, menu, sheet): day and night, computer and phone.
**Clickable:** `design/prototype/brew.html#more`, then pick a style under "Colours"; "Theme: Dark" turns the night on.
**Before and after** (Honey latte, three devices): `design/pairs/day-*.jpg`, `night-*.jpg`. Single pictures: `design/screens/v7/`.

## The "Colours" setting
| | |
|---|---|
| Place | app menu, directly under "Theme" (System / Light / Dark is unchanged and works with every style) |
| Names | Colours / Colores: Honey latte / Latte con miel, Coffee cherry / Cereza de café, Kaffe green / Verde Kaffe |
| Sample | page, banner and accent colour of each style, for day or night as shown |
| Chosen | heavier frame, bold name and a tick (not colour alone); `aria-pressed` |
| Keyboard, touch | Tab to an option, Space or Enter; 2 px focus ring; targets 88 × 72 px (computer), 108 × 72 px (phone) |
| Behaviour | applies at once, kept after reload (`kaffe.colours`), default Honey latte |

**Rows pushed down** by its height: Learning mode, Show Luci, Kitchen setup (Brew only), Show welcome screen, Back up or
restore, Buy me a coffee, GitHub Sponsors, Source code, version line (and the menu scrolls a little sooner).

The row is the only new markup. It is a mock added to a copy of the build (`design/colours-row.js`), not app code.

## Screens and states
| Page | Honey latte day | Honey latte night | Cherry and green (day and night) |
|---|---|---|---|
| `welcome` | default, style, roaster, roaster-style | dark | default |
| `brew` | default, menu, more, more-es, backup, kitchen-setup, everyday, brewer, coffee, cup, kitchen, grind, timer-setup, recipes, timer, coach | dark, dark-menu, dark-more, dark-sheet, dark-timer, dark-coach | default, app menu, one sheet |
| `science` | default | dark | default |
| `roast-plan` | default, menu, more, coach, coffee, target, flavor, zones, log, result | dark, dark-menu, dark-more, dark-coach | default, app menu |
| `roast-live`, `roast-library` | default (library also filled) | dark | default |
| `roast-review` | default, loaded | dark, dark-loaded | default |

## Checks
- `factory-capture`: 276 pages, all match the running restyled app (worst 0.37 % of pixels).
- Against today's unchanged build, with the new row hidden: **0 elements moved, added, removed or reworded**, all three styles.
- **Hard line on long tablet and phone pictures:** the backdrop is fixed to the screen, and a full-page picture is taller than
  the screen. Scrolled to the bottom at real size there is no line (`pairs/backdrop-scrolled-phone.png`). Nothing to fix in the app.
  The same is true of the page strip under a dimmed sheet in the phone pictures.
- Tested in Chromium only, **not Safari or a real phone**. Phone header glass, the logo swap and the banner backdrop
  (`background-attachment: fixed`, which iOS ignores; the banner is only sticky on wide screens) need a device check.
- The no-`backdrop-filter` and more-contrast fallbacks are written but not tested.
- `factory-tells`: brew and the four roast pages: 3 tells each (Inter, pulsing dot, sparkle icons), over the budget of 2; science and
  welcome: 2. All are in today's app and a restyle keeps them.

## App icon: three options (unchanged; option 3 in use until the operator picks)
`design/pairs/icon-options.png`, `icon-tab-share.png`. One fixed icon for every style.

| | Colours | On light and dark home screens |
|---|---|---|
| 1 Cream on espresso | `#f3e2c8` on `#2b1a10` | strong on light; the tile's edge almost disappears on dark |
| 2 Espresso on cream | `#3a2013` on `#f1e4d0` | strong on dark; the tile fades into a light wallpaper |
| **3 Cream on mocha (recommended)** | `#fbeedb` on `#7a5038` | the shape holds on both |

## Files the build must change
| File | Change |
|---|---|
| `src/shared/components/AppMenu.tsx` | the "Colours" row under "Theme" |
| `src/shared/lib/theme.ts`, `index.html` inline script | store `kaffe.colours`, set `data-style` on `<html>` before first paint; add it to the backup keys in `backup.ts` |
| `src/i18n/en.ts`, `es.ts` | the label and three names above |
| `src/index.css` | the six token sets of `design/restyle.css` |
| `public/icons/logo-<latte, cherry, green>-<day, night>.svg` (new) | from `design/icons/` |
| `PhoneHeader.tsx`, `AppRail.tsx`, `Welcome.tsx` (`icon.svg` images) | show the logo of the style and theme, same size |
| `public/icons/icon.svg`, `maskable.svg` | `design/icons/app-icon.svg`, `app-icon-maskable.svg` |
| `icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png` | render again from the two SVGs |
| `public/og.png` | `design/icons/og.png` |
| `index.html`, `manifest.webmanifest`, `PhoneHeader.tsx`, `AppRail.tsx`, `Welcome.tsx`, `InstallGuide.tsx` | raise the icon `?v=2` to `?v=3` |

Already installed apps may keep the old icon until the system refreshes it (on iPhone, until it is added again).

## Colours set in code (CSS cannot set them in the app; the build must, per style)
Values per style are in `tokens.md` (chart, logo, browser bar).
| File | Change |
|---|---|
| `src/shared/lib/theme.ts` `THEME_COLOR`, `index.html` `theme-color` and script | the style's `--color-ink` |
| `public/manifest.webmanifest` `background_color`, `theme_color` | `#080402` (fixed: the installed app is one for all styles) |
| `src/roast/lib/chartTheme.ts` | chart colours per style; Kaffe green keeps today's |
| `src/brew/lib/recipePages.ts` (share pages, fixed) | `#060a09` to `#080402`, `#111816` to `#24160d`, `#ecf3ef` to `#fff3e4`, `#93a49e` to `#d3b79b`, `#6fe0b8` to `#ffc16e`, `#f7a35c` to `#ff9a52`, `#2b1400` to `#2b1000` |
| `AppRail.tsx` | edge `rgb(255 255 255 / .06)` to the style's `--lg-rim`; sponsor heart to `--heart-rail` |
| `PhoneHeader.tsx` | sponsor heart to `--heart` |
| `PlanMode.tsx` warm shadow, `Welcome.tsx` sponsor underlines, `overlay.ts` `PALETTE`, `luciRig.ts` | unchanged |

The pictures show the chart colours of each style (the high-contrast ones are not pictured).

## Small gaps fixed
| Where | Before | After |
|---|---|---|
| "Clear", loaded Review, day | red text 4.37:1 | passes |
| Value fields in rows | no visible focus ring | ring inside the field |
| Keyboard focus elsewhere | browser default ring | one ring per style |
| Coach sheet, phone | 16 px corners, other sheets 24 px | 24 px |
| Menus and popovers | radius not shared | 16 px |
| Cards on Welcome and Science | flat hairline | same material as the rest |
| Pointer over cards and filled buttons | no shared hover | small shade change |
| Roast "Start" dock, sticky roast banner | a box in the page colour over the backdrop | rounded dock; banner paints the backdrop |

## Proposals not made
- **Chart track colours** (`overlay.ts`): they tell tracks apart; kept.
- **Sponsor pinks and Luci's colours:** another brand and the mascot; kept.

## Left out of the prototype
Clicking these does nothing or says "Not in this prototype": theme and language shortcuts in the rail, System; Spanish beyond
the app menu; choosing a recipe or value, New recipe, Import, Learning mode and switches (a capture runs no app logic); Ask Luci,
and the app menu from Science, Live, Review and Library; in cherry and green, states other than those in the table; Science
contents links and the Roast topic; external links; Live with a roaster or scale and the after-brew sheet (need hardware or a
finished brew).
