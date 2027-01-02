# Changelog

## 1.10.1 — 2027-01-02

### Grinder settings saved before 1.10
- An offset you have not changed shows the same number as in 1.9 on every brewer, espresso and AeroPress included, not only on a medium V60
- The first − or + moves the number on the brewer in use by one notch. From then on Kaffe keeps one difference for all brewers, so the other brewers can show a number further from the old one
- A saved coffee's old offset no longer moves another coffee of the same grinder that had none
- A saved coffee keeps its old offset for a grinder after you brew it on another one. An older version of Kaffe that saves your coffees forgets the offsets kept this way
- The exception: when the grinder has its own old offset, a saved coffee's different offset is not used
- A cup rated in 1.9 with a coffee's own old offset teaches the number 1.9 showed, also on Comandante C40, Timemore C2 and Encore ESP
- A brew still teaches the same setting after an older version of Kaffe has saved your journal

### Back up or restore
- The dialog works with a keyboard: focus goes into it, stays there and returns to the menu button
- It says when Luci chats could not be read, and when an older reading was left out
- "Replace everything" keeps this device's chats if the file could not include them
- "What is in the file" is no longer cut off on computer and tablet

### Two tabs
- With Kaffe open in two tabs, an edit in one no longer erases what the other added or merged to your lists. The page does not reload
- Saving an open green lot or recipe form changes only the fields you changed in it. The other tab's changes to the rest stay; if both changed the same field, the last save wins
- Something deleted in the other tab stays deleted. If you were editing it in a list, Kaffe asks before saving it as a new one
- A Luci chat open in both tabs keeps the messages from both
- A chat deleted or replaced in the other tab does not come back. A reply or pasted text that can no longer be saved stays on screen to copy
- "Delete all chats" deletes the chats it counted, not one the other tab saved while the question was open
- A chat saved in another tab while a file is being merged is kept
- A "Replace everything" that fails for lack of room keeps what the other tab saved while the question was open
- A running brew timer keeps the recipe it started with
- What the other tab saves while a question is on screen (delete a coffee, save something deleted) is no longer lost

### Roast page
- The button beside the title counts Library entries ("3 in Library")
- A roast log with one roast says "Last roast"
- After Done, "End" shows when the roast was stopped, not the planned time

## 1.10.0 — 2027-01-01

Set the number that really works on your grinder.

### Your setting
- **One control** replaces "My grinder offset": the number on your grinder, with − and +, or typed. It is on the Grind card, the Grind sheet and Kitchen setup
- **It stays:** Kaffe keeps the difference from its own number for each grinder and uses it on every brewer, recipe and coffee, also after a reload. A setting saved before keeps its number on a medium V60 (on every brewer since 1.10.1)
- **Back to Kaffe:** "Use" returns to Kaffe's number, and "Restore" brings yours back until you leave the view
- The big number is always the one to turn to. When your tasted cups move it, the line under the control says why
- It can go past the usual range of the grinder chart; only the burr-safe stop holds it

### Grinder numbers
- Starting numbers are corrected for the Comandante C40, Timemore C2, Baratza Encore ESP and 1Zpresso ZP6 and ZP6 Special
- The ZP6 now reads as number.tick
- Restoring an older backup file leaves your newer grinder settings alone
- In Spanish, clicks read "clics"

## 1.9.3 — 2027-01-01

### Saved V60 recipes
- A saved copy whose bloom says not to swirl no longer shows the Swirl card; it shows the centre pour, as the built-in recipe does. Your recipes are not changed
- The centre pour card no longer says "do not circle", which not every recipe asks

### Live roast
- On small laptop windows the Clock card shows all three figures without scrolling. In Spanish, the time past the expected first crack is labelled "Retraso FC"
- On tablets and phones the phase name no longer touches the edge of the clock

## 1.9.2 — 2027-01-01

### Library roast records
- One roast now reads "1 roast" ("1 tueste"), in the Library row and in the banner
- The development ratio of a finished roast reads "DTR at stop", as on the finished screen
- A roast with an imported log shows the log's file name and the log's own first crack, apart from your mark

## 1.9.1 — 2026-12-30

Published together with 1.9.2.

