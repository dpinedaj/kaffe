# Kaffe — Current Product Specification

What the product does today, as testable statements. Grouped by capability. Each requirement is `WHEN <trigger> THEN <observable result>`, with where it is enforced (`path:line`) and its test status (`pass` / `fail` / `no test`). Invariants are statements that are always true.

This is a snapshot of the codebase as found. No code was moved or rewritten. Capabilities not yet mapped are listed as "not mapped yet" rather than guessed.

## App shell

**S1. Mode switch**
- WHEN the user opens the app THEN the welcome screen asks "What brings you to Kaffe?" with "I brew coffee" and "I roast too" choices, and the choice can be changed later from the top bar.
- Where enforced: `src/App.tsx` (welcome flow), `src/shared/pages/SciencePage.tsx` (science page), `src/shared/components/Welcome.tsx` (welcome screen).
- Test: `no test` (welcome flow covered by e2e `walkthrough.spec.ts`; see `e2e/`).

**S2. Language switch (EN/ES)**
- WHEN the user picks a language THEN all user-facing strings render in English or Latin American Spanish; bloom/rest/RTD/maillard and method names stay English in both.
- Where enforced: `src/i18n/en.ts`, `src/i18n/es.ts` (both ~116k–127k lines of copy), `src/i18n/translate.ts`.
- Test: `pass` — `src/i18n/i18n.test.ts`.

**S3. PWA install / update**
- WHEN the app is opened in a supported browser THEN an Install button shows; when a new version is published, an "Update ready" pill shows in the ⋯ menu.
- Where enforced: `src/shared/components/InstallButton.tsx`, `src/shared/components/InstallGuide.tsx`, `vite/pwa.ts`.
- Test: `no test`.

**S4. Backup / restore**
- WHEN the user exports a backup THEN one JSON file downloads containing coffees, journal, taste log, recipes, grinder settings, roast library, green coffee, cupping notes, preferences; the AI key is never included.
- WHEN the user restores from a backup file THEN the device matches the file (replace) or keeps what is here and adds what is new (merge); a backup made by a newer version is rejected with "Update the app and try again."
- Where enforced: `src/shared/lib/backup.ts`, `src/shared/components/BackupDialog.tsx`.
- Test: `pass` — `src/shared/lib/backup.test.ts`.

**S5. Data stays on device**
- WHEN the user uses the app THEN no data is uploaded, no account is created, no tracking occurs. Nothing leaves the device.
- Where enforced: `src/shared/lib/storage.ts` (IndexedDB), `src/shared/lib/idb.ts`; `README.md` promise.
- Test: `no test` (architectural; verified by absence of network calls in `src/`).

**S6. Science page**
- WHEN the user opens ⋯ → How Kaffe works THEN the science page shows brew and roast sections with numbered sources, limits ("what Kaffe can't know"), and references; EN and ES share section IDs, ref IDs and URLs.
- Where enforced: `src/science/content.ts`, `src/shared/pages/SciencePage.tsx`.
- Test: `pass` — `src/science/content.test.ts`.

**S7. Luci AI coach (dev only)**
- WHEN the dev server runs with a provider key THEN Luci floats in the corner, opens the AI coach, and reacts to finished brews and first cracks; never in the published app.
- Where enforced: `vite/overlay-coach.ts`, `src/shared/lib/ai/`, `src/shared/components/luci/`.
- Test: `pass` — `src/shared/lib/ai/agentLinks.test.ts`, `src/shared/lib/ai/upload.test.ts`, `src/coachSkills.test.ts`.

---

## Brew

**B1. Recipe recommendation**
- WHEN the user picks a brewer, coffee, roast level, method and up to two flavor goals THEN Kaffe returns a recipe with dose, water, ratio, grind target, temperature and steps, tuned to the brewer's capacity.
- Where enforced: `src/brew/lib/brewRecommend.ts` (public API in `index.ts`), `src/brew/lib/brewCatalogue.ts` (~15 brewers, ~210 mills).
- Test: `pass` — `src/brew/lib/brew.test.ts` (large suite).

**B2. Brewer fit**
- WHEN the user enters coffee dose and brewer size THEN `brewerFitG` returns the max water the brewer can hold with grounds in it, keeping ~5% headroom for bloom.
- Where enforced: `src/brew/lib/brewRecommend.ts:41` (`brewerFitG`).
- Test: `pass` — covered by `src/brew/lib/brew.test.ts`.

