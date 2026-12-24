# Kaffe mocks (v5): two colour directions on Brew, pick one

**Answers** the changes requested on v4: the new style must show at first glance; tinted glass day cards over a visible
backdrop; an obvious obsidian night; glass that shows the blurred page; coffee tones with green only as a small accent;
two directions on Brew (day and night, computer and phone) before the other screens.

**Look at** (`design/pairs/`, each shows A, B and v4):
- `directions-day-computer.jpg`, `directions-day-phone.jpg`
- `directions-night-computer.jpg`, `directions-night-phone.jpg`
- Glass over content (scrolled, menu, sheet): `glass-{day,night}-{computer,phone}.jpg`

Clickable: `design/prototype/brew-a.html` and `brew-b.html`. States: `#scrolled`, `#more`, `#sheet`, `#dark`,
`#dark-scrolled`, `#dark-more`, `#dark-sheet`. All single pictures, with tablet: `design/screens/v5/`.

| | A, "Honey latte" (recommended) | B, "Coffee cherry" |
|---|---|---|
| Idea | caramel, honey, espresso | the ripe coffee fruit: cherry red and plum over cacao |
| Day | tinted cream glass over caramel and amber light | tinted blush glass over cherry and plum light |
| Night | near-black brown, amber light, gold top edges | near-black plum, cherry light, pink top edges |

**Recommendation: A.** It reads as coffee at once, which is what you asked for. B is bolder and very different, but it
reads closer to berry or wine than to coffee.

- Layout, words, numbers and icons are unchanged: 48 Brew pictures, **0 elements moved** against the unchanged build.
- Green stays only on the logo. The Luci pet and the sponsor pink keep their colours.
- Long text (the steps) sits on a more solid panel. Charts get the same on the other screens, after your pick.
- Lowest contrast: A text 5.21:1 by day, 4.59:1 by night; B 5.48:1 and 5.41:1. Icons at least 3.3:1.
- **Only Brew has the new directions.** The other pages still show v4, so a link from A or B to Roast looks green.
  They are redrawn in the direction you pick.
- Tested in Chromium only, not Safari or a real phone.

**Proposal to confirm: the phone header.** v4 left it opaque. In v5 it is glass, with the strip under the status bar kept
opaque, which is meant to keep the Safari 26 top-edge blur (commit d3eeaba) solved. That needs a real iPhone to prove.

---

# Previous round (v4): kept for the record


**What to look at:** `design/pairs/` has before and after side by side, computer, tablet and phone:
`day-*.jpg` and `night-*.jpg`. Clickable: `design/prototype/welcome.html` (in the menu, "Dark" turns the night on).
All single pictures: `design/screens/v4/`.

The pages are **captures of the real app** with `design/restyle.css` added to a copy of the build. No app code changed.
`factory-capture` (plan: `design/capture-restyle.json`): 153 pages, all match the restyled app (worst 0.34 % of pixels).
Against the unchanged build, element by element: **nothing moved, added, removed or reworded** (153 of 153).

## Material
- **Day:** solid porcelain cards on a sage canvas. Not tinted glass: the screens are dense and have charts.
- **Night:** your obsidian, with clearer steps between page, card and raised card, one lit top edge, a trace of green.
- **Bars, menus, sheets:** liquid glass. Sheets are almost opaque where you read. No blur on the running timer or Live.
- **Colours:** green coffee by day, dark roast by night; same mint and orange. Reasons in `design/DESIGN.md`.

## Pairs
| Screen | Day | Night |
|---|---|---|
| Welcome | `day-welcome` | `night-welcome` |
| Brew | `day-brew` | `night-brew` |
| Open menu / app menu | `day-brew-menu`, `day-brew-more` | `night-brew-menu`, `night-brew-more` |
| Sheet | `day-brew-backup` | `night-brew-backup` |
| Running timer view | `day-brew-timer` | `night-brew-timer` |
| Coach | `day-brew-coach` | `night-brew-coach` |
| Science | `day-science` | `night-science` |
| Plan, Live, Review (loaded), Library | `day-roast-*` | `night-roast-*` |
| Keyboard focus | `focus` | `focus` |

"Before" by day is the approved v3. "Before" by night is **today's unchanged build**, captured for this card (v3 had
no night). Differences that are not the restyle: the weekday in the header, "1.5.0" against "1.5.1" in the app menu
(day only), the header position in some full-page phone pictures, and a focus ring on the Review tab that the capture's
key press leaves behind.

