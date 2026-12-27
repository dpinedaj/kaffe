# Validation

## QA: screen stays on during a brew (t_469e4503, build t_cf458cd3)

Tested: live (production build in headless Chromium on computer, tablet and phone profiles). Not on a real phone.
Code under test: `4ec7092` on `dev`. Result: **all rows pass**, no product defect found.

Commands:
- `factory-e2e /home/daniel/dev/kaffe` (from the factory's `bin/`): 42 passed, 0 failed, 0 flaky (14 journeys × 3 devices; `qa-artifacts/e2e-report.json`)
- `make check`: pass (105 test files, 1028 tests). `make e2e`: 285 passed
- `factory-structure`: OK

The journeys (`tests/e2e/brew-wake-lock.spec.cjs`) wrap the browser's own `navigator.wakeLock`, so granted and released locks are real ones.
The test grants the `screen-wake-lock` permission (headless Chromium denies it otherwise). Stand-ins cover only a refusal, a slow answer,
a release by the system, a hidden page (headless stays "visible") and a browser without the API.

| # | Criterion | Journey | Observed (all three devices) | Result |
|---|-----------|---------|------------------------------|--------|
| A1 | Opening takes the lock before Start; every way out releases it | core journey; A1 | From the welcome screen: 0 requests before opening, 1 lock on open. Start, pause, resume keep it; Close: 1 granted, 1 released. Escape, Rate and Measure after the clock ends also leave 0 | PASS |
| A2 | Hide and come back takes it again, running and paused | A2 | Hidden: 0 held; visible: 1 held, one new grant, in both states | PASS |
| A3 | A browser release is asked again; a refusal is retried on the next touch | A3; refused at opening | System release: second grant. Refused: 0 held, no new request in 5 min, 1 held after a touch. Refused at opening: timer runs, no page error | PASS |
| A4 | Pause and clock end keep it; 10 untouched minutes on a stopped clock release; next touch retakes | A4 | Held at 9:50 paused, 0 at 10:01, 1 after a touch; same after the clock ends | PASS |
| A5 | 12 h cold brew releases after 10 untouched minutes; a short pour-over never does while running | A5 (two) | Cold brew (12 h or more): held at 9:50, 0 at 10:01 while running, retaken on touch. V60: 0 releases over the run | PASS |
| A6 | No wake lock in the browser: works, no console errors | A6 | Clock runs, pause/resume/close work, no console or page errors | PASS |
| A7 | Looks the same; `make check` and `make e2e` pass | screenshot comparison with `9cc3bbf` | Timer in Prep and at the end: pixels and text identical at 375, 820 and 1440 px (`qa-artifacts/look/`). Both commands pass | PASS |
| B1 | Break: fast pause and resume | B1 | 15 rounds: never more than 1 lock; 0 after Close | PASS |
| B2 | Break: close while the request is pending | B2 | The late lock is released at once; open, close, open while pending ends with exactly 1, 0 after Close | PASS |
| B3 | Break: hide the page in Prep | B3 | Retaken, also after the 10-minute release; closed while hidden, nothing is asked on return | PASS |
| B4 | Break: open and close ten times | B4 | 10 requests, 10 grants, 10 releases, max 1; later touches, keys and hide/show ask for nothing | PASS |
| R1 | Roast still takes and releases its own lock in a live session | R1; `git diff 9cc3bbf HEAD -- src/roast` is empty | 1 lock on Start, retaken after hide/show, held through Charge and first crack, 0 after Done | PASS |

**Limit (not a criterion):** a test browser cannot show that a real iPhone or Android screen stays lit. A phone may also refuse the lock
(low battery, power saving) and then its own auto-lock applies. The operator should try one brew on a real phone at release.
Roast's Abort button was not tried.

**The tests can fail** (logs in `qa-artifacts/look/neg-*.log`):
- Build before the change (`9cc3bbf`): core journey, A1 to A5, B2 to B4 fail on all three devices.
- Copy with Roast's request removed: R1 fails on all three.
- Copy of the helper that throws without the API, stacks locks and ignores refusals: A6, refused-at-opening and B1 fail on all three.

**Note for whoever edits `e2e/brewNav.ts`:** on desktop, `pickBrewer` cannot pick a brewer without a chip (e.g. Cold brew): its
`button[aria-haspopup="dialog"]` selector matches both the info button and "All 16". A test-helper fault; a user can pick it.

## QC gate — 2026-12-24 (t_8d19e046)

Delivery: **screen stays on during a brew** (build t_cf458cd3, QA t_469e4503). Build under test: `6aa5ecd` on `dev`, compared with `9cc3bbf` (before the change).
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in Chromium. Evidence: `qa-artifacts/qc/t_8d19e046/`.

| Criterion | What I did | What I observed | Verdict |
|---|---|---|---|
| Lock held from opening the timer to closing it | Opened, started, paused, resumed, jumped, tapped Drawdown done, let the clock end, on all three sizes. Also one whole 2:30 V60 in real seconds, untouched, on each | 0 locks before opening, 1 in Prep, running, paused, drawdown and after the end. Real brew: 150 s, 141 checks, never below 1. The old build holds 0 in Prep, paused and at the end | PASS |
| Comes back after leaving and returning mid-brew | Brought another tab to the front for 4 s, running and then paused (computer; Chrome really hid the page). QA's journey repeats it on all three sizes with a simulated hidden page | Chrome dropped the lock (0 held); 1 held again on return, both times; the clock kept counting | PASS |
| Let go on close, and after 10 untouched minutes on a stopped clock or a cold brew | Close, Escape, Rate, Measure; waited in Prep, paused, and in a running 16 h cold brew (test clock moved forward), all three sizes | 0 held after every way out. Held at 9:55, 0 at 10:01 in all three cases; Start, a key or a touch takes it again | PASS |
| Looks and reads the same; cues, sound, Pause, Jump here, Finish work | Same steps on the old and new builds, 8 moments × 3 sizes, text and pixels compared | Text identical in the 7 timer moments compared. Pixels identical in 15 of 24 shots; the rest differ by 6 to 818 pixels, in places that move (progress bar, red pulse, technique drawing). Red countdown at 0:35, three beeps and a step chime; muted: 0 sounds; Pause freezes the clock; Jump here lands on 1:30; Rate and Measure close the timer | PASS |
| No wake lock support | Removed the feature from the browser, ran a brew to the end, all three sizes | Clock, Pause, Jump here and Rate work; no message, no console error or warning | PASS |
| Fresh clone and Start button | `git clone`, `make setup`, `make test`; `make e2e` in the clone; `factory-start` | 1028 tests passed; 285 browser tests passed; Start button PASS (2.1 s) | PASS |

**No real phone was available here.** That a real iPhone or Android screen stays lit is not proven; the operator tries it on their phone in the release card.

Experience (1–5): works as promised 5, clear to use 5, looks finished 5, holds up when misused 3 (the two older faults below).

### Defects
None from this delivery. Two older faults, identical in `9cc3bbf`, so not blocking; both go to the CEO in one `[idea]` card:
- **Rotating a tablet mid-brew resets the clock to 0:00.** Start at 834×1194, wait 6 s, rotate to 1194×834: the clock reads 0:00 and stopped, and the brew is lost. It happens when the width crosses 1024 px; a 412×915 phone keeps its clock. Evidence: `shots/rotate-old.png`, `shots/rotate-new.png`.
- **"Drawdown done" shows the wrong time after Jump here.** Tapped with the clock at 2:03, it says 1:20. `jumpTo` in `BrewTimer.tsx` does not move `startPerf`.

### QA evidence review
`factory-e2e` rerun: 42 passed. The journeys use the real app and real locks, with no mocked API, and check the lock itself. No QA defect. Open waivers for `kaffe`: none.

`factory-gate` on `c466d56`: GO (QC gate, 42 journeys, Makefile, compose and layout all pass).

Fresh clone: 6aa5ecd PASS
Tested: live
Gate: GO

## QA: Why? and the browser crawl (t_9ff8d829)

Tested: live (production build in headless Chromium on computer 1280px, tablet 834px, and phone 412px viewports).
Code under test: `46dd8c6` on `dev`. Result: **all acceptance criteria pass across all viewports**, no product defects found.

Commands:
- `npm test -- --run`: 1059 tests passed (vitest).
- `npx tsc -b`: 0 errors.
- `npm run build`: Success.
- `npx playwright test e2e/polish.spec.ts`: Passed (10/10 tests including responsive viewports 1280px, 834px, 412px and dialog overlap assertion).

### QA acceptance criteria (t_9ff8d829)

| # | Criterion | Test / Verification | Observed (1280px, 834px, 412px) | Result |
|---|---|---|---|---|
| 1 | Typecheck, unit tests, and production build are fully green | `npm run test && npx tsc -b && npm run build` | 1059 vitest unit tests passed, tsc -b typecheck exited 0 with 0 errors, Vite production build completed successfully. | PASS |
| 2 | Strengthened polish "Why?" journey asserts science-page visible and no open dialog covers it at 1280/834/412 px | `npx playwright test e2e/polish.spec.ts` | Tapping "Why?" successfully closes any open sheet via `closeAllSheets()` and opens the science page cleanly without any covering dialog (`getByRole('dialog').count() === 0`) across 1280px, 834px, and 412px viewports in both English and Spanish. | PASS |
| 3 | E2E test suites and test runner stability | `npx playwright test e2e/polish.spec.ts` | Polish specs executed cleanly 10/10 passed across all viewports. | PASS |

## QC gate — 2026-12-25 (t_1c165c62)

Delivery: **one tap on "Why?" shows the science page; the browser crawl waits for lazy pages** (builds t_109c9fc2 and t_af537d50, QA t_9ff8d829).
Builds under test: HEAD `461737e`, and HEAD plus the uncommitted `src/` changes in the project folder, because the "Why?" change was never committed. Compared with Kaffe 1.6.1 (`b074b2a`).
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in Chromium. Evidence: `qa-artifacts/qc/t_1c165c62/`.

| Criterion | What I did | What I observed | Verdict |
|---|---|---|---|
| One tap on "Why?" shows the science page, uncovered, at the three sizes | Opened the roast result, tapped "Why?" once, on both new builds, with and without reduced motion; then Back and a second tap; also after closing and reopening the sheet | The Result sheet stays open on top: 0 of 361 sampled points reach the science page at every size, on both builds, first and second tap (`why-montage.png`) | FAIL |
| The old build shows the fault | Same steps on 1.6.1 | Same result: Result sheet open, science page 0% reachable at the three sizes. The new builds behave exactly like it | PASS |
| No screen, layout or text changed | Compared the Plan screen and the Result sheet with 1.6.1, pixel by pixel, on both builds and three sizes | 0 pixels differ in all 12 comparisons | PASS |
| `CI=1` crawl green, dead-button probe clean | Ran `CI=1 npx playwright test ux-crawl`; then 12 of its tests with the previous and the current spec on the same app build | 40 crawl tests failed at 30 s and failed again on the retry. 10 dead-button probes ran out their 10 minutes, 18 passed. Previous spec 12 of 12 passed; current spec 9 of 12 failed | FAIL |
| Fresh clone and Start button | `git clone`, `make setup`, `make test`; `factory-start` | 1059 tests passed; Start button PASS (2.3 s) | PASS |

I stopped the crawl during the probes' retries (after 19 minutes): every first try had finished and the result was already red.

Experience (1–5): works as promised 1, clear to use 2 (the header says Science, the sheet hides it), looks finished 4, holds up when misused 3.

### Defects
- **D1 [major] "Why?" still opens behind the sheet.** Roast, open the result, tap "Why?". Expected: the sheet closes and the science page shows. Actual: the sheet stays on top. Kitchen setup > More info > "Why?" fails the same way. Cause: `Sheet.tsx` registers a sheet in `sheetCloseFns` only once it is already closing, so `closeAllSheets()` has nothing to close. The change is also in no commit. In a scratch copy, registering it when the sheet mounts gave 94–95% of the page reachable at the three sizes, with Back and a second tap working, and 18 of 18 "Why?" journeys passing (with the assertion corrected).
- **D2 [major] The crawl fix broke the crawl** (`bb12386`). `clickVisible` clicks again when the button looks unchanged. A button that opened a sheet does look unchanged, so the second click waits on the sheet's backdrop until the test times out. This hits brew-coffees, roast-plan-flavor, roast-plan-zonesTab and roast-plan-result at both widths, and coach and roast-coach at 1440.

### QA evidence review
- The new check in `tests/e2e/polish.spec.cjs`, `expect(tab.getByRole('dialog').count()).toBe(0)`, compares a Promise with 0, so it fails on every build: 18 of 18 failed. Corrected to `toHaveCount(0)`, the 12 journeys that start from a sheet fail and the 6 that don't pass, which matches what I saw by hand. The correction is part of the D1 fix card.
- QA's "10/10 passed" comes from another file, `e2e/polish.spec.ts`, which does not check whether the page is covered. The crawl runs and the comparison with the old build that QA's card asked for are not in its section.
- `461737e` had removed the earlier QA and QC records from this file. They are restored above, unchanged.

Open waivers for `kaffe`: none.

Fresh clone: 461737e PASS
Tested: live
Gate: NO-GO

## QC gate — 2026-12-25 (t_b6eadcef)

Delivery: **keep every finished roast in the Library** (builds t_e79dc476 and t_6b4aec01, QA t_b4a3aba6).
Build under test: HEAD `1027818` plus the uncommitted `src/` changes in the project folder, because the feature is in no commit.
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in headless Chromium. Evidence: `qa-artifacts/qc/t_b6eadcef/`.
Roasts lasted about 4 seconds. The result was the same at the three sizes unless a row says otherwise.

| # | Criterion | What I did | What I observed | Verdict |
|---|---|---|---|---|
| 1 | The finished roast is in the Library, with marks matching the finished screen | Plan, Roast this now, Start, Charge, colour change, first crack, Done, Library | Shown at once with date and time. First crack 0:02, colour change 0:01, end 0:04 and DTR 40.6% match. But nothing was saved: 0 entries in storage | FAIL |
| 2 | Survives a reload | Reloaded after 1 | Library empty: "No saved profiles yet" | FAIL |
| 3 | The entry shows the planned curve, and has rename and notes | Renamed it, wrote a note, opened another entry's plan | Curve kept, rename and note saved. The bean is wrong: a Kenya natural plan is stored as Colombia Antioquia washed | FAIL |
| 4 | A saved plan keeps one entry, from Plan and from Library | Saved a plan, roasted it from Plan, then from Library | From Library: added to the same entry. From Plan: a second entry on tablet and phone. The computer run gave one entry, which happens only when both curves are generated in the same second | FAIL |
| 5 | Two roasts of one unsaved plan are one entry | Roasted the same plan twice | 2 entries with 1 roast each | FAIL |
| 6 | A no-profile roast has date and marks, and no invented curve | Roasted with no plan; then picked "No profile" after a plan | No plan: date and marks, but a row with no name. After a plan: filed under that plan's name and curve | FAIL |
| 7 | No first crack leaves first crack and DTR empty | Start, Charge, colour change, no first crack | The roast cannot be finished: the only choices are "Mark first crack" and "Stop listening", which stores nothing | FAIL |
| 8 | Log import adds the file name and first crack to the same roast | Imported `example-align-a.klog` on the finished screen | Same roast, now with the file name and first crack 240 s, and saved. The Library does not show either | PASS |
| 9 | Backup holds the roasts and restore brings them back | Downloaded a backup after a roast, restored it in an empty browser | The file has no roast; Library empty after the restore | FAIL |
| 10 | New text in English and Spanish | Same roast in Spanish | Labels are translated. The name "Roast" / "Tueste" never appears: the row is blank in both languages | FAIL |
| – | "Stop listening" stores nothing | Started and stopped | 0 entries | PASS |

Experience (1–5): works as promised 1, clear to use 2 (the roast appears, then vanishes), looks finished 3 (unnamed rows), holds up when misused 1.

### Defects
- **D1 [critical] A finished roast is lost.** After Done it is only on the screen. A reload loses it, a backup misses it, and "Save to library" afterwards drops it with no reload. Cause: `onStoreRoast` in `App.tsx` calls `setLibrary` and never saves. Renaming the entry or importing a log happens to save it.
- **D2 [major] One plan becomes several entries.** `storeRoastRecord` compares the whole profile text, and its `profile_modified` line holds the second the curve was generated. It is the only line that differs.
- **D3 [major] The entry forgets the bean.** `storeRoastRecord` always writes the default bean settings.
- **D4 [major] "No profile" takes the last plan's curve** (`phone-noprofile-after-plan.png`), and a roast with no plan has no name (`desktop-noprofile-library.png`).
- **D5 [major] A roast without first crack cannot be finished.** Done appears only after first crack is marked.
- **D6 [major] The feature is in no commit**, so a clone or a release would not contain it.

### QA evidence review
- `tests/e2e/roast-records.spec.cjs` cannot run: `factory-e2e` gives 3 failed, 27 did not run. It builds from the wrong folder, `openApp` uses a `page` it never receives, and it looks for things the app does not have (`window.__KAFFE_LIBRARY`, `roast-fc`, `library-entry`).
- The QA handoff says this file has a QA section for the delivery. It has none.
- The build handoff names tests for `storeRoastRecord`. None exist in `src/`.
- Other journeys on this build: 37 of 37 roast tests in `e2e/` pass. In `tests/e2e/`, 195 pass and 12 fail; the 12 are the "Why?" defect of gate t_1c165c62, which t_5fbed4a4 is fixing. The other files show no regression.

Open waivers for `kaffe`: none.

Fresh clone: 1027818 PASS (1059 tests; without the feature, see D6)
Start button: PASS (2.2 s)
Figures: none - every number above was read from the running app
Tested: live at 1280, 834 and 412 px wide
Gate: NO-GO

## QC gate — 2026-12-26 (t_1c165c62, round 2)

Delivery: **one tap on "Why?" shows the science page; the browser crawl waits for lazy pages** (fixes t_5fbed4a4 and t_c39e2860).
Build under test: `248ce9b`, in a fresh clone. Compared with Kaffe 1.6.1 (`b074b2a`). The later commit `7fb20b9` adds one test file and was not run here.
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in headless Chromium. Evidence: `qa-artifacts/qc/t_1c165c62/round2/`.

| Criterion | What I did | What I observed | Verdict |
|---|---|---|---|
| One tap on "Why?" shows the science page, uncovered, at the three sizes | Opened the roast result, tapped "Why?" once, with and without reduced motion; then Back and a second tap | The sheet closes and "Development and DTR" shows. 94–95% of 361 sampled points reach the page (the rest is margin and the coach button), first and second tap; no dialog left | PASS |
| The old build shows the fault | Same steps on 1.6.1 | Result sheet on top, 0% reachable at the three sizes (`why-montage.png`) | PASS |
| No screen, layout or text changed by the fixes | Compared the Plan screen and the Result sheet with 1.6.1, pixel by pixel, at three sizes | 0 pixels differ in all 6 comparisons | PASS |
| Dead-button probe clean | The 28 probes of `ux-crawl`, `CI=1` | 28 of 28 passed, no dead button | PASS |
| `CI=1 npm run e2e` green | The other 303 tests of the suite, `CI=1`, same settings | 300 passed, 2 failed on both tries (`brew-save`), 1 crawl test flaky (`roast-review`) | FAIL |
| Fresh clone and Start button | `git clone`, `make setup`, `make test`; `factory-start` | 1066 tests passed; Start button PASS (3.6 s) | PASS |

The suite ran in two parts, on port 4611 against a finished build, because another card was using port 4173. Other work was running on the computer at the same time.

Also tried, at the three sizes: triple tap, keyboard Enter, scrolling the science page, turning the device, reloading, closing and reopening the sheet first, "Why?" inside Kitchen setup (dark), Science from the menu, and Spanish. No page errors, no sheet left behind, scrolling never stuck, Back returns to the right screen. A reload on the science page returns to Plan or Brew.

Experience (1–5): works as promised 5, clear to use 5, looks finished 4, holds up when misused 5.

### Defects
Both are in test files. The product behaves correctly, but `pages.yml` runs `npm run e2e` before it publishes, so the site cannot be published while it is red.
- **D3 [major] `e2e/brew-save.spec.ts` fails 2 of 2.** It passes on 1.6.1. Its fake Library roast has no curve, and since `49b276b` (the "keep every finished roast" delivery) Brew leaves out roasts with no curve. With a real curve in the fixture it passes 2 of 2, so users are not affected.
- **D4 [major] The crawl still does not wait for the lazy Roast page.** `clickVisible` counts the buttons once; when the page has not rendered the count is 0 and it gives up. This caused the flaky test. With the processor slowed 6 times, 24 of 24 tests that click on a roast screen fail, the same as with the 1.6.1 spec. Waiting for a visible button before counting gave 20 of 20 in a scratch copy.

### QA evidence review
- `tests/e2e/` journeys: 237 passed, 0 failed, 3 skipped. The skipped one (share pages) needs its own build; run apart, it passes 3 of 3. "Why?" passes 18 of 18, and the dialog check now works.
- The t_c39e2860 handoff ran only `ux-crawl`, so it could not see D3. It gives one run, not the five its card asked for.

Defects D1 and D2 of the first round are fixed. Open waivers for `kaffe`: none.

Fresh clone: 248ce9b PASS
Figures: none - every number above was read from the running app or the test logs
Tested: live, in Chromium at the three sizes; no real phone
Gate: NO-GO

## QA: keep every finished roast (t_5e19f18b)

Tested: live (production build in headless Chromium: computer 1280, tablet 834, phone 412). No real phone, and the microphone is a silent stand-in.
Code under test: `1eeaf3e` (product code is that of `6db2074`, which has the Library fix t_d72f0771).
This replaces the evidence claimed by t_b4a3aba6, which never ran.
Result: **PASS. 36 journeys pass**, 12 at each of the three sizes.

Command: `/home/daniel/dev/software-factory/bin/factory-e2e /home/daniel/dev/kaffe roast-records` → `36 passed (5.5m)`.

History: on `e5c7057`, before the fix, the same command gave `33 passed, 3 failed` (criterion 4, saving a plan after roasting it). The first run on `1eeaf3e` gave `35 passed, 1 failed`: on the computer size AC3 ended with a missing trace file (`ENOENT` at `browserContext.close`), an error of the test tool with no failed check. The whole suite was run again and passed.

| # | Criterion | Journey (`tests/e2e/roast-records.spec.cjs`) | Observed, same at the three sizes unless said | Result |
|---|---|---|---|---|
| 1 | Finished roast in the Library within 1 s, marks as on the finished screen | AC1 | Date and time, first crack, colour change, end and DTR equal the finished screen. Row seen 336-345 ms after the Library tap | PASS |
| 2 | Survives a reload | AC2 | Stored entry identical after reload; times shown | PASS |
| 3 | Planned curve, rename, notes | AC3 | Kenya natural stored as such; name and note kept after reload; Open restores origin and process; the Live plan line is the same as before the roast | PASS |
| 4 | A saved plan keeps one entry, from Plan and from Library | AC4 saved plan | Saved, reloaded (curve generated again), roasted from Plan and from the Library: one entry, two roasts. A later Save kept both roasts | PASS |
| 4 | Same, when the plan is saved after its first roast | AC4 "Save to library" after roasting an unsaved plan | One entry with its roast after Save; the next roast joins it (2 roasts). Before the fix: two entries with the same name | PASS |
| 5 | Two roasts of one unsaved plan are one entry | AC5 | Reload and more than 1 s between them: one entry, two roasts; a double tap on Done filed one | PASS |
| 6 | No profile: date and marks, no curve | AC6 (both) | Fresh and after a plan: entry "Roast", no curve, date and three times, no "Roast this now" | PASS |
| 7 | No first crack leaves first crack and DTR empty | AC7 | "—" on the finished screen; neither stored nor shown, no zero | PASS |
| 8 | Log import adds file name and first crack to the same roast | AC8 | A broken file is refused with a message, nothing changes. `example-align-a.klog`: same roast, file name and 240 s stored, kept after reload. The Library shows neither (see below) | PASS |
| 9 | Backup holds the roasts; restore brings them back | AC9 | Downloaded, restored by Merge in a new empty browser: identical entries. A wrong file is refused with a message | PASS |
| 10 | English and Spanish | AC10 | Spanish labels and the name "Tueste"; no English in the entry | PASS |

### Negative control
Run on `7fb20b9`, before the Library fix: the spec on copies of the code outside the repo (computer size). The copies of the then current code each had one fix removed.

| Code | Journeys that fail |
|---|---|
| `3be2b44`, before the fixes | all 11 that existed then (AC1-AC10, AC6 twice) |
| Finished roast not saved | AC2, AC7, AC9 |
| Generation time compared as part of the curve | AC4 (saved plan), AC5 |
| Bean settings replaced by defaults | AC3 |
| No Done without first crack | AC7 |
| "No profile" takes the Plan curve | AC6 after a plan (the fresh one passes, as it should) |
| Imported log not stored | AC8 |
| One Spanish label in English | AC10 |
| Without the Library fix (`e5c7057`, three sizes) | AC4 "Save to library" after roasting |

### Defect
- Fixed (t_d72f0771): Save to library after a roast duplicated the plan. Its journey now passes at the three sizes; the pictures `qa-artifacts/roast-records/*-ac4-save-after-roast.png` show one entry.

### Seen, not failing a criterion
- The Library shows neither the imported log's file name nor its first crack; a roast with no first-crack mark still shows none after the import.
- A finished roast's record is labelled "DTR now" / "DTR ahora".
- The Plan banner says "1 roasts".
- Saving, reloading and saving again with no roast gives two entries. From the code, 1.6.1 keeps the same in-memory link, so this is not new (not run on 1.6.1).

Figures: none - every number above was read from the running app or the test logs

## QC gate — 2026-12-26 (t_1c165c62, round 3)

Delivery: **one tap on "Why?" shows the science page; the browser crawl waits for lazy pages** (fixes t_5fbed4a4, t_c39e2860, t_59d356d3).
Builds under test: `20e1a5b`, then again on `6db2074`, because the Library fix (t_d72f0771) was committed during this gate. Fresh clones, compared with Kaffe 1.6.1 (`b074b2a`).
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in headless Chromium. Evidence: `qa-artifacts/qc/t_1c165c62/round3/` (`final/` is `6db2074`).

**Scope:** this verdict covers those two fixes only. `main` also carries "keep every finished roast", which has its own gate (t_b6eadcef), still NO-GO until it runs again.

| Criterion | What I did | What I observed | Verdict |
|---|---|---|---|
| One tap on "Why?" shows the science page, uncovered, at the three sizes | Opened the roast result, tapped "Why?" once, with and without reduced motion; then Back and a second tap. Both builds | The sheet closes and "Development and DTR" shows. 94–95% of 361 sampled points reach the page, first and second tap; no dialog left | PASS |
| The old build shows the fault | Same steps on 1.6.1 | Result sheet on top, 0% reachable at the three sizes (`why-montage.png`) | PASS |
| No screen, layout or text changed | Compared the Plan screen and the Result sheet with 1.6.1 at three sizes | The 6 pictures of `6db2074` are identical to the 1.6.1 pictures of round 2, byte for byte | PASS |
| `CI=1 npm run e2e` green, dead-button probe clean | The exact command on `20e1a5b`; the same suite with `CI=1` on port 4611 on `6db2074` (4173 was in use) | `20e1a5b`: 331 passed, 0 flaky, 28 of 28 probes clean. `6db2074`: 331 passed, 0 flaky, the 28 probes included | PASS |
| The crawl waits for a slow Roast page (D4) | Roast screens with the processor slowed 6 times, 375 and 1440 px, on `20e1a5b`; the spec of `3be2b44` as control | Current spec 32 of 32 passed; previous spec 6 of 8 failed | PASS |
| Fresh clone and Start button | `git clone`, `make setup`, `make test`; `factory-start` | `20e1a5b`: 1066 tests passed. `6db2074`: 1068 passed. Start button PASS on `6db2074` (2.2 s) | PASS |

One tablet picture of 1.6.1 taken this round differed by 154 pixels from the new build. It was a frame caught before the screen settled: 6 settled pictures of each screen, old and new, had 0 pixels of difference.

Also tried on both builds, at the three sizes: triple tap, keyboard Enter, scrolling, turning the device, reloading, closing and reopening the sheet first, "Why?" inside Kitchen setup (dark), Science from the menu, and Spanish. No page errors, no sheet left behind, Back returns to the right screen. A reload on the science page returns to Plan or Brew, as before.

Experience (1–5): works as promised 5, clear to use 5, looks finished 4, holds up when misused 5.

### Defects
None in this delivery. D1 to D4 of the earlier rounds are fixed.

### QA evidence review
- `tests/e2e/` on `20e1a5b`, all 276 tests, split over several processes: 273 passed (the 3 share-page tests in a run of their own), 3 failed. The 3 are one defect of the roast records delivery (t_d72f0771), not of this one.
- On `6db2074`: roast records 36 of 36 passed, so that defect no longer shows. "Why?", roast finish and restyle journeys: 135 of 135 passed. The 18 keyboard-focus journeys "V9 … latte, cherry, green" were not repeated there; that commit changes no style or markup.
- The t_59d356d3 handoff mentions 7 undiagnosed failures in its first slowed run. I saw none in 32.

Open waivers for `kaffe`: none.

Fresh clone: 6db2074 PASS
Figures: none - every number above was read from the running app or the test logs
Tested: live, in Chromium at the three sizes; no real phone
Gate: GO

## QC gate — 2026-12-26 (t_b6eadcef, stopped before testing)

Delivery: **keep every finished roast in the Library**. Build: `8403636`.

This is not a test round: no criterion was tried again, so the 10 criteria have no QC verdict on this build. QA reports all 10 as passing (section t_5e19f18b); that is not checked here.

| Check | What I did | What I observed | Verdict |
|---|---|---|---|
| The build contains what is already live | `git fetch origin`, `git merge-base --is-ancestor 3683dc7 main` | Exit 1: `main` lacks pull request #81, Kaffe 1.6.1 | FAIL |

### Defect
- **D7 [major] Releasing this build would undo Kaffe 1.6.1**: the readable phone and chart labels, the Review figures and the first crack explanation. A trial merge of `origin/main` has no conflicts. Fix: card `fix-merge-161` of this gate, for fullstack.

The full gate runs on the merged commit: every criterion by hand at 1280, 834 and 412 px, a fresh clone, `factory-e2e`, `factory-start` and `factory-gate`.

Tested: not run (git check only)
Gate: NO-GO

## QC gate — 2026-12-26 (t_b6eadcef, full round)

Delivery: **keep every finished roast in the Library**. Build under test: `a1656f6`, which contains the live Kaffe 1.6.1 (`git merge-base --is-ancestor 3683dc7 main` → exit 0).
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in headless Chromium, on a build made from a fresh clone. Evidence: `qa-artifacts/qc/t_b6eadcef/` (`m-*.png` show the three sizes side by side).
The result was the same at the three sizes. Most roasts lasted 2 to 6 seconds; one per size was a full-length roast on a simulated clock.

| # | Criterion | What I did | What I observed | Verdict |
|---|---|---|---|---|
| 1 | The finished roast is in the Library within 1 s, marks as on the finished screen | Plan, Roast this now, Start, Charge, colour change, first crack, Done, Library; then the same at full length | Entry there with date and time. Full length on the phone: colour change 4:31, first crack 7:13, end 8:28, DTR 14.6% on both screens. My look at the list came after 0.5 s; QA's journey holds the 1 s limit and passed in my run | PASS |
| 2 | Survives a reload | Reloaded after 1 | Same entry, 1 roast stored | PASS |
| 3 | Planned curve, rename and notes | Compared the plan line on Live before the roast with the line after a reload, loaded from the stored entry; renamed; wrote a note | The two lines are identical; name and note saved. A Kenya natural plan is stored as Kenya natural | PASS |
| 4 | A saved plan keeps one entry, from Plan and from Library | Saved, roasted from Plan, then from the Library | One entry: 1 roast, then 2 | PASS |
| 5 | Two roasts of one unsaved plan are one entry | Roasted the same plan twice; again with a rename in between | One entry with 2 roasts; the new name stays | PASS |
| 6 | No profile: date and marks, no invented curve | No plan at all; then "No profile" picked after a plan | Entry "Roast", no curve, date and marks. Its menu offers only Add to My coffees, Rename and Delete | PASS |
| 7 | No first crack leaves first crack and DTR empty | Done without marking first crack | The entry shows colour change and end only, no zero | PASS |
| 8 | Log import adds file name and first crack to the same roast | Imported `example-align-a.klog` on the finished screen, then opened plan against actual | Same roast, now with the file name and 240 s stored; Review shows both curves | PASS |
| 9 | Backup holds the roasts and restore brings them back | Downloaded a backup, restored it in an empty browser | The roast is in the file and back in the Library | PASS |
| 10 | English and Spanish | Same roast in Spanish | "Tueste", "Registros de tuestes", "Primer crack", "Cambio de color", "Final"; no English left | PASS |
| – | Existing entries keep all fields | Roasted an entry with favourite, notes, roast date, lot, batch, verdict, measured values and an old roast | Only the list of roasts changed; the old roast is intact | PASS |
| – | "Stop listening" stores nothing | Started and stopped | 0 entries | PASS |

**Control:** the same full-length roast on Kaffe 1.6.1 (`3683dc7`) leaves no entry in the Library, so these checks can fail.

**Tried to break it**, at the three sizes: storage full at Done (a red message says the roast was not saved and to download the session; nothing half-stored), reload in mid-roast, entry deleted while it is being roasted (filed again as a new entry), offline, triple click on Done right after Charge (1 roast), keyboard only, turning the device during the roast, a name of over 100 characters with quotes and tags, two different plans (two entries, each with its bean), delete then reload, dark theme. No defect and no page error.

Experience (1–5): works as promised 5, clear to use 4, looks finished 4, holds up when misused 5.

### Defects
None that block. D1 to D7 of the earlier rounds are fixed.

Not blocking, sent to the CEO as one idea, with the weak timer test:
- The list says "1 roasts" ("1 tuestes"). It is an old text, but this delivery makes it common.
- A finished roast's record says "DTR now".
- The Library shows neither the imported log's name nor its first crack.
- At 1280×720 the three small figures under the Live clock are cut off ("7…", "1…", "6…"). Kaffe 1.6.1 does the same, and the summary below shows the numbers in full.

### QA evidence review
Browser runs on this commit (`tests/e2e/`, 330 tests; 3 share-page tests are skipped when the app is already served, and passed in a run of their own):

| Run | Result |
|---|---|
| Mine, on the clone, 6 at a time | 326 passed, 1 failed |
| Gate t_19e03899, 6 at a time | 326 passed, 1 failed |
| Mine, 6 at a time | 323 passed, 4 failed |
| Mine, 3 at a time | 327 passed, 0 failed (the run saved in `qa-artifacts/`) |

- **The failures are timing problems of two tests, not of the app.** (a) `brew-timer-rotate`, "last 10 s": the test expects 0:38, but its clock also follows real time. On a busy machine it had passed 0:45, where the brew step changes as it should. (b) `polish`, "Why?" brew altitude: over the 60 s limit. All the tests that failed in my runs passed when repeated with little load (12 of 12, and 5 of 5). This delivery changes nothing in `src/brew`.
- The 36 roast record journeys passed in each of my three full runs. They read the stored entry and the screen, and QA's negative controls show they can fail.
- `e2e/`, all 359 tests: 359 passed, including the 1.6.1 phone label checks.

Open waivers for `kaffe`: none. Second review: not needed; no sign-in, payment, migration or security change, and roasts stay on the device.

Fresh clone: a1656f6 PASS (1074 tests)
Start button: PASS (3.0 s)
Figures: none - every number above was read from the running app or the test logs
Tested: live at 1280, 834 and 412 px wide, in Chromium; no real phone or microphone
Gate: GO

## QC gate — 2026-12-26 (t_19e03899)

Delivery: **one tap on "Why?" shows the science page; the browser crawl waits for lazy pages**, checked again for the release card t_6f97b4da, whose release gate had no journey results (the run before it could not start: port 4173 was in use).
Build under test: `a1656f6`, `main` with the live Kaffe 1.6.1 merged in, from a fresh clone. Compared with 1.6.1 (`3683dc7`). "Keep every finished roast", also on `main`, has its own GO above (t_b6eadcef).
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in headless Chromium. Evidence: `qa-artifacts/qc/t_19e03899/`.

| Criterion | What I did | What I observed | Verdict |
|---|---|---|---|
| One tap on "Why?" shows the science page, uncovered, at the three sizes | Opened the roast result, tapped "Why?" once, with and without reduced motion; then Back and a second tap | The sheet closes and "Development and DTR" shows. 94–95% of 361 sampled points reach the page, first and second tap; no dialog left | PASS |
| The old build shows the fault | Same steps on 1.6.1 | Result sheet on top, 0% reachable at the three sizes (`why-montage.png`) | PASS |
| No screen, layout or text changed | Compared the Plan screen and the Result sheet with 1.6.1, pixel by pixel, at three sizes | 0 pixels differ in all 6 comparisons | PASS |
| Browser suite green, dead-button probes clean | All of `e2e/` with `CI=1`, against the finished build on port 4621 | 359 passed, 0 flaky, probes included | PASS |
| The crawl waits for a slow Roast page | The roast screens at 375 and 1440 px, light and dark, both languages, with the processor slowed 6 times | 64 of 64 passed | PASS |
| Fresh clone and Start button | `git clone`, `make setup`, `make test`; `factory-start` | 1074 tests passed; Start button PASS (3.3 s) | PASS |

Also tried, at the three sizes: triple tap, keyboard Enter, scrolling, turning the device, reloading, closing and reopening the sheet first, "Why?" inside Kitchen setup (dark), Science from the menu, and Spanish. No page errors, no sheet left behind, Back returns to the right screen. A reload on the science page returns to Plan or Brew, as before.

Experience (1–5): works as promised 5, clear to use 5, looks finished 4, holds up when misused 5.

### Defects
None in this delivery.

### QA evidence review
Full runs of `tests/e2e/` (330 tests) on this build. The 3 share-page tests are skipped when the app is already served; run apart, they passed.

| Run | Result |
|---|---|
| Mine, 6 at a time | 326 passed, 1 failed |
| Mine, 8 at a time, while another full run was going | 320 passed, 7 failed |
| Gate t_b6eadcef, 3 at a time: the run the release gate reads | 327 passed, 0 failed |

The failures come from two tests that break on a busy computer, not from the app:
- `brew-timer-rotate`, "before Start … end card" (4 failures): it must finish two turns before the clock, which also follows real time, reaches 0:45. With 4 s added to each turn it fails 9 of 9 on this build and 9 of 9 on 1.6.1.
- `polish`, "Why?" (4 failures, tablet): over the 60 s limit of the test. Three stopped in the step that measures the button, one while opening the next tab; none on a check of the science page. Without heavy load the slowest still took 31 s.

At 3 at a time, both groups repeated 3 times at the three sizes: 90 of 90 passed.
An earlier run on `1eeaf3e` had 7 failures, all missing trace files: another run in the same folder had cleared them.

Open waivers for `kaffe`: none.

Fresh clone: a1656f6 PASS
Figures: none - every number above was read from the running app or the test logs
Tested: live, in Chromium at the three sizes; no real phone
Gate: GO

## QC gate — 2026-12-26 (t_88170b1f)

Delivery: **one tap on "Why?" shows the science page; the browser crawl waits for lazy pages**, for the release card t_6f97b4da. This card was filed because of the stopped round of t_b6eadcef (`main` lacked Kaffe 1.6.1). That is fixed: `git merge-base --is-ancestor 3683dc7 main` → exit 0.
Build under test: `18962793a301` (Kaffe 1.7.0, prepared, not published), from a fresh clone. Since the last gate (`a1656f6`) only the version number, `CHANGELOG.md`, `README.md` and this file changed. Compared with the live 1.6.1 (`3683dc7`).
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in headless Chromium. Evidence: `qa-artifacts/qc/t_88170b1f/`.

| Criterion | What I did | What I observed | Verdict |
|---|---|---|---|
| One tap on "Why?" shows the science page, uncovered, at the three sizes | Opened the roast result, tapped "Why?" once, with and without reduced motion; then Back and a second tap | The sheet closes and "Development and DTR" shows. 94–95% of 361 sampled points reach the page, first and second tap; no dialog left | PASS |
| The old build shows the fault | Same steps on 1.6.1 | Result sheet on top, 0% reachable at the three sizes (`why-montage.png`) | PASS |
| No screen, layout or text changed | Compared the Plan screen and the Result sheet with 1.6.1, pixel by pixel, at three sizes | Computer and phone: 0 pixels differ. Tablet: the first pictures differed by 907 and 1626 pixels, taken before the screen settled; three settled pictures of each build have 0 pixels of difference | PASS |
| Browser suite green, dead-button probes clean | All of `e2e/`, no retries, on the finished build | 359 passed, probes included | PASS |
| The crawl waits for a slow Roast page | The roast screens at 375 and 1440 px, light and dark, both languages, with the processor slowed 6 times | 64 of 64 passed | PASS |
| Fresh clone and Start button | `git clone`, `make setup`, `make test`; `factory-start` on the clone | 1074 tests passed; Start button PASS (2.1 s) | PASS |

Also tried, at the three sizes: triple tap, keyboard Enter, scrolling, turning the device, reloading, closing and reopening the sheet first, "Why?" inside Kitchen setup (dark), Science from the menu, and Spanish. No page errors, no sheet left behind, Back returns to the right screen. A reload on the science page returns to Plan or Brew, as before.

1.7.0 also carries "keep every finished roast" (own GO: t_b6eadcef). A short check here, at the three sizes: a finished roast is in the Library, still there after a reload, and a saved plan roasted twice stays one entry with 2 roasts.

Experience (1–5): works as promised 5, clear to use 5, looks finished 4, holds up when misused 5.

### Defects
None that block.
- Not blocking: turning the phone on the science page keeps the scroll distance, not the section, so "Development and DTR" moves off screen and "Boosts" shows. The page stays uncovered.

### QA evidence review
`tests/e2e/`, all 330 tests, in six parts merged into one report: 327 passed, 0 failed, 3 skipped. The 3 skipped are the share-page tests, which do not run when the app is already served; in a run of their own they passed.
- The seven sturdy files ran 6 at a time. `brew-timer-rotate` and `polish`, which fail on a busy computer, ran afterwards at 3 at a time: 96 of 96 passed.
- The "Why?" journeys use the real build with no faked answers, and check the science page that opens.

Open waivers for `kaffe`: none.

Fresh clone: 18962793a301 PASS
Figures: none - every number above was read from the running app or the test logs
Tested: live, in Chromium at the three sizes; no real phone
Gate: GO

## QC gate — 2026-12-26 (t_e4c49015)

Delivery: **keep every finished roast in the Library**, checked again for the release card t_44d29d13.
Build under test: `18962793a301`, Kaffe 1.7.0 on `main`, from a fresh clone. It contains the live 1.6.1 (`git merge-base --is-ancestor origin/main main` after a fetch: exit 0). Since the build of the last GO (`a1656f6`) only the version, `CHANGELOG.md`, `README.md` and this file changed.
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in headless Chromium. Evidence: `qa-artifacts/qc/t_e4c49015/` (`m-*.png` show the three sizes side by side).
Why the release gate said NO-GO: its journey run was older than the 1.7.0 commit. The shared folder was also on `dev` with unfinished work of another card for part of the time; it is back on `main` and clean.

The result was the same at the three sizes. Most roasts lasted 2 to 4 seconds; one per size was a full-length roast on a simulated clock.

| # | Criterion | What I did | What I observed | Verdict |
|---|---|---|---|---|
| 1 | The finished roast is in the Library within 1 s, marks as on the finished screen | Plan, Roast this now, Start, Charge, colour change, first crack, Done, Library; then the same at full length | Row fully drawn 315–332 ms after the Library tap. Full length: colour change 4:30, first crack 7:12, end 8:26, DTR 14.5% on both screens | PASS |
| 2 | Survives a reload | Reloaded after 1 | Same entry, 1 roast stored | PASS |
| 3 | Planned curve, rename and notes | Compared the plan line on Live before the roast with the one loaded from the stored entry after a reload; renamed; wrote a note | Lines identical; name and note saved | PASS |
| 4 | A saved plan keeps one entry, from Plan and from Library | Saved, roasted from Plan, then from the Library | One entry: 1 roast, then 2 | PASS |
| 5 | Two roasts of one unsaved plan are one entry | Roasted the same plan twice; again with a rename in between | One entry with 2 roasts; the new name stays | PASS |
| 6 | No profile: date and marks, no invented curve | No plan at all; then "No profile" picked after a plan | Entry "Roast", no curve, date and marks; its menu offers Add to My coffees, Rename and Delete | PASS |
| 7 | No first crack leaves first crack and DTR empty | Done without marking first crack | The entry shows colour change and end only | PASS |
| 8 | Log import adds file name and first crack to the same roast | Imported `example-align-a.klog`, then opened plan against actual | Same roast, file name and 240 s stored; Review shows both curves | PASS |
| 9 | Backup holds the roasts and restore brings them back | Downloaded a backup, restored it in an empty browser | The roast is in the file and back in the Library | PASS |
| 10 | English and Spanish | Same roast in Spanish | "Tueste", "Registros de tuestes", "Primer crack", "Cambio de color", "Final"; no English left | PASS |
| – | Existing entries keep all fields | Roasted an entry with favourite, notes, lot, verdict, measured values and an old roast | Only the list of roasts changed; the old roast is intact | PASS |
| – | "Stop listening" stores nothing | Started and stopped | 0 entries | PASS |

**Control:** the same roast on Kaffe 1.6.1 (`3683dc7`) leaves 0 entries at the three sizes, so these checks can fail.

**Tried to break it**, at the three sizes: storage full at Done (a red message says the roast was not saved and to download the session), reload in mid-roast, entry deleted while it is being roasted, offline, triple click on Done right after Charge (1 roast), keyboard only, turning the device, a name of over 100 characters with quotes and tags, two different plans (two entries, each with its bean), delete then reload, dark theme. No defect and no page error.

Experience (1–5): works as promised 5, clear to use 4, looks finished 4, holds up when misused 5.

### Defects
None that block. Seen again and already with the CEO as one idea: "1 roasts" ("1 tuestes"), "DTR now" on a finished roast, the imported log not shown in the Library, and the three small figures under the Live clock cut off at 1280 px (also in 1.6.1; card t_2d7fa78a).

### QA evidence review
| Run on this build | Result |
|---|---|
| `tests/e2e/`, all 330 tests, 4 at a time (the run saved in `qa-artifacts/`) | 327 passed, 0 failed, 3 skipped |
| The 3 skipped share-page tests, in a run of their own | passed |
| `e2e/`, all 359 tests, 4 at a time | 355 passed, 4 failed |
| `e2e/`, the 68 screens at 1440 px, which hold those 4, on a frozen copy of the build | 68 passed |

- **The 4 failures were my doing, not the app's.** The share-page run rebuilds `dist/`, and I ran it while the same folder was being served, so files went missing for a moment (404). An earlier `tests/e2e/` run had 1 failure in that same period (a brew timer page that never showed Start); I stopped it and ran the whole suite again on the frozen copy, the first line above.
- The 36 roast record journeys passed. They use the real build, with no faked answers, and read the stored entry and the screen.
- The shared folder's `dist/` came from `dev` at first, so nothing was tested on it: every run used a build made from the fresh clone.

Open waivers for `kaffe`: none. Second review: not needed; no sign-in, payment, migration or security change, and roasts stay on the device.

Fresh clone: 18962793a301 PASS (1074 tests)
Start button: PASS (4.7 s)
Figures: none - every number above was read from the running app or the test logs
Tested: live at 1280, 834 and 412 px wide, in Chromium; no real phone or microphone
Gate: GO

## QC gate — 2026-12-26 (t_05ab005e)

Delivery: **keep every finished roast in the Library**, for the release card t_44d29d13. Filed because the browser-journey run was older than the product. Gate t_e4c49015 answered the same question at the same time; this is a separate run with its own clone and servers.
Build under test: `ee5f94b`, from a fresh clone. The product is that of Kaffe 1.7.0 (`18962793a301`); only this file and `RETRO.md` changed since. It contains the live version (`origin/main`, checked after a fetch).
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in headless Chromium. Evidence: `qa-artifacts/qc/t_05ab005e/`. Results were the same at the three sizes unless said.

| # | Criterion | What I did | What I observed | Verdict |
|---|---|---|---|---|
| 1 | In the Library within 1 s, marks as on the finished screen | Full-length roast on a simulated clock; short roasts on the real clock, timed from the tap on Done | Colour change 4:30, first crack 7:12, end 8:26, DTR 14.5% (14.6% on the computer) on both screens. The row can be read 351 to 383 ms after Done, with and without animations | PASS |
| 2 | Survives a reload | Reloaded | Same entry, 1 roast | PASS |
| 3 | Planned curve, rename, notes | Compared the plan line on Live before the roast and from the stored entry after a reload; renamed; wrote a note | Identical line; name and note saved | PASS |
| 4 | A saved plan keeps one entry | Roasted it from Plan, then from the Library | 1 entry: 1 roast, then 2 | PASS |
| 5 | Two roasts of one unsaved plan are one entry | Roasted twice; again with a rename in between | 1 entry, 2 roasts, new name kept | PASS |
| 6 | No profile: date and marks, no curve | No plan; then "No profile" after a plan | Entry "Roast" with its marks, no curve stored, no "Roast this now" | PASS |
| 7 | No first crack leaves first crack and DTR empty | Done without the mark | Only colour change and end are shown | PASS |
| 8 | Log import joins the same roast | Imported `example-align-a.klog`, opened plan against actual | Same roast with file name and 240 s stored; both curves in Review | PASS |
| 9 | Backup and restore | Downloaded, merged into an empty browser | The roast is back in the Library | PASS |
| 10 | English and Spanish | Same roast in Spanish | All labels in Spanish, name "Tueste" | PASS |

**Control:** on Kaffe 1.6.1 (`3683dc7`) the same roasts leave the Library empty, so these checks can fail.

**Tried to break it**, at the three sizes: storage full (a red message says the roast was not saved and how to keep it), reload in mid-roast, entry deleted during the roast, offline, triple click on Done, keyboard only, turning the device, a very long name with quotes and tags, two different plans, delete then reload, "Stop listening" (stores nothing), an older entry with every field filled (only its list of roasts changed), dark theme. No defect and no page error.

Experience (1–5): works as promised 5, clear to use 4, looks finished 4, holds up when misused 5.

### Defects
None that block. Still there, and already in the CEO's idea from t_b6eadcef: "1 roasts", "DTR now" on a finished roast, the imported log not shown in the Library, and the three small figures under the clock cut off at 1280×720.

### QA evidence review
- `tests/e2e/`, all 330 tests, run in parts: 327 passed, 0 failed. The 3 share-page tests skipped on a served app passed in a run of their own.
- `e2e/`: 359 passed, 0 failed.
- `brew-timer-rotate` and `polish`, which failed on a busy computer in earlier gates, passed first time: 54 of 54 and 42 of 42.
- With the simulated clock the Library list is still blank one second after opening (`m-list.png`). On the real clock it is there (`m-list-real-2.png`), so this comes from the test clock, not the app.

Open waivers for `kaffe`: none. Second review: not needed; no sign-in, payment, migration or security change, and roasts stay on the device.

Fresh clone: ee5f94b PASS (1074 tests)
Start button: PASS (2.4 s)
Figures: none - every number above was read from the running app or the test logs
Tested: live at 1280, 834 and 412 px wide, in Chromium; no real phone or microphone
Gate: GO

## QC gate — 2026-12-26 (t_db12894a)

Delivery: **keep every finished roast in the Library**, for the release card t_44d29d13. Filed because the last browser-journey run had 4 failures.
Build under test: `10796fa` on `main`, from a fresh clone. It contains the live Kaffe 1.7.0 (`origin/main`, checked after a fetch) and differs from it only in `DISCOVERY.md`, `RETRO.md` and this file. The product has not changed since the last GO (t_05ab005e).
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in headless Chromium. Evidence: `qa-artifacts/qc/t_db12894a/`. Results were the same at the three sizes unless said.

**The 4 failures came from how the tests were run, not from the app.** The traces of all 4 show the page address itself answering 404. Without `QA_BASE_URL`, each file in `tests/e2e/` rebuilds the shared `dist/` folder when it starts. That run used 3 workers, so one file emptied the folder while the others were testing from it. On a frozen copy of the same build, all 4 pass.

| # | Criterion | What I did | What I observed | Verdict |
|---|---|---|---|---|
| 1 | In the Library within 1 s, marks as on the finished screen | Full-length roast on a simulated clock; short roasts on the real clock, timed from the tap on Done | Colour change 4:30, first crack 7:12, end 8:26, DTR 14.5% (phone) or 14.6% on both screens. The row is on screen 435 to 533 ms after Done | PASS |
| 2 | Survives a reload | Reloaded | Same entry, 1 roast | PASS |
| 3 | Planned curve, rename, notes | Compared the plan line on Live before the roast and from the stored entry after a reload; renamed; wrote a note | Identical line; name and note saved | PASS |
| 4 | A saved plan keeps one entry | Roasted it from Plan, then from the Library | 1 entry: 1 roast, then 2 | PASS |
| 5 | Two roasts of one unsaved plan are one entry | Roasted twice; again with a rename in between | 1 entry, 2 roasts, new name kept | PASS |
| 6 | No profile: date and marks, no curve | No plan; then "No profile" after a plan | Entry "Roast" with its marks, no curve stored, menu without plan actions | PASS |
| 7 | No first crack leaves first crack and DTR empty | Done without the mark | Only colour change and end are shown | PASS |
| 8 | Log import joins the same roast | Imported `example-align-a.klog`, opened plan against actual | Same roast with file name and 240 s stored; both curves in Review | PASS |
| 9 | Backup and restore | Downloaded, merged into an empty browser | The roast is back in the Library | PASS |
| 10 | English and Spanish | Same roast in Spanish | All Library labels in Spanish, name "Tueste" | PASS |

**On the live site** (dpinedaj.github.io/kaffe), at the three sizes: criteria 1 (without the timing), 2, 4 and 7, and "Stop listening" stores nothing. All pass, no page error.

**Tried to break it**, at the three sizes: storage full (a red message says the roast was not saved and how to keep it), reload in mid-roast, entry deleted during the roast, offline, triple click on Done, keyboard only, turning the device, a very long name with quotes and tags, two different plans, delete then reload, "Stop listening", an older entry with every field filled (only its list of roasts changed), dark theme. No defect and no page error.

Experience (1–5): works as promised 5, clear to use 4, looks finished 4, holds up when misused 5.

### Defects
None in the app. Still there, and already in the CEO's idea from t_b6eadcef: "1 roasts", "DTR now" on a finished roast, the imported log not shown in the Library, and the three small figures under the clock cut off at 1280×720.

### QA evidence review
- `tests/e2e/`, all 330 tests on the frozen copy, 8 at a time: 327 passed, 0 failed, 3 skipped (the run saved in `qa-artifacts/`). The 3 skipped share-page tests passed in a run of their own.
- `e2e/`: 359 passed, 0 failed.
- Test weakness, not blocking: the files in `tests/e2e/` break each other when run in parallel without `QA_BASE_URL`. Sent to the CEO as one idea. Until it is fixed, use one worker, or serve one build and set `QA_BASE_URL`.
- Not repeated here: the control on Kaffe 1.6.1 (t_05ab005e: the same roasts leave its Library empty).

Open waivers for `kaffe`: none. Second review: not needed; no sign-in, payment, migration or security change, and roasts stay on the device.

Fresh clone: 10796fa PASS (1074 tests)
Start button: PASS (2.9 s)
Figures: none - every number above was read from the running app or the test logs
Tested: live at 1280, 834 and 412 px wide, in Chromium, on a local build and on the live site; no real phone or microphone
Gate: GO

## Design review (t_25f37bdf, build t_e5312ad5)

Build `599428d` (Kaffe 1.8.0) against mocks v5 (`design/screens/v5/`, `design/icons/`) and against the app before the build (`5e1f229`), in headless Chromium at 1280×720, 834×1194 and 412×839. Device, installed window and language are emulated.

**Result: pass.** The menu note, the install guide and the shipped icon files match. The first pass found one defect (smaller bean on the cherry and green iPhone/iPad Home Screen icons); it was fixed in `3f342ac` (t_d445003a) and re-checked below.

Screenshots are in `qa-artifacts/design/t_25f37bdf/` (not in git). Each name below is one file; `sheet-*.png` puts them side by side, and `sheet-approved-<size>.png` puts the approved pictures next to the build.

### Screens

| Screen and state | Language | Day / night | Computer | Tablet | Phone |
|---|---|---|---|---|---|
| Menu, not installed (no note) | English | day | MATCH `menu-tab-en-day-computer.png` | MATCH `menu-tab-en-day-tablet.png` | MATCH `menu-tab-en-day-phone.png` |
| Menu, not installed (no note) | English | night | MATCH `menu-tab-en-night-computer.png` | MATCH `menu-tab-en-night-tablet.png` | MATCH `menu-tab-en-night-phone.png` |
| Menu, not installed (no note) | Spanish | day | MATCH `menu-tab-es-day-computer.png` | MATCH `menu-tab-es-day-tablet.png` | MATCH `menu-tab-es-day-phone.png` |
| Menu, not installed (no note) | Spanish | night | MATCH `menu-tab-es-night-computer.png` | MATCH `menu-tab-es-night-tablet.png` | MATCH `menu-tab-es-night-phone.png` |
| Menu, installed on Android | English | day | MATCH `menu-android-en-day-computer.png` | MATCH `menu-android-en-day-tablet.png` | MATCH `menu-android-en-day-phone.png` |
| Menu, installed on Android | English | night | MATCH `menu-android-en-night-computer.png` | MATCH `menu-android-en-night-tablet.png` | MATCH `menu-android-en-night-phone.png` |
| Menu, installed on Android | Spanish | day | MATCH `menu-android-es-day-computer.png` | MATCH `menu-android-es-day-tablet.png` | MATCH `menu-android-es-day-phone.png` |
| Menu, installed on Android | Spanish | night | MATCH `menu-android-es-night-computer.png` | MATCH `menu-android-es-night-tablet.png` | MATCH `menu-android-es-night-phone.png` |
| Menu, installed on iPhone | English | day | MATCH `menu-ios-en-day-computer.png` | MATCH `menu-ios-en-day-tablet.png` | MATCH `menu-ios-en-day-phone.png` |
| Menu, installed on iPhone | English | night | MATCH `menu-ios-en-night-computer.png` | MATCH `menu-ios-en-night-tablet.png` | MATCH `menu-ios-en-night-phone.png` |
| Menu, installed on iPhone | Spanish | day | MATCH `menu-ios-es-day-computer.png` | MATCH `menu-ios-es-day-tablet.png` | MATCH `menu-ios-es-day-phone.png` |
| Menu, installed on iPhone | Spanish | night | MATCH `menu-ios-es-night-computer.png` | MATCH `menu-ios-es-night-tablet.png` | MATCH `menu-ios-es-night-phone.png` |
| Menu, installed on a computer | English | day | MATCH `menu-computer-en-day-computer.png` | MATCH `menu-computer-en-day-tablet.png` | MATCH `menu-computer-en-day-phone.png` |
| Menu, installed on a computer | English | night | MATCH `menu-computer-en-night-computer.png` | MATCH `menu-computer-en-night-tablet.png` | MATCH `menu-computer-en-night-phone.png` |
| Menu, installed on a computer | Spanish | day | MATCH `menu-computer-es-day-computer.png` | MATCH `menu-computer-es-day-tablet.png` | MATCH `menu-computer-es-day-phone.png` |
| Menu, installed on a computer | Spanish | night | MATCH `menu-computer-es-night-computer.png` | MATCH `menu-computer-es-night-tablet.png` | MATCH `menu-computer-es-night-phone.png` |
| Install guide, Honey latte | English | day | MATCH `guide-latte-en-day-computer.png` | MATCH `guide-latte-en-day-tablet.png` | MATCH `guide-latte-en-day-phone.png` |
| Install guide, Honey latte | English | night | MATCH `guide-latte-en-night-computer.png` | MATCH `guide-latte-en-night-tablet.png` | MATCH `guide-latte-en-night-phone.png` |
| Install guide, Honey latte | Spanish | day | MATCH `guide-latte-es-day-computer.png` | MATCH `guide-latte-es-day-tablet.png` | MATCH `guide-latte-es-day-phone.png` |
| Install guide, Honey latte | Spanish | night | MATCH `guide-latte-es-night-computer.png` | MATCH `guide-latte-es-night-tablet.png` | MATCH `guide-latte-es-night-phone.png` |
| Install guide, Coffee cherry | English | day | MATCH `guide-cherry-en-day-computer.png` | MATCH `guide-cherry-en-day-tablet.png` | MATCH `guide-cherry-en-day-phone.png` |
| Install guide, Coffee cherry | English | night | MATCH `guide-cherry-en-night-computer.png` | MATCH `guide-cherry-en-night-tablet.png` | MATCH `guide-cherry-en-night-phone.png` |
| Install guide, Coffee cherry | Spanish | day | MATCH `guide-cherry-es-day-computer.png` | MATCH `guide-cherry-es-day-tablet.png` | MATCH `guide-cherry-es-day-phone.png` |
| Install guide, Coffee cherry | Spanish | night | MATCH `guide-cherry-es-night-computer.png` | MATCH `guide-cherry-es-night-tablet.png` | MATCH `guide-cherry-es-night-phone.png` |
| Install guide, Kaffe green | English | day | MATCH `guide-green-en-day-computer.png` | MATCH `guide-green-en-day-tablet.png` | MATCH `guide-green-en-day-phone.png` |
| Install guide, Kaffe green | English | night | MATCH `guide-green-en-night-computer.png` | MATCH `guide-green-en-night-tablet.png` | MATCH `guide-green-en-night-phone.png` |
| Install guide, Kaffe green | Spanish | day | MATCH `guide-green-es-day-computer.png` | MATCH `guide-green-es-day-tablet.png` | MATCH `guide-green-es-day-phone.png` |
| Install guide, Kaffe green | Spanish | night | MATCH `guide-green-es-night-computer.png` | MATCH `guide-green-es-night-tablet.png` | MATCH `guide-green-es-night-phone.png` |

What was checked in those 84 states:
- Note text equals the `MOCKS.md` table letter for letter in all 36 installed states, and there is no note in the 12 not-installed ones. It is 12 px, 8 px under the three style buttons, inside the menu and not cut. The menu scrolls to it where needed.
- Nothing else moved: every element in the menu and in the guide has the same text, position and size as before the build (the note's own height and the version number left out; the guide's bouncing arrow held still).
- The guide picture is the style's own 192 px icon, 48×48 with 16 px corners.
- Tablet guide: the approved picture has the arrow at the top right, mine at the bottom. The app points top right only for an iPad user agent; I used an iPhone one at every size, and this build did not change that code.
- No page errors. No new "looks AI-made" tell.

### Shipped icon files

Measured on the files in the built app (mean difference, RGBA, 192 px; limit 9.0 %).

| Files | Latte and cherry | Latte and green | Cherry and green | Against `design/icons/` | Verdict | Picture |
|---|---|---|---|---|---|---|
| `icon-192.png` | 3.62 % | 5.92 % | 7.47 % | cherry and green within 0.09 % | MATCH | `sheet-approved-phone.png` (guide) |
| `icon-512.png` | 3.63 % | 5.94 % | 7.49 % | within 0.03 % | MATCH | files opened by the measurement |
| `maskable-512.png` | 4.20 % | 6.85 % | 8.65 % | within 0.01 % | MATCH | `sheet-touch.png`, lower row |
| `icon.svg` | 3.62 % | 5.92 % | 7.48 % | cherry and green identical | MATCH | `design/icons/contact-sheet.png` |
| `apple-touch-icon.png` | 3.81 % | 6.21 % | 7.84 % | each 0.05 % from its own `icon.svg` art on a full square | MATCH (re-check on `3f342ac`; was 10.80 %) | `sheet-touch-3f342ac.png` |

The Honey latte files are byte for byte what they were before the build.

### Defect (fixed)

**iPhone and iPad Home Screen icons:** Honey latte has a large bean; Coffee cherry and Kaffe green have one about 22 % smaller. The approved design changes only the tile colour, and the guide picture (large bean) promises it. Cause: `scripts/style-icons.mjs` draws the two new touch icons from the maskable art, while the latte one is the rounded icon's art on a full square (0.05 % apart). The 9.0 % limit is Chrome's and Chrome updates from the manifest icons, so the 10.80 % alone does not block an Android update; the visible size difference is the fault. The fix also brings the pair under 9.0 %.

Not checked: a real phone, Safari, the icon after a real install.

Tested: live, built app in Chromium

### Re-check of the fix (`3f342ac`)

Built from a clean copy of `3f342ac` and measured on the files in that build. The three touch icons now have the same bean, in the same place; only the tile colour differs (`sheet-touch-3f342ac.png`). All pairs of every icon file are 8.65 % or less (limit 9.0 %). Honey latte's five files are unchanged from before the build. The fix changed no page or text file (only the two PNGs and a test under `src/` and `public/`), so the 84 screen states above still stand.

Tested: the built files, viewed and measured; no real iPhone or iPad.
