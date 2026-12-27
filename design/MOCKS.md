# Kaffe mocks (v5): app icon per colour style

**What to look at:** `design/icons/contact-sheet.png`, then the clickable pages `design/prototype/menu-android.html`,
`menu-iphone.html`, `menu-computer.html` and `install-guide.html` (add `#cherry`, `#green`, `#dark`, `#dark-cherry`,
`#dark-green` to the last one). All pictures: `design/screens/v5/`.

## Icons
Same bean and geometry as the approved honey latte icon; only the tile changes. Sources: `design/icons/`
(`icon-cherry.svg`, `icon-green.svg`, `maskable-cherry.svg`, `maskable-green.svg`). Nothing added to `public/`.

| Tile | Colour |
|---|---|
| Honey latte (unchanged) | `#7a5038` |
| Coffee cherry | `#702d3c` |
| Kaffe green | `#3a5840` |

Measured on the delivered files with Chrome's formula (mean difference, RGBA, 192 px). Limit: 9.0 %.

| Pair | Maskable (full square) | Rounded `icon` |
|---|---|---|
| Latte and cherry | 4.20 % | 3.62 % |
| Latte and green | 6.86 % | 5.92 % |
| Cherry and green | 8.66 % | 7.48 % |

**Why dark tiles and not the bright logo colours:** Chrome silently refuses bigger icon changes.
The old mint icon is about 33 % away from today's (rounded icon), so a phone that still has it needs one reinstall.

## Note under Colours (only when installed)
| State | English | Español |
|---|---|---|
| Not installed | no note | sin nota |
| Installed, Android | The app icon can take a day or more to match: close and reopen Kaffe. An old icon never changes? Back up first (“Back up or restore”), remove Kaffe, then install it again. | El ícono de la app puede tardar un día o más en cambiar: cierra y vuelve a abrir Kaffe. ¿Sigue un ícono viejo? Primero haz una copia (“Respaldo y restauración”), quita Kaffe e instálala de nuevo. |
| Installed, iPhone or iPad | The Home Screen icon may stay as it was when you added Kaffe. To match these colours, back up first (“Back up or restore”), remove Kaffe, then add it again. | El ícono en la pantalla de inicio puede quedarse como estaba cuando agregaste Kaffe. Para que use estos colores, primero haz una copia (“Respaldo y restauración”), quita Kaffe y agrégala de nuevo. |
| Installed, computer | In Chrome, the app icon can take a day or more to match; check the app’s menu for “Review app update”. Still the old icon? Back up first (“Back up or restore”), remove Kaffe, then install it again. | En Chrome, el ícono de la app puede tardar un día o más en cambiar; busca en el menú de la app la opción para revisar la actualización. ¿Sigue el ícono viejo? Primero haz una copia (“Respaldo y restauración”), quita Kaffe e instálala de nuevo. |

The app cannot see which icon is on the device, so no text claims to.

**iPhone and iPad:** I read Apple's "Configuring Web Applications" and WebKit's posts on web push, storage policy,
Safari 17.0 and Safari 26.0. None says whether a Home Screen icon updates after it was added. So the text says
"may stay", not "never changes". Not tested on a device.

**Mac Safari** web apps would get the computer text; its first sentence speaks only of Chrome. Safari's behaviour
there was not checked.

## Install guide
The icon at the top is the style's icon. Six states: three styles, day and night.

## Screens
| Page | What it is | States | In v5 |
|---|---|---|---|
| `menu-android`, `menu-iphone`, `menu-computer` | App menu when installed | default, dark | new |
| `install-guide` | Add to Home Screen steps (iPhone) | default, cherry, green, dark, dark-cherry, dark-green | new |
| `welcome`, `brew`, `science`, `roast-plan`, `roast-live`, `roast-review`, `roast-library` | Unchanged screens; `brew` menu shows the not-installed state | as before | captured again from today's app (1.7.0) |

## How these were made
`factory-capture` on a copy of today's app with the note and the icon picture added
(`scratch/t_d4849d6d/`). The platform is faked in that copy only. No app code changed in the repository.
189 pages match the copy (worst 0.33 % of pixels). Spanish was checked in one phone render (computer text), not in
the prototype.

## Tells
`factory-tells`: every page is over the budget of 2, with gradient text, Inter, a pulsing dot and, on some pages,
sparkle icons. All come from the shipped app; this card adds none and changes none.

## Seen, not changed
On the phone, the floating Luci sits over the open menu's lower right corner (today's app does the same).

---

## Earlier: v4 (restyle)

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