### Fixes
- The brew timer's voice cue is no longer cut off when the page is rotated or narrowed
- The "send to another device" button has a short name for screen readers

### Dev server
- **Loopback only:** the dev and preview servers listen on `127.0.0.1`, so they can only be opened from this computer, not from the LAN

### Security patches
- **vite 7.3.8, tinypool 2.2.0, source-map-js 1.2.2:** patch critical and high severity holes in the toolchain

## 1.9.0 — 2026-12-28

Send your data to another device, by hand.

### Back up or restore
- **Send to another device:** where the browser can share files, one button opens your device's share menu with a `.txt` copy of everything. Elsewhere, "Download file to send" takes its place. The steps for the other device are shown after
- **Merge or restore a file** takes `.json` and `.txt`, lists what is in the file first, and after merging says what was added and updated
- **Closing the merge result** (Close, Escape or a tap outside) now reloads the page, so nothing merged or replaced is overwritten by the next edit. While it is still writing, the dialog stays open
- **A taste or refractometer reading added or corrected on a brew** that both devices already have now travels too; the later one wins
- **Later edits now travel** for coffees, roast plans, green lots and cupping notes. Older items with no edit date keep this device's copy, and Kaffe says how many differ
- **A merge no longer changes your settings.** Replace everything still restores them
- A roast plan keeps its newest 20 roasts; Kaffe now says when a merge passes that
- A merge keeps the newest 120 taste notes, 24 extraction readings, 20 journal entries per coffee and 30 listening sessions, counts only what stays, and says when older ones were left out
- **Nothing syncs on its own**, and what you delete on one device is not deleted on the other

## 1.8.2 — 2026-12-27

### Roast
- **Fixed: some light profiles climbed too fast after first crack.** This affected low-density beans and lots with a low first crack temperature. The plan squeezed development into 36 seconds, and on a Nano 7 that curve ended in thermal runaway stops. Kaffe now gives development enough time for the rise to keep slowing down
- **Generate these profiles again.** Saved profiles and files already on the roaster do not change. Do not use an old light profile for a lot like this
- These light roasts now finish later and can taste a little more developed
- **Removed the extra late fan from 1.8.1.** Tried on the old curve, it did not prevent the stop

## 1.8.1 — 2026-12-27

### Roast
- **More air late in fast roasts.** When a plan climbs fast through first crack, Kaffe now keeps the fan up to 600 RPM higher at the end, to lower the risk of beans that stop circulating (Kaffelogic calls it late bean lock, and it can end a roast with a thermal runaway warning). Other plans keep the same fan
- **Already saved a profile?** It does not change. Generate it again to get the new fan
- This is a Kaffe estimate, not a guarantee: check circulation, empty the chaff collector and use a smaller batch if beans stall

## 1.8.0 — 2026-12-27

The installed app's icon now follows the colour style, where the browser allows it.

### App icon
- **Each style has its own icon:** Honey latte (unchanged), Coffee cherry and Kaffe green. Kaffe offers the icon of the style you have chosen when you install it
- **Already installed?** Pick a style and the menu says what to expect. On Android, and in Chrome on a computer, the icon can take a day or more to change. On iPhone and iPad it may stay as it was when you added Kaffe
- **Still the old green icon** from before 1.6.0? On Android no update can change it: the difference is too big and Chrome refuses it without a word. In Chrome on a computer, look for "Review app update" in the app's menu first. If the icon stays, **back up first** (menu, "Back up or restore"), remove Kaffe, install it again, then restore your backup if anything is missing

## 1.7.1 — 2026-12-26

### Roast
- **The live clock reads in full.** Every figure and the phase name now show completely on phones, tablets and computers, in English and Spanish. On the desktop Clock card, each figure has its own row.
- **The pinned clock on phones shows again.** It was hidden behind the top bar.

### Brew
- **No swirl card on blooms that say not to swirl.** The Hedrick and Winton blooms now show a center pour.

## 1.7.0 — 2026-12-26

Every roast you finish is now kept in the Library.