## Screens and states (all carried forward from v3; night states are new)
| Page | What it is | Day states | Night states |
|---|---|---|---|
| `welcome` | First run | default, style, roaster, roaster-style | dark |
| `brew` | Brewing | default, menu, more, backup, kitchen-setup, everyday, brewer, coffee, cup, kitchen, grind, timer-setup, recipes, timer, coach | dark, dark-menu, dark-more, dark-sheet, dark-timer, dark-coach |
| `science` | How Kaffe works | default | dark |
| `roast-plan` | Plan a roast | default, menu, more, coach, coffee, target, flavor, zones, log, result | dark, dark-menu, dark-more, dark-coach |
| `roast-live` | Live, no roaster | default | dark |
| `roast-review` | Review | default, loaded | dark, dark-loaded |
| `roast-library` | Saved roasts | default, filled | dark |

## Small gaps fixed
| Where | Before | After |
|---|---|---|
| "Clear" button, loaded Review, day | red text 4.37:1 | darker red `#b32d23`, passes |
| Value fields in rows (dose, altitude…) | no visible focus ring | ring inside the field |
| Keyboard focus elsewhere | the browser's default ring | one ring in Kaffe's green |
| Coach sheet, phone | 16 px corners, other sheets 24 px | 24 px |
| Menus and popovers | radius not shared | 16 px |
| Cards on Welcome and Science | flat hairline, unlike other cards | same material as the rest |
| Pointer over card and filled buttons | no shared hover | small shade change |
| Day canvas | glow switched off | the same still scene as night, lighter |

## Proposals not made
- **Glass on the phone header:** left opaque. Safari 26 blurs the top edge itself (commit d3eeaba) and glass brings it back.
- **Chart series colours** (`overlay.ts`): they carry meaning; kept.
- **Sponsor pinks and the Luci pet colours:** other brands and the mascot; kept.

## Colours set in code (CSS cannot change them; the build must)
| File | New value |
|---|---|
| `src/shared/lib/theme.ts` `THEME_COLOR` | light `#e4ebe1`, dark `#060a08` |
| `index.html` meta `theme-color` and inline script | dark `#060a08`, light `#e4ebe1` |
| `public/manifest.webmanifest` | `background_color`, `theme_color`: `#060a08` |
| `src/roast/lib/chartTheme.ts` dark | surface `#131b17`, grid `#2e3c35`, label `#bfcec5`, muted `#9fb1a7`, event `#5f746a`, band `rgba(238,245,240,0.05)` |
| `chartTheme.ts` light | surface `#fdfefb`, grid `#d4dfd0`, label `#394a40`, muted `#506157`, bean `#0f6c4b`, event `#8b9a8c`, band `rgba(20,36,28,0.05)`, zones `rgba(15,108,75,…)` at the same alphas |
| `chartTheme.ts` high contrast | light label `#14241c`; others unchanged |
| `src/roast/lib/overlay.ts` `PALETTE` | unchanged |
| `src/brew/lib/recipePages.ts` (share pages and pictures) | `#060a09` to `#060a08`, `#111816` to `#131b17`, `#ecf3ef` to `#eef5f0`, `#93a49e` to `#9fb1a7` |
| `src/shared/components/AppRail.tsx` | `rgb(255 255 255 / 0.06)` to `rgb(214 255 236 / 0.07)` |
| `public/icons/icon.svg`, `maskable.svg` (then the PNG icons) | `#0f3b31` to `#11392c`; mint unchanged |
| `PhoneHeader.tsx`, `AppRail.tsx`, `Welcome.tsx` sponsor pinks; `PlanMode.tsx` warm shadow; `luciRig.ts` | unchanged |

The pictures therefore still show today's chart grid and label colours.

## Left out of the prototype
Clicking these shows "Not in this prototype" or does nothing:
- **Theme and language shortcuts in the rail, Spanish, System/Light:** night is reached through "Dark" in the menu.
- **Ask Luci and the app menu** from some pages: captured on Brew and Plan only.
- **Choosing a recipe or value, New recipe, Import, Learning mode, switches:** a capture runs no app logic.
- **Science contents links and the Roast topic**, sponsor and source links.
- **Library from some night states, backup from Plan:** reach them from the day pages or from Brew.
- **Live with a roaster, a scale, the after-brew sheet:** need hardware or a finished brew.

## Checks
- Solid surfaces confirmed for reduced transparency and more contrast. The no-`backdrop-filter` fallback is written but
  not tested (every test browser supports it).
- Tested in Chromium only; **not on Safari or a real phone**.
- `factory-tells`: Inter, sparkle icons, pulsing dot. All are in today's app; a restyle may not change them.