**B3. Brew timer**
- WHEN a brew starts THEN a full-screen clock shows step cards; done steps tick off, the current step follows the user, "Jump here" moves the clock; in the last 10 seconds before each step the next card turns red with 3-2-1 beeps; the screen stays awake from opening the timer to closing it, and is let go after 10 minutes without a touch or key when the clock is stopped or the recipe is longer than 30 minutes (product choices). A brew in progress, and the Rate / Measure sheet, stay as they are when a tablet is turned, with their sound; audio and speech close only with the timer. "Drawdown done" records the time on the clock, also after "Jump here" (after the clock ends, real time goes on counting); a jump back drops the scale readings and the tap that are later than the new time.
- Where enforced: `src/brew/lib/brewTimer.ts`, `src/brew/lib/timerCues.ts`, `src/shared/lib/wakeLock.ts`, `src/brew/hooks/useScreenAwake.ts`.
- Test: `pass` — `src/brew/lib/brewTimer.test.ts`, `src/brew/lib/timerCues.test.ts`, `src/shared/lib/wakeLock.test.ts`, `e2e/brew-wake-lock.spec.ts`, `e2e/brew-timer.spec.ts`.

**B4. Tasting guidance**
- WHEN the user rates sour/balanced/bitter and weak/right/strong (Barista Hustle Coffee Compass) THEN Kaffe says what to change next for the next cup.
- Where enforced: `src/brew/lib/taste.ts`.
- Test: `pass` — `src/brew/lib/taste.test.ts`.

**B5. After-brew extraction**
- WHEN the user enters TDS/Brix and cup mass THEN extraction is placed on the SCA/ECBC control chart (18–22% PE); immersion uses all water, percolation uses the drained cup, espresso uses the shot, plus bypass; a Lockhart/SCA chart shows strength boxes and a next-cup ghost.
- Where enforced: `src/brew/lib/extract.ts`, `src/brew/lib/phaseSummary.ts`.
- Test: `pass` — `src/brew/lib/extract.test.ts`, `src/brew/lib/phaseSummary.test.ts`.

**B6. Dial-in journal**
- WHEN a finished brew of a saved coffee is logged with taste THEN a "Next brew" box suggests one grind step finer or coarser (or midpoint between sour and bitter); the recipe card follows it, with undo; a chart of grind and ratio over time is coloured by taste.
- Where enforced: `src/brew/lib/dialIn.ts`, `src/brew/lib/journal.ts`, `src/brew/lib/afterBrew.ts`, `src/brew/lib/afterSave.ts`.
- Test: `pass` — `src/brew/lib/dialIn.test.ts`, `src/brew/lib/journal.test.ts`, `src/brew/lib/afterBrew.test.ts`, `src/brew/lib/afterSave.test.ts`.

**B7. Water recipe**
- WHEN the user picks minerals or two concentrate bottles with SCA/Rao/Perger/Hedrick presets THEN a water recipe is calculated.
- Where enforced: `src/brew/lib/waterRecipe.ts`, `src/brew/lib/kitchenWater.ts`.
- Test: `pass` — `src/brew/lib/waterRecipe.test.ts`, `src/brew/lib/kitchenWater.test.ts`.

**B8. Bluetooth scales**
- WHEN a supported scale (BOOKOO, Acaia, Decent, DiFluid, Felicita) connects via Bluetooth THEN live grams show in the pour window with hints ("pour a bit faster / slow down / on track / stop"); tare from the app; optional "start timer on first pour" arms only after a tare.
- Where enforced: `src/brew/lib/scale/`, `docs/SCALES.md`.
- Test: `pass` — `src/brew/lib/scale/diag.test.ts`.

**B9. My coffees**
- WHEN the user saves a bag from brewing or from a roast THEN the coffee's recipe, grinder and offset are remembered; the user can stop using a coffee or swap it for a new bag.
- Where enforced: `src/brew/lib/coffees.ts`, `src/brew/lib/recentBrewers.ts`.
- Test: `pass` — `src/brew/lib/coffees.test.ts`, `src/brew/lib/recentBrewers.test.ts`.

