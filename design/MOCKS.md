# Kaffe mocks (v6): send to another device, in Back up or restore

**This is sending by hand: a website has no access to the browser's sync.** The person sends one file from one device
to the other, and Kaffe merges it there. No account, no server.

**What to look at:** `design/prototype/brew.html#backup`, then tap through it (`brew.html#more` is the menu row).
Night: `#dark-sheet`. Spanish: `#es-backup`. All pictures: `design/screens/v6/` (`brew--*backup*`, `brew--*more`).

## What changed
Only two places: the Back up or restore dialog and the line under its row in the app menu. The row keeps its name,
so the icon notes that mention “Back up or restore” stay true. The line now says “Sync by hand”.

## States (each also `dark-` and `es-`; night for the first one is `dark-sheet`)
| Hash | What it shows |
|---|---|
| `backup` | Browser that can share files: Send is the main action |
| `backup-noshare` | Browser that can't: Download takes its place |
| `backup-closed` | Share menu closed: a quiet line, not an error |
| `backup-failed` | Sending failed: what to do, with a download button |
| `backup-sent` / `backup-downloaded` | What to do on the other device |
| `backup-file` | File chosen: what is in it; Merge main, Replace apart and red |
| `backup-merged` | What was added and updated; older items kept |
| `backup-limit` | Same, when a plan passed 20 roasts |
| `backup-uptodate` | Nothing new |
| `backup-wrong` | Wrong or damaged file |
| `backup-nomemory` | Merge failed, nothing changed |

The share menu itself belongs to the phone or computer and is not drawn.

## Exact texts
| Where | English | Español |
|---|---|---|
| Menu row, name (unchanged) | Back up or restore | Respaldo y restauración |
| Menu row, line | Sync by hand: send it all to another device | Sincroniza a mano: envía todo a otro dispositivo |
| Dialog title | Back up or restore | Respaldo y restauración |
| Intro | One file with everything in Kaffe on this device. It goes only where you send it. Your AI key is never in it. | Un archivo con todo lo de Kaffe en este dispositivo. Solo va a donde tú lo envíes. Tu clave de IA nunca va en él. |
| (i) title | What is in the file | Qué hay en el archivo |
| (i) text 1 | Coffees, brew journal, taste notes, recipes, grinder settings, roast plans and roasts, green coffee, cupping notes, Luci chats and preferences. | Cafés, bitácora de preparaciones, notas de sabor, recetas, ajustes de molino, planes de tueste y tuestes, café verde, notas de cata, chats con Luci y preferencias. |
| (i) text 2 | Nothing syncs on its own. What you delete on one device is not deleted on the other. | Nada se sincroniza solo. Lo que borres en un dispositivo no se borra en el otro. |
| Main button | Send to another device | Enviar a otro dispositivo |
| Its second line | Opens this device’s share menu | Abre el menú para compartir de este dispositivo |
| Main button, no sharing | Download file to send | Descargar archivo para enviar |
| Its second line | Then move it yourself: email, cable or cloud drive | Luego pásalo tú: correo, cable o nube |
| Button | Download backup | Descargar respaldo |
| Button (where supported) | Save to a folder… | Guardar en una carpeta… |
| Button | Merge or restore a file… | Combinar o restaurar un archivo… |
| Button | Close | Cerrar |
| Share menu closed | Not sent. Nothing changed. | No se envió. No cambió nada. |
| Sending failed | Couldn’t send the file. Download it and move it yourself. | No se pudo enviar el archivo. Descárgalo y pásalo tú. |
| Its button | Download instead | Mejor descargar |
| Sent, title | File shared | Archivo compartido |
| Downloaded, title | File downloaded | Archivo descargado |
| Steps heading | On the other device | En el otro dispositivo |
| Step 1, sent | Save the file there. | Guarda allí el archivo. |
| Step 1, downloaded | Move the file there and save it. | Pasa el archivo allí y guárdalo. |
| Step 2 | Open Kaffe, then the menu, then “Back up or restore”. | Abre Kaffe, luego el menú y “Respaldo y restauración”. |
| Step 3 | Tap “Merge or restore a file…”, pick it and tap Merge. | Toca “Combinar o restaurar un archivo…”, elígelo y toca Combinar. |
| After the steps | Then send from that device back to this one, so both match. | Después envía desde ese dispositivo a este, para que queden iguales. |
| Deletions | What you delete on one device is not deleted on the other. | Lo que borres en un dispositivo no se borra en el otro. |
| File heading (date from file) | File from 27 Dec 2026 | Archivo del 27 dic 2026 |
| File, label | In this file | En este archivo |
| Main button | Merge | Combinar |
| Under Merge (followed by Deletions) | Adds what is new. If something was edited on both, the later edit wins. Your settings and colours stay. | Agrega lo nuevo. Si algo se editó en los dos, gana la edición más reciente. Tus ajustes y colores no cambian. |
| Danger button | Replace everything | Reemplazar todo |
| Under it | Removes whatever is not in the file. Can’t be undone. | Elimina lo que no esté en el archivo. No se puede deshacer. |
| Button | Choose another file | Elegir otro archivo |
| Result title | Merged | Combinado |
| Label | Added | Agregado |
| Label | Updated | Actualizado |
| Older items (number varies) | 3 older items differ and have no edit date. This device’s copy was kept. | 3 elementos antiguos son distintos y no tienen fecha de edición. Se dejó la copia de este dispositivo. |
| Over 20 roasts (name varies) | “Huila washed” had more than 20 roasts together. The newest 20 were kept. | “Huila washed” sumaba más de 20 tuestes. Quedaron los 20 más recientes. |
| Main button | Reload to see it | Recargar para verlo |
| Under Reload | To bring the other device up to date, send from this one after reloading. | Para actualizar el otro dispositivo, envía desde este después de recargar. |
| Nothing new, title | Already up to date | Ya está al día |
| Nothing new, text | This file has nothing new. Nothing changed. | Este archivo no trae nada nuevo. No cambió nada. |
| Wrong or damaged file | This file is damaged or is not from Kaffe. Nothing changed. | Este archivo está dañado o no es de Kaffe. No cambió nada. |
| Merge failed | Couldn’t merge: no room left on this device, or storage is blocked. Nothing changed. | No se pudo combinar: no hay espacio en este dispositivo o el almacenamiento está bloqueado. No cambió nada. |
| Counts in the file | coffees, journal entries, recipes, taste notes, roast plans, roasts, green lots, cupping notes, Luci chats | cafés, entradas de bitácora, recetas, notas de sabor, planes de tueste, tuestes, lotes de verde, notas de cata, chats con Luci |
| Added, example rows | coffees, journal entries, roasts, cupping note, Luci chat | cafés, entradas de bitácora, tuestes, nota de cata, chat con Luci |
| Updated, example rows | roast plans, recipe | planes de tueste, receta |