### Roast
- **Finished roasts are kept in the Library**, saved as soon as you tap **Done**, with the date, the times you marked, and DTR when first crack is marked. This also works for a roast you did not save as a plan, and for one with no profile
- **One plan, one entry:** more roasts of the same plan join the same entry
- **No first crack?** You can now finish the roast. First crack and DTR stay empty
- **Colour change** now shows in the roast records
- A roast with no profile has no curve, so it cannot be opened, roasted again, compared or brewed
- **Back up or restore** includes these roasts
- Roasts finished in earlier versions without being saved cannot be recovered

### Fixes
- **"Why?" opens where you can see it.** On the Result sheet after a roast, it now closes the sheet and shows the science page, which was hidden behind the sheet

### Tests
- The browser checks wait for the Roast page to finish loading before they tap it (no change in the app)

## 1.6.1 — 2026-12-24

### Fixes
- **Turning a tablet no longer loses your brew.** The timer goes on where it was, running or paused, and so does the Rate or Measure sheet
- **The beeps and voice cues keep playing** through a whole brew. They could fall silent after the screen changed, for example on turning the tablet
- **"Drawdown done" shows the time on the clock** after you use **Jump here**, and while paused
- **Colours:** the tick follows the style you pick, also when the browser cannot save it
- **"Why?"** is easier to tap
- **Screen readers** now say which language is chosen
- **First crack and taste goals, explained.** Kaffe's estimate still moves with the taste goal (for example, about 2 °C lower with Floral on a washed Light plan). In 18 logged roasts from 4 lots the measured crack did not follow it (held-out error would be 2.08 °C without the taste term vs 3.31 °C with it — totals across the study roasts), but the evidence is too weak to change the estimate yet; see docs/ROAST-MODEL.md §3.

## 1.6.0 — 2026-12-24

A new look in coffee tones, with three colour styles to choose from. The screens, layout and texts stay as they were.

### Look
- **Honey latte**, the new default for everyone: tinted glass cards by day, deeper obsidian by night, and menus and bars that show what is behind them
- **Coffee cherry**, a second style
- **Kaffe green**, the previous look, if you liked it as it was
- Each style has a day and a night version

### Settings
- **Colours**, a new setting in the ⋯ menu under Theme. System / Light / Dark works as before with every style. Your choice applies at once and stays after a reload. It is a setting of this device, so Back up or restore does not carry it

### Logo and icon
- **Logo in the app:** the same bean, coloured to match the style and day or night
- **New installed icon, browser tab and share picture**, the same for every style. A phone that already has Kaffe installed may keep the old icon until you remove the app and add it again. Use **Back up or restore** first: removing the app can delete its saved data

## 1.5.1 — 2026-12-24

### Fixes
- **The screen stays on while the brew timer is open**, from the moment you open it (before Start, and while paused) until you close it, and again when you come back from another app. With the clock stopped, or on recipes over 30 minutes, it is let go after 10 minutes without a touch.

## 1.5.0 — 2026-12-17

Meet **Luci**, Kaffe's husky assistant: Luci floats in the corner, opens the AI coach and cheers when a brew or a first crack lands. Cards read cleanly at every window size, and buttons finally get the type they were designed with.

### Luci
- **Luci in the corner** on phones and desktops: tap for a tip for the screen you are on and **Ask Luci**, which opens the coach
- **Alive but quiet**: blinks, ear flicks and a wag, a short play scene now and then, and a nap after three quiet minutes; reduced motion keeps blinks only
- **Carry Luci anywhere** by mouse, touch or the arrow keys; Luci stays where you put it on this device
- **Reacts** to a finished brew timer and a marked first crack, and barks at a first-crack alert
- **Show Luci** in the ⋯ menu; hidden, the chat button (phones) and the rail (desktop) still open the coach
- The coach panel, its replies and its buttons now speak as Luci, in English and Spanish

### Brew
- **Grind · dial-in** leads with the setting ("22.5", "18 clicks"), with the grinder and grind size under it, so the number you turn to is never cut off

### Fixes
- Card rows no longer overlap: a long value drops under its label instead of running over it (Grinder, Origin, Altitude, the grinder offset and more)
- Buttons and selects get their intended size and weight; a global rule had been overriding them since 1.0
- The desktop ⋯ menu draws above the cards instead of behind them
- Switches keep their shape next to long labels; Light / Medium / Dark fits narrow cards
- Card footers and headers wrap instead of running past the card edge; page titles get room before the banner squeezes them

