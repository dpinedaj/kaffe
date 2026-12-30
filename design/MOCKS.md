# Kaffe mocks (v7): set your grinder's real number

## Note under Colours (only when installed)
| State | English | Español |
|---|---|---|
| Not installed | no note | sin nota |
| Installed, Android | The app icon can take a day or more to match: close and reopen Kaffe. An old icon never changes? Back up first (“Back up or restore”), remove Kaffe, then install it again. | El ícono de la app puede tardar un día o más en cambiar: cierra y vuelve a abrir Kaffe. ¿Sigue un ícono viejo? Primero haz una copia (“Respaldo y restauración”), quita Kaffe e instálala de nuevo. |
| Installed, iPhone or iPad | The Home Screen icon may stay as it was when you added Kaffe. To match these colours, back up first (“Back up or restore”), remove Kaffe, then add it again. | El ícono en la pantalla de inicio puede quedarse como estaba cuando agregaste Kaffe. Para que use estos colores, primero haz una copia (“Respaldo y restauración”), quita Kaffe y agrégala de nuevo. |
| Installed, computer | In Chrome, the app icon can take a day or more to match; check the app’s menu for “Review app update”. Still the old icon? Back up first (“Back up or restore”), remove Kaffe, then install it again. | En Chrome, el ícono de la app puede tardar un día o más en cambiar; busca en el menú de la app la opción para revisar la actualización. ¿Sigue el ícono viejo? Primero haz una copia (“Respaldo y restauración”), quita Kaffe e instálala de nuevo. |

**This is sending by hand: a website has no access to the browser's sync.** The person sends one file from one device to the other, and Kaffe merges it there. No account, no server.

**What to look at:** `design/prototype/grind.html#default`, then tap through it (`grind.html#no-grinder` is the next state). All pictures: `design/screens/v7/` (`grind--*default*`, `grind--*no-grinder*`, `grind--*no-correction*`, `grind--*corrected*`, `grind--*past-range*`, `grind--*burr-safe*`, `grind--*correction-learned*`, `grind--*undo*`).

## What changed
Only the grinder control was added. The rest of the app (brew, roast, science, etc.) remains unchanged from v6. The new control shows how a person tells Kaffe the setting that really works on their grinder.

## States (each also `dark-` and `es-`; night for the first one is `dark-sheet`)

|| Hash | What it shows |
|---|---|
| `default` | No grinder chosen yet. Shows a "No grinder chosen yet" message with an "Add grinder" button. |
| `no-grinder` | Grinder chosen but no correction applied. Shows the grinder's default number (e.g., "24 clicks") with a note "Matches Kaffe’s suggestion". |
| `no-correction` | Same as "no-grinder" but with a note that the setting is correct. |
| `corrected` | Shows both the suggested number ("24 clicks") and the person's own number ("21 clicks"). |
| `past-range` | Shows a setting beyond the chart's range (e.g., "26 clicks"). The number shown is an estimate. |
| `burr-safe` | Shows the burr-safe minimum reached (e.g., "12 clicks"). A warning that finer settings risk burr contact. |
| `correction-learned` | Shows the corrected number with a note that it was learned from tasted cups. |
| `undo` | Back to Kaffe's number (e.g., "24 clicks"). |

## Exact texts

|| Where | English | Español |
|---|---|---|---|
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
| Merge failed | Couldn’t merge: no room left on this device or the storage is blocked. Nothing changed. | No se pudo combinar: no hay espacio en este dispositivo o el almacenamiento está bloqueado. No cambió nada. |
| Counts in the file | coffees, journal entries, recipes, taste notes, roast plans, roasts, green lots, cupping notes, Luci chats | cafés, entradas de bitácora, recetas, notas de sabor, planes de tueste, tuestes, lotes de verde, notas de cata, chats con Luci |
| Added, example rows | coffees, journal entries, roasts, cupping note, Luci chat | cafés, entradas de bitácora, tuestes, nota de cata, chat con Luci |
| Updated, example rows | roast plans, recipe | planes de tueste, receta |
| Kept from today, not drawn: the Replace confirmation box, “Saved {name}.”, “Could not save the file.”, the skipped-entries line, the skipped-chats line, and the errors for a file that is too big, from a newer version, or with no data. “Not valid JSON” and “not a backup” both become the wrong-or-damaged line. Counts of zero are not listed, and counts of one use the singular. | | |
| Added, example rows | coffees, journal entries, roasts, cupping note, Luci chat | cafés, entradas de bitácora, tuestes, nota de cata, chat con Luci |
| Updated, example rows | roast plans, recipe | planes de tueste, receta |
| Kept from today, not drawn: the Replace confirmation box, “Saved {name}.”, “Could not save the file.”, the skipped-entries line, the skipped-chats line, and the errors for a file that is too big, from a newer version, or with no data. “Not valid JSON” and “not a backup” both become the wrong-or-damaged line. Counts of zero are not listed, and counts of one use the singular. | | |

## For the build and planning
- **File name:** the shared file is `kaffe-backup-YYYY-MM-DD.txt` (`text/plain`); download stays `.json`. The file picker accepts both. Sharing a `.txt` has not been tried on a real phone.
- **Which main button:** Send only when `navigator.canShare` accepts the file; else Download.
- **A share that resolves** means the file was handed over, not received: the text says “File shared”.
- **Settings:** today's Merge fills in settings that are missing. S6 says a merge never changes settings, so it should skip them. Replace keeps restoring them.
- **S4 and S6 meet:** keeping the newest 20 roasts can drop older ones from this device. I drew a line that says so (`backup-limit`). It is the only case where a merge removes anything.
- **Older items (S5):** the line “older items differ” appears only when there are some.
- **Counts:** “roast plans” are Library entries, “roasts” the records inside them.
- **Save to a folder** shows only where the browser has it (mostly computers); the test browser shows it on every size.

## How these were made
`factory-capture` on a copy of today's app with the note and the icon picture added (`scratch/t_0c678549/`). The platform is faked in that copy only. No app code changed in the repository. 189 pages match the copy (worst 0.33 % of pixels). Spanish was checked in one phone render (computer text), not in the prototype.


## Tells
`factory-tells`: every page is over the budget of 2, with gradient text, Inter, a pulsing dot and, on some pages, sparkle icons. All come from the shipped app; this card adds none and changes none.

## Seen, not changed
On the phone, the floating Luci sits over the open menu's lower right corner (today's app does the same).