**B10. Grinder clicks**
- WHEN the user picks a mill from ~210 Honest Coffee Guide charts THEN starting clicks print; espresso only lists espresso-capable mills; a personal grinder offset is remembered per mill.
- Where enforced: `src/brew/lib/grinders.ts`, `src/brew/lib/grinders.catalog.ts`.
- Test: `pass` — `src/brew/lib/grinders.test.ts`.

**B11. Community packs**
- WHEN recipes and grinders are contributed under `community/` THEN they are validated in CI; every built-in recipe gets a shareable page with a preview image.
- Where enforced: `src/brew/lib/communityPacks.ts`, `community/recipes/`, `community/grinders/`.
- Test: `pass` — `src/brew/lib/communityPacks.test.ts`, `src/community.test.ts`.

**B12. Save and share recipes**
- WHEN the user saves a recipe THEN it lives on the device and can be shared as JSON; recipes have shareable pages.
- Where enforced: `src/brew/lib/shareRecipe.ts`, `src/brew/lib/brewPack.ts`.
- Test: `pass` — `src/brew/lib/shareRecipe.test.ts`.

**B13. Espresso phases**
- WHEN the user brews espresso THEN Gaggiuino-style phases with clocks show.
- Where enforced: `src/brew/lib/brewSteps.ts`.
- Test: `pass` — `src/brew/lib/brewSteps.test.ts`.

**B14. Everyday mode**
- WHEN the user chooses Everyday beside the tuned recipe THEN simple daily routines keep dose, ratio, temperature and grind with Easy/Medium/Advanced badges; new brewers choose a style on the welcome screen.
- Where enforced: `src/brew/lib/everyday.ts`.
- Test: `pass` — `src/brew/lib/everyday.test.ts`.

**B15. Glossary**
- WHEN the user taps bloom/bed/drawdown/crust/bypass/fines/puck/WDT/channeling/agitation/Melodrip THEN a one-line explanation shows.
- Where enforced: `src/brew/lib/glossary.ts`.
- Test: `pass` — `src/brew/lib/glossary.test.ts`.

---

## Roast

**R1. Roast profile generation**
- WHEN the user enters origin, variety (~100 cultivars grouped into families), process, moisture, density (altitude, g/L or vessel), brew destination, roast style and up to two flavor goals THEN Kaffe generates a roast plan with drying/Maillard/development times, Rest vs RTD cup timing, boost zones, and a flick brake ending before first crack.
- Where enforced: `src/roast/lib/generate/` (`plan.ts`, `build.ts`, `adjust.ts`, `zones.ts`, `fan.ts`, `profile.ts`, `types.ts`), `src/roast/lib/generate/index.ts` (public API).
- Test: `pass` — `src/roast/lib/roastV2.test.ts` (7 tests, RoR-first synthesis), `src/roast/lib/roastFlavor.test.ts` (109 tests, flavor theory).

**R2. Declining RoR invariant**
- WHEN a roast curve is generated THEN the rate of rise only declines after its early peak through yellow, crack and drop; across ~110 varieties × processes × altitudes × styles, no 2-second RoR change exceeds 1 °C/min.
- Where enforced: `src/roast/lib/curve.ts` (`rebuildFromAnchors`, `monotoneTangents`), `src/roast/lib/generate/build.ts` (`decliningRorPins`).
- Test: `pass` — `src/roast/lib/kpro.test.ts` (56 tests), `src/roast/lib/roastV2.test.ts`.

**R3. First-crack pinning**
- WHEN a measured first crack is close to the drop THEN the level raises (when Auto) instead of producing a stalled development; pins hit; light dev RoR and dose are bounded.
- Where enforced: `src/roast/lib/curve.ts` (`mergePhasePins`), `src/roast/lib/generate/plan.ts` (`estimateFirstCrackTemp`, `clampFirstCrackTemp`).
- Test: `pass` — `src/roast/lib/roastV2.test.ts`.

**R4. Kaffelogic .kpro export/import**
- WHEN the user exports a profile THEN a `.kpro` file downloads in Kaffelogic Studio format (3-pair groups, official Nordic last span); WHEN a `.kpro` is imported THEN it parses into zones, roast curve, fan curve, roast levels.
- Where enforced: `src/shared/lib/kpro.ts` (`parseKpro`, `encodeKpro`, `encodeCurve`, `buildCurve`), `src/roast/lib/generate/profile.ts` (`downloadText`, `generateProfile`).
- Test: `pass` — `src/roast/lib/kpro.test.ts` (56 tests).