## 1.4.0 — 2026-12-17

A new look, and Brew and Roast both laid out as six cards beside the steps or the curve, so a desktop window shows everything at once and a phone opens one card at a time. Roast gains a dial-in: mark how each roast developed and Kaffe suggests the level for the next one.

### Look
- **New theme**: near-black glass cards in dark, a calm light theme, frosted floating bars, and a title switch for Brew / Roast on phones
- **Desktop dashboard**: a side rail and a banner per page; on a window 720 px or taller, Brew and Roast Plan fit with no page scrolling

### Brew
- **Six cards**: Brewer, Coffee, Cup, Water, Grind · dial-in and Timer beside a full-height Steps card; on phones six tiles that each open a sheet
- **Grind · dial-in**: the last cups of this coffee as coloured dots, the next move (finer, coarser, same) with **Use**, and an **All cups** sheet
- **Brewer size**: recipes, your saved ones included, fit the brewer: a concentrate it can hold, then a top-up pour that keeps your cup
- **Recipes**: an "N recipes" pill opens every recipe in a sheet; recent brewers come first, with all brewers grouped by family
- **Kitchen setup** (altitude, water, grinder, scale) from the ⋯ menu
- **My coffees**: stop using a coffee, or swap it for a new bag
- **Coach recipes** keep Kaffe's card shape, one ending, and a concentrate with bypass when the batch is bigger than the brewer

### Roast
- **Six cards in Plan**: Green coffee, Roast target, Flavor, Boost zones, Roast log · dial-in and Result beside the curve, under a banner with the plan's numbers and an "N roasts" pill for the Library
- **Roast log · dial-in** (a Kaffe heuristic): mark a roast Under, Right or Over developed; Under suggests the level 0.3 higher, Over 0.3 lower, and an opposite verdict narrows it to the midpoint. **Use** locks it into the plan
- **Live** gets the same banner, with Plan, Clock, Marks, First crack listening and After the roast beside the live chart
- **Steady banner**: the Plan / Live / Review / Library switch keeps its place in every mode, and the Library no longer slides over the side rail

### Fixes
- Phone sheets and dialogs make room for the keyboard; fields are 16 px so iOS no longer zooms
- App icons refresh after the update

## 1.3.0 — 2026-12-11

A smoother, app-like feel on phones, a Brew page that gets you to your recipe with less scrolling, and one Roast workspace where planning, roasting and reviewing share the same chart. Detail you don't need every day now sits behind an ⓘ.

### Feel
- **Native-feeling touch**: press feedback on buttons, sheets you can drag down to close, smooth scrolling, and reduced motion respected
- **Short screens**: long explanations moved behind ⓘ (or shown inline in Learning mode)

### Brew
- **Phases**: Your coffee, Kitchen and Cup fold into short summaries, so the recipe comes up first. On desktop everything stays open in a two-column layout with the recipe beside its steps
- **Recipe picker**: recipe chips under the methods, expandable into a grid; your own recipes sit in the same panel
- **Everyday = each brewer's standard routine** (Hario, Kalita, Chemex, AeroPress and Bialetti guides, with sources), tuned with your coffee's grind, temperature and pour sizes
- **Timer**: ends on one Finish card with ★ Rate and ◎ Measure; the clock stops at the recipe time and shows any overtime; prep reads as a checklist
- **After the brew**: rate the taste or log a refractometer reading; both go to the coffee's journal
- **Save to My coffees** from the bag you are brewing, and from your own roasts

### Roast
- **One workspace, three modes: Plan | Live | Review** on the same chart, with no screen jumps when you switch. A calmer chart with stacked bean / RoR / fan panes and a right-click to add a point
- **Live** runs on the main chart and keeps going while you look at Plan or Review
- **Library** opens as a panel: Roasts and Green lots tabs, search, favourites first, a detail view with journal, colour and cupping, and a menu per roast (Edit in Plan, Compare, Roast now, Brew recipe, Add to My coffees, Download, Rename, Delete)
- **Green lots**: after saving a roast from a lot, Kaffe asks how many grams to take off, then offers to add the roast to My coffees
- **Profile picker** sheet in Live, and in-app confirms for rename and delete

