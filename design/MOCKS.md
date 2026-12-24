# Kaffe mocks (v6): "Honey latte" on every screen

**Answers** the changes requested on v5 (operator picked A):
- A is applied to every screen and state, day and night, computer, tablet and phone. `brew-a` and `brew-b` are removed.
- The day backdrop is softer and less orange.
- Menus and sheet headers over the dark banner are clean by day (the blur behind them is brightened).
- The logo in the app follows the theme (day and night versions), same bean and size, no green.
- A separate fixed app icon, with three options. It is also used for the browser tab and share picture.

Removed screens: brew-a, brew-b

**Look at** `design/pairs/`: `day-*.jpg`, `night-*.jpg` (before and after, three devices), `icon-options.png`,
`icon-tab-share.png`. Clickable: `design/prototype/welcome.html` (in the menu, "Dark" turns the night on).
Single pictures: `design/screens/v6/`.

The pages are captures of the real app with `design/restyle.css` added to a copy of the build. No app code changed.
`factory-capture`: 153 pages, all match (worst 0.48 % of pixels). Against the unchanged build: **0 elements moved,
added, removed or reworded**.

## App icon: three options
| | Colours | On light and dark home screens |
|---|---|---|
| 1 Cream on espresso | `#f3e2c8` on `#2b1a10` | strong on light; the tile's edge almost disappears on dark |
| 2 Espresso on cream | `#3a2013` on `#f1e4d0` | strong on dark; the tile fades into a light wallpaper |
| **3 Cream on mocha (recommended)** | `#fbeedb` on `#7a5038` | the shape holds on both |

The tab, share picture and in-copy icons here use option 3. If you pick another, only the icon files change.

## Pairs
| Screen | Day | Night |
|---|---|---|
| Welcome, Brew, Science | `day-welcome`, `day-brew`, `day-science` | `night-*` |
| Open menu, app menu, sheet | `day-brew-menu`, `day-brew-more`, `day-brew-backup` | `night-*` |
| Running timer, coach | `day-brew-timer`, `day-brew-coach` | `night-*` |
| Plan, Live, Review (loaded), Library | `day-roast-*` | `night-roast-*` |

"Before" by day is the approved v3; by night, today's unchanged build. Not restyle differences: the weekday in the
header and "1.5.0" against "1.5.1" in the app menu.

## Screens and states (all redrawn in v6)
| Page | What it is | Day states | Night states |
|---|---|---|---|
| `welcome` | First run | default, style, roaster, roaster-style | dark |
| `brew` | Brewing | default, menu, more, backup, kitchen-setup, everyday, brewer, coffee, cup, kitchen, grind, timer-setup, recipes, timer, coach | dark, dark-menu, dark-more, dark-sheet, dark-timer, dark-coach |
| `science` | How Kaffe works | default | dark |
| `roast-plan` | Plan a roast | default, menu, more, coach, coffee, target, flavor, zones, log, result | dark, dark-menu, dark-more, dark-coach |
| `roast-live` | Live, no roaster | default | dark |
| `roast-review` | Review | default, loaded | dark, dark-loaded |
| `roast-library` | Saved roasts | default, filled | dark |

## Files the build must change for the logo and icon
| File | Change |
|---|---|
| `public/icons/logo-day.svg`, `logo-night.svg` (new) | from `design/icons/` |
| `PhoneHeader.tsx`, `AppRail.tsx`, `Welcome.tsx` (`icon.svg` images) | show `logo-day` or `logo-night` by theme, same size |
| `public/icons/icon.svg` | `design/icons/app-icon.svg`: `#6fe0b8` to `#7a5038`, `#0f3b31` to `#fbeedb` |
| `public/icons/maskable.svg` | `design/icons/app-icon-maskable.svg`, same colours |
| `icon-192.png`, `icon-512.png`, `maskable-512.png`, `apple-touch-icon.png` | render again from the two SVGs |
| `public/og.png` | `design/icons/og.png` |
| `index.html`, `manifest.webmanifest`, `PhoneHeader.tsx`, `AppRail.tsx`, `Welcome.tsx`, `InstallGuide.tsx` | raise the icon `?v=2` to `?v=3` |