**R5. Interactive curve**
- WHEN the user adds/deletes/smooths/resets anchors on the roast curve THEN the curve updates; walk the roast; anchors cannot be closer than 8 s (MIN_ANCHOR_GAP); CPs stay at least 12 s apart (MIN_CP_GAP).
- Where enforced: `src/roast/lib/curve.ts` (`insertAnchor`, `deleteAnchor`, `smoothAnchors`), `src/roast/pages/RoastMode.tsx`.
- Test: `pass` — `src/roast/lib/kpro.test.ts`.

**R6. Overlay comparison**
- WHEN the user overlays a `.kpro` or `.klog` on the live chart THEN design vs actual shows, RoR actual vs design with ±3 °C band, structured track details, zone diff and phases; a logged first crack can be sent back to Generate; Artisan `.alog` import in Overlay.
- Where enforced: `src/roast/components/liveChart.tsx`, `src/roast/lib/roastRoute.ts`.
- Test: `pass` — `src/roast/components/liveChart.test.ts`, `src/roast/lib/roastRoute.test.ts`.

**R7. Roast library**
- WHEN the user saves a roast THEN it goes to the library with roast date, notes, Agtron colour, green lot, cupping form (CVA descriptive + affective); re-saving keeps notes, colours and lot; CSV export available.
- Where enforced: `src/roast/lib/reviewTiles.ts`, `src/shared/lib/roastTypes.ts`, `src/shared/lib/roastColor.ts`, `src/shared/lib/tasteLog.ts`.
- Test: `pass` — `src/roast/lib/reviewTiles.test.ts`.

**R8. Green lots**
- WHEN a roast is saved from a lot THEN Kaffe asks how many grams to take off, then offers to add the roast to My coffees; weight is deducted when roasting.
- Where enforced: `src/shared/lib/roastIntent.ts` (DrinkPlan), `src/roast/lib/brewFromRoast.ts`.
- Test: `pass` — `src/roast/lib/brewFromRoast.test.ts`.

**R9. Live roast monitoring**
- WHEN a roast is running THEN the planned colour-change / first-crack / drop timeline shows; the user's marks show; a warning appears when the plan leaves under 60 s of development; plan-vs-actual shows in Overlay; the roast keeps going while the user looks at Plan or Review.
- Where enforced: `src/roast/pages/LivePage.tsx`, `src/roast/lib/crackListen/` (`detector.ts`, `session.ts`, `audio.ts`, `frameMaker.ts`, `plan.ts`).
- Test: `pass` — `src/roast/lib/crackListen/detector.test.ts`, `src/roast/lib/crackListen/session.test.ts`.

**R10. Roast log dial-in**
- WHEN the user marks a roast Under/Right/Over developed THEN Under suggests level 0.3 higher, Over 0.3 lower, an opposite verdict narrows to the midpoint; "Use" locks it into the plan.
- Where enforced: `src/roast/modes/ReviewMode.tsx`, `src/roast/modes/PlanMode.tsx`.
- Test: `pass` — `src/roast/hooks/useModeSwitch.test.ts`.

**R11. Roaster sync (local dev only, read-only)**
- WHEN Kaffelogic Studio writes to the sync folder THEN `local/sync/` records changes; `make sync-status` summarizes; `make sync-watch` streams to stdout.
- Where enforced: `services/roaster-sync/`, `scripts/watch-studio.mjs`.
- Test: `pass` — `src/roast/roasters/sync.test.ts`.

**R12. Brew from roast**
- WHEN a roast profile exists THEN one tap opens it in Brew with a recipe derived from the roast.
- Where enforced: `src/roast/lib/brewFromRoast.ts`, `src/shared/lib/roastToBag.ts`.
- Test: `pass` — `src/roast/lib/brewFromRoast.test.ts`.

---

## Shared (cross-cutting)

**Sh1. IndexedDB storage**
- WHEN the user creates or edits any data THEN it is persisted in IndexedDB via `storage.ts` / `idb.ts`; survives browser restarts; one-file backup/restore covers everything.
- Where enforced: `src/shared/lib/storage.ts`, `src/shared/lib/idb.ts`.
- Test: `pass` — `src/shared/lib/backup.test.ts`.

