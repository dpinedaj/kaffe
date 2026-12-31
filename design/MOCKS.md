1|# Kaffe mocks (v7): set your grinder's real number
2|
3|## Note under Colours (only when installed)
4|| State | English | Español |
5||---|---|---|
6|| Not installed | no note | sin nota |
7|| Installed, Android | The app icon can take a day or more to match: close and reopen Kaffe. An old icon never changes? Back up first ("Back up or restore"), remove Kaffe, then install it again. | El ícono de la app puede tardar un día o más en cambiar: cierra y vuelve a abrir Kaffe. ¿Sigue un ícono viejo? Primero haz una copia ("Respaldo y restauración"), quita Kaffe e instálala de nuevo. |
8|| Installed, iPhone or iPad | The Home Screen icon may stay as it was when you added Kaffe. To match these colours, back up first ("Back up or restore"), remove Kaffe, then add it again. | El ícono en la pantalla de inicio puede quedarse como estaba cuando agregaste Kaffe. Para que use estos colores, primero haz una copia ("Respaldo y restauración"), quita Kaffe e instálala de nuevo. |
9|| Installed, computer | In Chrome, the app icon can take a day or more to match; check the app's menu for "Review app update". Still the old icon? Back up first ("Back up or restore"), remove Kaffe, then install it again. | En Chrome, el ícono de la app puede tardar un día o más en cambiar; busca en el menú de la app la opción para revisar la actualización. ¿Sigue el ícono viejo? Primero haz una copia ("Respaldo y restauración"), quita Kaffe e instálala de nuevo. |
10|
11|**This is sending by hand: a website has no access to the browser's sync.** The person sends one file from one device to the other, and Kaffe merges it there. No account, no server.
12|
13|**What to look at:** `design/prototype/grind.html#default`, then tap through it (`grind.html#no-grinder` is the next state). All pictures: `design/screens/v7/` (`grind--*default*`, `grind--*no-grinder*`, `grind--*no-correction*`, `grind--*corrected*`, `grind--*past-range*`, `grind--*burr-safe*`, `grind--*correction-learned*`, `grind--*undo*`).
14|
15|## What changed
16|Only the grinder control was added. The rest of the app (brew, roast, science, etc.) remains unchanged from v6. The new control shows how a person tells Kaffe the setting that really works on their grinder.
17|
18|## States (each also `dark-` and `es-`; night for the first one is `dark-sheet`)
19|
20||| Hash | What it shows |
21||---|---|
22|| `default` | No grinder chosen yet. Shows a "No grinder chosen yet" message with an "Add grinder" button. |
23|| `no-grinder` | Grinder chosen but no correction applied. Shows the grinder's default number (e.g., "24 clicks") with a note "Matches Kaffe's suggestion". |
24|| `no-correction` | Same as "no-grinder" but with a note that the setting is correct. |
25|| `corrected` | Shows both the suggested number ("24 clicks") and the person's own number ("21 clicks"). |
26|| `past-range` | Shows a setting beyond the chart's range (e.g., "26 clicks"). The number shown is an estimate. |
27|| `burr-safe` | Shows the burr-safe minimum reached (e.g., "12 clicks"). A warning that finer settings risk burr contact. |
28|| `correction-learned` | Shows the corrected number with a note that it was learned from tasted cups. |
29|| `undo` | Back to Kaffe's number (e.g., "24 clicks"). |
30|
31|## Exact texts
32|
33||| Where | English | Español |
34||---|---|---|---|
35|| Menu row, name (unchanged) | Back up or restore | Respaldo y restauración |
36|| Menu row, line | Sync by hand: send it all to another device | Sincroniza a mano: envía todo a otro dispositivo |
37|| Dialog title | Back up or restore | Respaldo y restauración |
38|| Intro | One file with everything in Kaffe on this device. It goes only where you send it. Your AI key is never in it. | Un archivo con todo lo de Kaffe en este dispositivo. Solo va a donde tú lo envíes. Tu clave de IA nunca va en él. |
39|| (i) title | What is in the file | Qué hay en el archivo |
40|| (i) text 1 | Coffees, brew journal, taste notes, recipes, grinder settings, roast plans and roasts, green coffee, cupping notes, Luci chats and preferences. | Cafés, bitácora de preparaciones, notas de sabor, recetas, ajustes de molino, planes de tueste y tuestes, café verde, notas de cata, chats con Luci y preferencias. |
41|| (i) text 2 | Nothing syncs on its own. What you delete on one device is not deleted on the other. | Nada se sincroniza solo. Lo que borres en un dispositivo no se borra en el otro. |
42|| Main button | Send to another device | Enviar a otro dispositivo |
43|| Its second line | Opens this device's share menu | Abre el menú para compartir de este dispositivo |
44|| Main button, no sharing | Download file to send | Descargar archivo para enviar |
45|| Button | Download backup | Descargar respaldo |
46|| Button (where supported) | Save to a folder… | Guardar en una carpeta… |
47|| Button | Merge or restore a file… | Combinar o restaurar un archivo… |
48|| Button | Close | Cerrar |
49|| Share menu closed | Not sent. Nothing changed. | No se envió. No cambió nada. |
50|| Sending failed | Couldn't send the file. Download it and move it yourself. | No se pudo enviar el archivo. Descárgalo y pásalo tú. |
51|| Its button | Download instead | Mejor descargar |
52|| Sent, title | File shared | Archivo compartido |
53|| Downloaded, title | File downloaded | Archivo descargado |
54|| Steps heading | On the other device | En el otro dispositivo |
55|| Step 1, sent | Save the file there. | Guarda allí el archivo. |
56|| Step 1, downloaded | Move the file there and save it. | Pasa el archivo allí y guárdalo. |
57|| Step 2 | Open Kaffe, then the menu, then "Back up or restore". | Abre Kaffe, luego el menú y "Respaldo y restauración". |
58|| Step 3 | Tap "Merge or restore a file…", pick it and tap Merge. | Toca "Combinar o restaurar un archivo…", elígelo y toca Combinar. |
59|| After the steps | Then send from that device back to this one, so both match. | Después envía desde ese dispositivo a este, para que queden iguales. |
60|| Deletions | What you delete on one device is not deleted on the other. | Lo que borres en un dispositivo no se borra en el otro. |
61|| File heading (date from file) | File from 27 Dec 2026 | Archivo del 27 dic 2026 |
62|| File, label | In this file | En este archivo |
63|| Main button | Merge | Combinar |
64|| Under Merge (followed by Deletions) | Adds what is new. If something was edited on both, the later edit wins. Your settings and colours stay. | Agrega lo nuevo. Si algo se editó en los dos, gana la edición más reciente. Tus ajustes y colores no cambian. |
65|| Danger button | Replace everything | Reemplazar todo |
66|| Under it | Removes whatever is not in the file. Can't be undone. | Elimina lo que no esté en el archivo. No se puede deshacer. |
67|| Button | Choose another file | Elegir otro archivo |
68|| Result title | Merged | Combinado |
69|| Label | Added | Agregado |
70|| Label | Updated | Actualizado |
71|| Older items (number varies) | 3 older items differ and have no edit date. This device's copy was kept. | 3 elementos antiguos son distintos y no tienen fecha de edición. Se dejó la copia de este dispositivo. |
72|| Over 20 roasts (name varies) | "Huila washed" had more than 20 roasts together. The newest 20 were kept. | "Huila washed" sumaba más de 20 tuestes. Quedaron los 20 más recientes. |
73|| Main button | Reload to see it | Recargar para verlo |
74|| Under Reload | To bring the other device up to date, send from this one after reloading. | Para actualizar el otro dispositivo, envía desde este después de recargar. |
75|| Nothing new, title | Already up to date | Ya está al día |
76|| Nothing new, text | This file has nothing new. Nothing changed. | Este archivo no trae nada nuevo. No cambió nada. |
77|| Wrong or damaged file | This file is damaged or is not from Kaffe. Nothing changed. | Este archivo está dañado o no es de Kaffe. No cambió nada. |
78|| Merge failed | Couldn't merge: no room left on this device or the storage is blocked. Nothing changed. | No se pudo combinar: no hay espacio en este dispositivo o el almacenamiento está bloqueado. No cambió nada. |
79|| Counts in the file | coffees, journal entries, recipes, taste notes, roast plans, roasts, green lots, cupping notes, Luci chats | cafés, entradas de bitácora, recetas, notas de sabor, planes de tueste, tuestes, lotes de verde, notas de cata, chats con Luci |
80|| Added, example rows | coffees, journal entries, roasts, cupping note, Luci chat | cafés, entradas de bitácora, tuestes, nota de cata, chat con Luci |
81|| Updated, example rows | roast plans, recipe | planes de tueste, receta |
82|| Kept from today, not drawn: the Replace confirmation box, "Saved {name}.", "Could not save the file.", the skipped-entries line, the skipped-chats line, and the errors for a file that is too big, from a newer version, or with no data. "Not valid JSON" and "not a backup" both become the wrong-or-damaged line. Counts of zero are not listed, and counts of one use the singular. |
83|| Added, example rows | coffees, journal entries, roasts, cupping note, Luci chat | cafés, entradas de bitácora, tuestes, nota de cata, chat con Luci |
84|| Updated, example rows | roast plans, recipe | planes de tueste, receta |
85|| Kept from today, not drawn: the Replace confirmation box, "Saved {name}.", "Could not save the file.", the skipped-entries line, the skipped-chats line, and the errors for a file that is too big, from a newer version, or with no data. "Not valid JSON" and "not a backup" both become the wrong-or-damaged line. Counts of zero are not listed, and counts of one use the singular. |
86|
87|## Grinder control states (new in v8)
88|
89||| Hash | English | Español | Where |
89||---|---|---|---|
90|| `default` | No grinder chosen yet. | No se ha elegido ningún molino. | Grind · dial-in card |
91|| `no-grinder` | Grinder chosen but no correction applied. Shows the grinder's default number (e.g., "24 clicks") with a note "Matches Kaffe's suggestion". | Molino elegido, sin corrección aplicada. Muestra el número por defecto del molino (p. ej., "24 clicks") con una nota "Matches Kaffe's suggestion". | Grind · dial-in card |
92|| `no-correction` | Same as "no-grinder" but with a note that the setting is correct. | Igual que "no-grinder" pero con una nota de que la configuración es correcta. | Grind · dial-in card |
93|| `corrected` | Shows both the suggested number ("24 clicks") and the person's own number ("21 clicks"). | Muestra tanto el número sugerido ("24 clicks") como el número propio ("21 clicks"). | Grind · dial-in card |
94|| `past-range` | Shows a setting beyond the chart's range (e.g., "26 clicks"). The number shown is an estimate. | Muestra una configuración más allá del rango del gráfico (p. ej., "26 clicks"). El número mostrado es una estimación. | Grind · dial-in card |
95|| `burr-safe` | Shows the burr-safe minimum reached (e.g., "12 clicks"). A warning that finer settings risk burr contact. | Muestra el mínimo seguro de muelas alcanzado (p. ej., "12 clicks"). Una advertencia que configuraciones más finas riesgo contacto con las muelas. | Grind · dial-in card |
96|| `correction-learned` | Shows the corrected number with a note that it was learned from tasted cups. | Muestra el número corregido con una nota de que fue aprendido de las tazas probadas. | Grind · dial-in card |
97|| `undo` | Back to Kaffe's number (e.g., "24 clicks"). | Vuelta al número de Kaffe (p. ej., "24 clicks"). | Grind · dial-in card |
98|
99|## Grinder control exact texts (new in v8)
100|
101||| Where | English | Español |
101||---|---|---|---|
102|| Grind card, hero h2 (default clicks) | 24 clicks | 24 clicks | Grind · dial-in |
103|| Grind card, hero subtitle | Matches Kaffe's suggestion for your beans. | Coincide con la sugerencia de Kaffe para tus granos. | Grind · dial-in |
104|| Grind card, control label | Your grinder | Tu molino | Grind · dial-in |
105|| Grind card, control pill selected | Click mill · 24 clicks | Molino de clics · 24 clicks | Grind · dial-in |
106|| Grind card, control pill secondary | Dissolve chart | Disolver gráfico | Grind · dial-in |
107|| Grind card, banner ok | No correction needed — turn to 24 clicks. | No se necesita corrección — gira a 24 clicks. | Grind · dial-in |
108|| Grind card, help (i) text en-only | The number you turn to on your grinder. | El número al que gira tu molino. | Grind · dial-in |
109|| Grind card, help (i) text es-only | N/A | El número al que gira tu molino. | Grind · dial-in |
110|| Grind card, actions primary | Save 24 clicks | Guardar 24 clicks | Grind · dial-in |
111|| Grind card, actions secondary | Adjust | Ajustar | Grind · dial-in |
112|| Grind card, corrected hero h2 | 21 clicks | 21 clicks | Grind · dial-in |
113|| Grind card, corrected subtitle | Your number. Kaffe suggested 24 clicks. | Tu número. Kaffe sugirió 24 clicks. | Grind · dial-in |
114|| Grind card, corrected banner info | Corrected: 21 clicks instead of 24. | Corregido: 21 clicks en lugar de 24. | Grind · dial-in |
115|| Grind card, corrected help (i) text en-only | Say the number you turn to, never " "+3" ". | Di el número al que gira, nunca " "+3" ". | Grind · dial-in |
116|| Grind card, corrected help (i) text es-only | N/A | Di el número al que gira, nunca " "+3" ". | Grind · dial-in |
117|| Grind card, corrected actions primary | Save 21 clicks | Guardar 21 clicks | Grind · dial-in |
118|| Grind card, corrected actions secondary | Back to 24 | Vuelta a 24 | Grind · dial-in |
119|| Grind card, past-range hero h2 | 26 clicks | 26 clicks | Grind · dial-in |
120|| Grind card, past-range banner warn | 26 clicks is past the chart's range. The number shown is an estimate. | 26 clicks está más allá del rango del gráfico. El número mostrado es una estimación. | Grind · dial-in |
121|| Grind card, past-range help (i) text en-only | Beyond the chart, Kaffe can't verify the number. | Más allá del gráfico, Kaffe no puede verificar el número. | Grind · dial-in |
122|| Grind card, past-range actions primary | Save anyway | Guardar de todos modos | Grind · dial-in |
123|| Grind card, past-range actions secondary | Back to 24 | Vuelta a 24 | Grind · dial-in |
124|| Grind card, burr-safe hero h2 | 12 clicks | 12 clicks | Grind · dial-in |
125|| Grind card, banner alert | Burr-safe minimum reached. Finer risks burr contact. | Mínimo seguro de muelas alcanzado. Configuraciones más finas riesgo contacto con las muelas. | Grind · dial-in |
126|| Grind card, burr-safe help (i) text en-only | The coarsest safe setting for your burrs. | El ajuste más grueso seguro para tus muelas. | Grind · dial-in |
127|| Grind card, burr-safe actions primary | Keep 12 clicks | Mantener 12 clicks | Grind · dial-in |
128|| Grind card, burr-safe actions secondary | Back to 24 | Vuelta a 24 | Grind · dial-in |
129|| Grind card, correction-learned hero h2 | 21 clicks | 21 clicks | Grind · dial-in |
130|| Grind card, correction-learned banner ok | Learned move applied: 21 clicks for this coffee. | Movimiento aprendido aplicado: 21 clicks para este café. | Grind · dial-in |
131|| Grind card, correction-learned help (i) text en-only | Kaffe remembers the move that tasted right. | Kaffe recuerda el movimiento que supo bien. | Grind · dial-in |
132|| Grind card, correction-learned actions primary | Save 21 clicks | Guardar 21 clicks | Grind · dial-in |
133|| Grind card, correction-learned actions secondary | Back to 24 | Vuelta a 24 | Grind · dial-in |
134|| Grind card, undo hero h2 | 24 clicks | 24 clicks | Grind · dial-in |
135|| Grind card, undo banner info | Undo — back to 24 clicks. | Deshacer — vuelta a 24 clicks. | Grind · dial-in |
136|| Grind card, undo help (i) text en-only | Say the number you turn to, never " "+3" ". | Di el número al que gira, nunca " "+3" ". | Grind · dial-in |
137|| Grind card, undo actions primary | Keep 24 clicks | Mantener 24 clicks | Grind · dial-in |
138|| Grind card, undo actions secondary | Adjust | Ajustar | Grind · dial-in |
139|
140|## How these were made
141|`factory-capture` on a copy of today's app with the note and the icon picture added (`scratch/t_0c678549/`). The platform is faked in that copy only. No app code changed in the repository. 189 pages match the copy (worst 0.33 % of pixels). Spanish was checked in one phone render (computer text), not in the prototype.

## Removed states (v6→v7)
When running factory-shots v7 from the simplified prototype, 52 states previously captured in v6 are no longer present. These were removed when the prototype mock-states were simplified:
- `brew--backup--desktop`, `brew--backup--tablet`, `brew--backup--phone` - backup state removed from mock-states
- `brew--dark--desktop`, `brew--dark--tablet`, `brew--dark--phone` - dark variants removed
- `brew--es--desktop`, `brew--es--tablet`, `brew--es--phone` - espresso variants removed
- `brew--welcome--desktop`, `brew--welcome--tablet`, `brew--welcome--phone` - welcome screen variants removed

These are documented as no longer part of the v7 prototype surface.,
142|
143|## Tells
144|`factory-tells`: every page is over the budget of 2, with gradient text, Inter, a pulsing dot and, on some pages, sparkle icons. All come from the shipped app; this card adds none and changes none.
145|
146|## Seen, not changed
146|On the phone, the floating Luci sits over the open menu's lower right corner (today's app does the same).