Already installed apps may keep the old icon until the system refreshes it (on iPhone, until it is added again).

## Other colours set in code (CSS cannot set them in the app; the build must)
| File | New value |
|---|---|
| `src/shared/lib/theme.ts` `THEME_COLOR` | light `#ebdfce`, dark `#080402` |
| `index.html` meta `theme-color` and inline script | dark `#080402`, light `#ebdfce` |
| `public/manifest.webmanifest` | `background_color`, `theme_color`: `#080402` |
| `chartTheme.ts` dark | bean `#ffe3bd`, surface `#24160d`, grid `#533823`, label `#e8d2ba`, muted `#d3b79b`, event `#8a6a52`, band `rgba(255,243,228,0.05)`, zones `rgba(240,174,85,…)` .14 / .35 / .5 |
| `chartTheme.ts` light | bean `#5e2a08`, surface `#fff8ee`, grid `#e4d3bf`, label `#442d1b`, muted `#4b3321`, event `#a48a72`, band `rgba(41,24,12,0.05)`, zones `rgba(138,74,24,…)` .14 / .35 / .5 |
| `chartTheme.ts` high contrast | dark bean `#fff0d8`, grid `#7a5638`, muted `#f3e2c8`, event `#e8d2ba`; light bean `#3f1c05`, label `#29180c`, event `#442d1b` |
| `src/brew/lib/recipePages.ts` | `#060a09` to `#080402`, `#111816` to `#24160d`, `#ecf3ef` to `#fff3e4`, `#93a49e` to `#d3b79b`, `#6fe0b8` to `#ffc16e`, `#f7a35c` to `#ff9a52`, `#2b1400` to `#2b1000` |
| `AppRail.tsx` | edge `rgb(255 255 255 / .06)` to `rgb(255 200 140 / .16)`; sponsor heart `#ea4aaa` to `#ff84ca` |
| `PhoneHeader.tsx` | sponsor heart by day `#b0156a` |
| `PlanMode.tsx` warm shadow, `Welcome.tsx` sponsor underlines, `overlay.ts` `PALETTE`, `luciRig.ts` | unchanged |

The pictures already show the chart colours (the high-contrast ones are not pictured).

## Small gaps fixed
| Where | Before | After |
|---|---|---|
| "Clear", loaded Review, day | red text 4.37:1 | `#9a231a`, passes |
| Value fields in rows | no visible focus ring | ring inside the field |
| Keyboard focus elsewhere | browser default ring | one Kaffe ring |
| Coach sheet, phone | 16 px corners, other sheets 24 px | 24 px |
| Menus and popovers | radius not shared | 16 px |
| Cards on Welcome and Science | flat hairline | same material as the rest |
| Pointer over cards and filled buttons | no shared hover | small shade change |

## Proposals not made
- **Chart track colours** (`overlay.ts`, blue first, one green): they tell tracks apart; kept.
- **Sponsor pinks and Luci's colours:** another brand and the mascot; kept.

## Left out of the prototype
Clicking these does nothing or says "Not in this prototype": theme and language shortcuts in the rail, Spanish,
System/Light; choosing a recipe or value, New recipe, Import, Learning mode and switches (a capture runs no app logic);
Ask Luci and the app menu from some pages (captured on Brew and Plan); Science contents links and the Roast topic;
external links; Live with a roaster or scale and the after-brew sheet (need hardware or a finished brew).

## Checks
- Tested in Chromium only, **not Safari or a real phone**. The phone header glass and the logo swap need an iPhone check.
- The no-`backdrop-filter` fallback is written but not tested.
- `factory-tells`: Inter, pulsing dot, sparkle icons (Plan and Review have all three); all in today's app.