**Sh2. Theme (dark/light/system)**
- WHEN the user picks dark/light/system THEN the theme applies immediately, persists, and the `theme-color` meta tag matches; reduced motion keeps blinks only for Luci.
- Where enforced: `src/shared/lib/theme.ts`.
- Test: `pass` — `src/shared/lib/theme.test.ts`.

**Sh3. Keyboard shortcuts**
- WHEN the user presses arrow keys THEN Luci moves; shortcuts work on the current screen.
- Where enforced: `src/shared/lib/keyboard.ts`.
- Test: `pass` — `src/shared/lib/keyboard.test.ts`.

**Sh4. App mode**
- WHEN the app starts THEN the mode (brew/roast) is remembered; switching modes resets appropriately.
- Where enforced: `src/shared/lib/appMode.ts`.
- Test: `pass` — `src/shared/lib/appMode.test.ts`.

**Sh5. Brew style**
- WHEN a brew style is selected THEN it affects recipe presentation.
- Where enforced: `src/shared/lib/brewStyle.ts`.
- Test: `pass` — `src/shared/lib/brewStyle.test.ts`.

**Sh6. Tabs / motion / short text**
- WHEN tabs or motion settings change THEN behavior follows.
- Where enforced: `src/shared/lib/tabs.ts`, `src/shared/lib/motion.ts`, `src/shared/lib/shortText.ts`.
- Test: `pass` — `src/shared/lib/tabs.test.ts`, `src/shared/lib/motion.test.ts`, `src/shared/lib/shortText.test.ts`.

---

## Import boundary

**I1. Brew never imports roast**
- WHEN any file under `src/brew/` is scanned THEN it contains no import specifier resolving to `src/roast/`.
- Where enforced: `src/boundary.test.ts`.
- Test: `pass` — `src/boundary.test.ts`.

**I2. Shared imports neither brew nor roast**
- WHEN any file under `src/shared/` is scanned THEN it contains no import specifier resolving to `src/brew/` or `src/roast/`.
- Where enforced: `src/boundary.test.ts`.
- Test: `pass` — `src/boundary.test.ts`.

**I3. Agent instruction files mirror AGENTS.md**
- WHEN `.cursor/rules/kaffe.mdc` and `.claude/skills/kaffe/SKILL.md` are read THEN their bodies match `AGENTS.md`; commands listed exist in `package.json` or the Makefile; no private identifiers.
- Where enforced: `src/agentFiles.test.ts`.
- Test: `pass` — `src/agentFiles.test.ts`.

---

## Not mapped yet

The following capabilities exist in the codebase but are not yet enumerated as WHEN→THEN requirements here:

- Brew finish flow (`src/brew/lib/brewFinish.ts`, `e2e/brew-finish.spec.ts`)
- Brew save flow (`e2e/brew-save.spec.ts`)
- Brew navigation (`src/brew/lib/brewNav.ts`-related e2e)
- Chip limit (`src/brew/lib/chipLimit.ts`)
- Drawdown hint (`src/brew/lib/drawdownHint.ts`)
- Pour rate (`src/brew/lib/pourRate.ts`)
- Roast color / roast intent (`src/shared/lib/roastColor.ts`, `src/shared/lib/roastIntent.ts`)
- Luci test suite (`src/shared/lib/luci.test.ts`)
- PWA test (`src/shared/lib/pwa.test.ts`)
- Learning mode (`src/shared/lib/learning.ts`)
- Roasters list (`src/shared/lib/roasters.ts`)
- Sponsor (`src/shared/lib/sponsor.ts`)
- Science page (`src/shared/pages/SciencePage.tsx`)
- All e2e browser journeys in `e2e/` (15 spec files: brew-layout, brew-save, narrow, roast-layout, roast-modebar, roast-session, roast-workspace, smoke, studio-desktop, studio-phone, ux-crawl, walkthrough)

---

## Test status summary

- Unit tests: **104 files, 1015 tests, all pass** (`npm test`, Vitest node environment).
- Typecheck: **pass** (`npx tsc -b`).
- E2E browser tests: **present, not run in this session** (15 Playwright spec files in `e2e/`; `npm run e2e` builds and serves the app on :4173, first run needs `npx playwright install chromium`).
- `make check` (typecheck + tests + build + key-leak check): **pass**.