Kept from today, not drawn: the Replace confirmation box, “Saved {name}.”, “Could not save the file.”, the
skipped-entries line, the skipped-chats line, and the errors for a file that is too big, from a newer version, or
with no data. “Not valid JSON” and “not a backup” both become the wrong-or-damaged line. Counts of zero are not
listed, and counts of one use the singular.

## For the build and planning
- **File name:** the shared file is `kaffe-backup-YYYY-MM-DD.txt` (`text/plain`); download stays `.json`. The file
  picker accepts both. Sharing a `.txt` has not been tried on a real phone.
- **Which main button:** Send only when `navigator.canShare` accepts the file; else Download.
- **A share that resolves** means the file was handed over, not received: the text says “File shared”.
- **Settings:** today's Merge fills in settings that are missing. S6 says a merge never changes settings, so it
  should skip them. Replace keeps restoring them.
- **S4 and S6 meet:** keeping the newest 20 roasts can drop older ones from this device. I drew a line that says so
  (`backup-limit`). It is the only case where a merge removes anything.
- **Older items (S5):** the line “older items differ” appears only when there are some.
- **Counts:** “roast plans” are Library entries, “roasts” the records inside them.
- **Save to a folder** shows only where the browser has it (mostly computers); the test browser shows it on every size.

## Direction chosen
Considered on paper: (a) one list with Send first; (b) two labelled groups, “Send” and “Receive”; (c) a stepper.
Chosen (a): one accent button, the same shape as today's dialog, and one view per step instead of tabs.

## How these were made
`factory-capture` on a scratch copy of 1.8.0 (`scratch/t_efe9eb10/`) with a mock dialog. No app code changed. The
mock shares and merges nothing; counts, dates and names are sample values. Every screen was captured again, so the
prototype is complete. The menu row also changes in `menu-*` and `roast-plan` menus. All pages match the mock app
(worst 0.33 % of pixels).

## Checks
- Contrast, measured on the rendered dialog in all three colour styles, day and night, phone width: all text 4.5:1
  or more (lowest 4.62:1, Kaffe green by day; result titles are normal text with a green tick, which needs 3:1 and has 4.41 or more).
- Tapped through in Chromium: send, download, open a file, merge, close, night and Spanish.
- Not tested: Safari, a real phone, a screen reader.
- `factory-tells`: over budget on every page from the shipped app (Inter, gradient text, pulsing dot, sparkle
  icons). This card adds none.

---

## Earlier: v5 (app icon per colour style)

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