## 1.2.0 — 2026-12-10

An AI coach on every screen, a dial-in journal that tunes your next cup, a live roast screen, and a roast library that keeps colour, green coffee and cupping notes. Everything still runs on your device, offline, with no account. The coach is optional: it uses your own key, or hands the prompt to ChatGPT, Claude or Gemini.

### Coach (new)
- **Corner coach button** on every Brew and Roast screen. It opens as a sheet on phones and a side panel on desktop, and expands to a full view with **saved chats** (stored in this browser, filter by Brew / Roast). It hides while a brew timer or live roast is running
- **Designs recipes and roast profiles as cards** you can open straight in Brew or Generate. Every card gets a **Kaffe check** (✅ / ⚠️ with reasons) against Kaffe's own ranges, and Kaffe's engines build the final recipe or `.kpro`
- **Research-backed recipes**: with web search on (OpenAI, Anthropic), ask for a champion or published recipe adapted to your coffee. The card keeps the source's structure and detail (prep, water, a description for every pour, taste-and-adjust tips) and cites its sources
- **Fix my cup**: attach a journal brew and get one change for the next cup; **Apply to next brew** rescales the pours too
- **Compare roasts**: ask about an Overlay comparison, a Library roast, a Live session or an uploaded `.kpro` / `.klog` / `.alog`
- **Free ways in**: a guided free Gemini key, or **Open in ChatGPT / Claude / Gemini** with the prompt copied (prefilled where the site allows). **✨ Make it a card** turns a prose answer into a card
- **Your key stays in this browser** (OpenAI, Anthropic, Gemini, OpenAI-compatible). Export the coach's skills as a `SKILL.md` for your own agent

### Brew
- **My coffees**: save a bag, pick it again later and get its recipe, grinder and offset back
- **Dial-in journal**: every finished brew of a saved coffee is logged with its taste. A **Next brew** box suggests one grind step finer or coarser (or the midpoint between a sour and a bitter cup), and the recipe card follows it, with undo. Chart of grind and ratio over time, coloured by taste
- **Everyday mode** beside the tuned recipe: simple daily routines that keep your coffee's dose, ratio, temperature and grind, with an Easy / Medium / Advanced badge. New brewers choose a style on the welcome screen
- **Water recipe calculator**: mineral salts or two concentrate bottles, with SCA, Rao/Perger and Hedrick presets
- **Timer**: target pour speed for each pour, opt-in **voice cues** (Latin American Spanish voices first), large type, high contrast and screen-reader announcements
- **Scale-aware brewing**: rescale the dose from what the scale reads, shift the remaining pours when you run late, drawdown detected from the scale (or tap it), slow-pour hint, and live gram targets in the step text
- **New brewer: Phin** (Coava's recipe), with its own extraction chart. Several recipe sources corrected
- **Community packs**: recipes and grinders contributed under `community/`, validated in CI. Every built-in recipe now has its own **shareable page** with a preview image

### Roast
- **Live roast screen**: planned colour-change / first-crack / drop timeline, your own marks, a warning when the plan leaves under 60 s of development, and plan-vs-actual in Overlay. Import the `.klog` afterwards or watch a sync folder
- **Medium and dark development** now holds at least 5 °C/min, with a minimum development time per style, so medium roasts no longer stall after first crack. Light plans are unchanged
- **Library**: Agtron colour readings, **green coffee lots** with weight left (deducted when you roast), **cupping forms** (CVA descriptive + affective), and CSV exports. Re-saving a roast keeps its notes, colours and lot
- **Artisan `.alog` import** in Overlay

### App
- **One-file backup and restore** of everything (recipes, coffees, journal, library, chats), downloaded or saved to a folder
- Kaffe ships in English and Latin American Spanish
- **`kaffe-mcp`**: a read-only MCP server (parse `.kpro` / `.klog`, compare tracks, generate a profile, recommend a brew) for your own AI agent. See `services/kaffe-mcp/README.md`

### Docs
- [docs/AI-COACH.md](docs/AI-COACH.md) (new), [docs/CUPPING.md](docs/CUPPING.md) (new); [docs/BREW.md](docs/BREW.md), [docs/ROAST-MODEL.md](docs/ROAST-MODEL.md) and [docs/LIVE-ROAST.md](docs/LIVE-ROAST.md) updated, with the science page in step

## 1.1.0 — 2026-12-06

Beginner-friendly brewing, a smoother and lighter roast model, and Bluetooth scales. Everything still runs on your device, offline, with no account.

### Brew
- **Pour, then wait**: each pour card shows “Pour to X g — finish by m:ss” with a pour bar and the weight the scale should read right now, then switches to a wait countdown with a visual cue (“until drips slow to a trickle”)
- **Technique animations** on a ghost of your brewer: swirl, N–S / E–W stir, spiral pour, press and flip. They follow your system’s reduced-motion setting
- **Instant actions** (lift the dripper, open the Switch, heat off, flip) appear as “At 3:30: …” events with a one-line reason, instead of full timed steps
- **Every recipe reviewed for beginners** (EN and ES): plain-language steps, the moment each wait ends, a clear final step (lift, discard the paper, serve), and fixes wherever a card’s time or grams disagreed with its own text. Cold brew shows “16 h”; lever espresso phases have clocks
- **Glossary**: tap bloom, bed, drawdown, crust, bypass, fines, puck, WDT, channeling, agitation or Melodrip for a one-line explanation
- **Grind**: acid-forward flavor picks no longer push the grind finer (a finer grind raises extraction, which lowers perceived acidity). Dense beans get half a grind word instead of a full one. Filter methods move at most one word finer. New **personal grinder offset** in the Kitchen card, remembered per mill

### Bluetooth scales (Chrome, Edge, Android)
- **BOOKOO** (Themis Mini / Ultra), built from BOOKOO’s official open spec
- **Acaia** (Lunar / Pearl / Pyxis), **Decent**, **DiFluid Microbalance** and **Felicita**, marked *community-tested* until owners confirm them on hardware
- Live grams in the pour window with “pour a bit faster / slow down / on track / stop” hints, tare from the app, “Weigh 15 g” in Prep, and an optional **start the timer on the first pour** (arms only after a tare)
- iPhone and Firefox keep the regular timer. Diagnostics: `?scale=debug`

### Roast (Kaffelogic Nano 7)
- **Smoother curves**: the rate of rise is designed first, as one curve that only declines after its early peak through yellow, crack and drop, and the temperature curve is built from it. No steps at phase joins. Across all ~110 varieties × processes × altitudes × styles, no 2-second RoR change exceeds 1 °C/min
- **Light roasts that stay light**: development is set by a minimum rate of rise (no stall after first crack), and the total heat is capped against Kaffelogic’s own Nordic Light. A light washed Colombian goes from 7:47 to about 6:00, with ~36 s of development instead of a slow 80 s soak at 205–209 °C
- **Heat dose** shown in Studio next to DTR (×1.0 = Kaffelogic Nordic Light), with a warning when body or deep-sweet goals push a Light roast toward medium
- **Flavor goals keep their direction** at every style: floral / fruity / bright shorten Maillard and development; body / deep sweet lengthen them
- A measured first crack close to the drop now raises the level (when Auto) instead of producing a stalled development

### App
- **Buy me a coffee ☕**: Kaffe is free and open source. A support link (GitHub Sponsors) sits in the top bar, the welcome screen and the ⋯ menu
- Local dev overlay coach now uses OpenAI (dev server only; never in the published app)

### Docs
- [docs/research/light-roast-development.md](docs/research/light-roast-development.md): why “light” roasts came out dark (development %, heat dose and colour, with sources)
- [docs/ROAST-MODEL.md](docs/ROAST-MODEL.md) and [docs/BREW.md](docs/BREW.md) updated; [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) credits the scale protocol sources

## 1.0.0 — 2026-09-29

First public release. Kaffe is a local-first roast **and** brew studio: generate Kaffelogic Nano 7 `.kpro` profiles from the bean, overlay design vs log, keep a device-local library, and brew from the roast (or from a bag you bought) with a step timer, tasting and a measured After-brew reading. Installs as an offline app on phones and desktops.

### Brew
- **Starts on This bag** (the coffee you bought). The **Profile** tab attaches a Generate roast, a library profile or a dropped `.kpro`; “Brew →” in Generate and “Brew recipe” in Library jump straight to Brew
- **Recipes**: championship, community and academic scripts: Nas Jaafar (WBrC 2026), Matt Winton (WBrC 2021), Jibbi Little (WAC 2022), Kasuya 4:6, Hoffmann, Rao, Hedrick, Tim Wendelboe, Stumptown Chemex, Kyoto slow drip, Gaggiuino espresso phases and more. **Mine** recipes live on the device and share as JSON
- **Methods**: pour-over (V60, Origami, OREA, Chemex), Switch, Clever, AeroPress, French press, espresso, moka, cupping, cold brew, siphon and batch brew
- **Gassy vs degassed**: Light rests are still blooming through day 10 (Medium through day 6), so suggested scripts dump gas; no-bloom championship defaults wait until the lot is degassed and warn if overridden
- **Flavor icons** (up to two) pick the card that claims that cup
- **A real Prep step** for every recipe: heat the water, weigh and grind the dose, rinse and preheat, load and tare, with recipe-specific setup (Switch valve, inverted AeroPress, two kettles, ice, bypass)
- **Brew timer**: a full-screen clock over the recipe as step cards. Done steps tick off, the current one follows you, **Jump here** moves the clock, and in the last 10 seconds before each step the next card turns red and opens with 3-2-1 beeps. Keeps the screen awake
- **Kitchen card**: kitchen altitude (separate from farm metres) caps the kettle at local boil (100 − h/300), water (recipe / soft / hard), and a searchable mill picker with ~210 Honest Coffee Guide charts that prints starting clicks. Espresso only lists espresso-capable mills
- **In the cup (g)**: type the cup you want and the dose follows the ratio, net of the ~2 g/g the grounds keep
- **Taste**: two taps (sour / balanced / bitter, weak / right / strong, after the Barista Hustle Coffee Compass) plus stars and a note. Kaffe says what to change next
- **After brew**: Brix (×0.85) or TDS, extraction on the right mass (immersion uses all the water, percolation the drained cup, espresso the shot, plus bypass), and a Lockhart / SCA chart with SCA or Europe (ECBC) strength boxes and a next-cup ghost

### Roast
- **Generate**: roast times from drying / Maillard / development kinetics; origin, ~100 varieties grouped into families, process, moisture, density (altitude, g/L or a vessel), brew destination, roast style and up to two flavor goals
- Rest (peak 3–5 days) vs RTD (1–3 days) cup timing, recommended boost zones and a flick brake that ends before first crack
- Official-shaped fan Bézier timed from yellow → first crack → drop, with those points pinned so Studio DTR is the time actually roasted
- Interactive curve (add / delete / smooth / reset, walk the roast) and `.kpro` download
- **Overlay**: compare `.kpro` profiles and `.klog` design vs actual, RoR (actual vs design) with a ±3 °C band, structured track details, zone diff and phases. A logged first crack can be sent back to Generate
- **Library**: save, rename, favorite, roast date and notes, export JSON, all on this device
- Roaster picker (Kaffelogic Nano 7 for now)

### App
- Installable **PWA**: works offline, updates itself, an **Install** button that only shows when the browser can install Kaffe, per-browser install guides (including an iPhone Share-button guide and “Open in Safari” from in-app browsers), and an **Update ready** pill
- **How Kaffe works** in the ⋯ menu: plain-language Brew and Roast sections with numbered sources and limits; **Why?** links open the matching section
- **English and Spanish** (natural Latin American Spanish). Bloom, Rest, RTD, Maillard and method names stay English
- Phone-first layout: two-row header that folds on scroll, Brew | Roast switch, safe-area chrome
- Link previews with the Kaffe name, a description and an image

### Docs
- [docs/ROAST-MODEL.md](docs/ROAST-MODEL.md): equations, variety families, boosts, Rest/RTD, fan, limits, citations
- [docs/BREW.md](docs/BREW.md): SCA / UC Davis, altitude, water, grind clicks, WBrC / WAC, After brew, gassy vs degassed matrix
