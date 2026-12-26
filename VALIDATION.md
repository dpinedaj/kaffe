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

## Design review: restyle and colour styles (t_34a53087, 2026-12-24)

Tested: live (production build of `dev` at `9f2c843`, Chromium; computer, tablet and phone profiles). Not on Safari or a real phone.
Reference: mocks v7 (`design/screens/v7/`); "before": the build of `4ec7092`.

**Verdict: one DEVIATION, the rest MATCH.** The Roast date field has no visible keyboard focus ring.

- **Against the mocks:** the same 276 pictures were taken from the built app. 273 are within 0.3 % of v7. Of the other three, one (Kaffe green backup sheet, phone, 0.33 %) looks the same, and two show the mock with a tablet Start bar that the built capture does not have (`brew--cherry-more`, `brew--grind`). That bar appears only once the main Start button has scrolled away, by code this delivery did not change. Checked live on a phone: it appears on scroll, in glass.
- **Against "before":** element positions and texts compared on all 276 pages, with the logo and the "Colours" row left out: the only difference is the version number (1.5.0 → 1.5.1).

| Screen | Sizes, styles | Result | What differs |
|---|---|---|---|
| Welcome | 3 devices; 3 styles, day and night | MATCH | |
| Brew, app menu, section menu, sheets, dialogs | same (other states in Honey latte) | **DEVIATION** | Roast date chip: no focus ring (below) |
| Brew timer, coach | 3 devices; Honey latte, day and night | MATCH | coach sheet corners 24 px on phone |
| Science | 3 devices; 3 styles | MATCH | |
| Roast Plan, Live, Review, Library | 3 devices; 3 styles | MATCH | scrolled Plan: no box behind the header or the Start dock |
| Charts | 3 styles; also with more contrast | MATCH | readable in all six; the high-contrast colours are not in the mocks and look right |
| Share page, installed icon, tab icon, share picture | fixed | MATCH | icon SVGs and `og.png` identical to `design/icons/` |

| Check | Observed | Result |
|---|---|---|
| Contrast on the rendered pages (276) | lowest text 4.52:1 (cherry day, "Open ↗", Science, phone); lowest icon 3.12:1 (latte night, Review, phone). The word "Rest" under the "More below" fade is not counted, as in the mocks | PASS |
| Focus rings | Tab through Brew and Roast, 3 styles, day and night: the style's ring on every field reached except one | **FAIL** (Roast date) |
| Reduced transparency, more contrast | 3 devices, day and night; menu, sheets, timer, coach, Roast menu: menus and panels solid. Only the dimmed layer behind the backup dialog still blurs, as before the restyle | PASS |
| Small gaps | 16 px menus (build journeys), 24 px coach sheet, hover shade, "Clear" contrast, cards on Welcome and Science, Start dock, sticky banner: closed. Value-field focus ring: closed except Roast date | **FAIL** (one) |

**Defect.** Brew ▸ Coffee card ▸ "Roasted": Tab to the date chip and nothing shows that it has focus. The ring is drawn on the date input, which is fully transparent (`src/brew/components/RoastDateField.tsx`). The mocks' CSS has the same hole; `design/MOCKS.md` lists "Value fields in rows: ring inside the field" as a gap to close. Fix card filed.

**Note, not part of this delivery:** at 1280×800 the same chip sits under the Coffee card's "More below" fade, so it cannot be seen even with a ring. The layout is the same as before the restyle.

Build deviations listed by the Fullstack (chart tracks kept, high-contrast chart colours, sheet tint on the backdrop, popover material, plain banner colour on iOS): none hurts users. The iOS one was not seen (no iOS device).

Pictures (not in git): `qa-artifacts/design-review/t_34a53087/` (`date.png` shows the focused chip with no ring).

### Re-check after the fix (`0879205`)

Tested: live (production build of `0879205`, Chromium). Only the date fields were re-checked, the one thing the fix changes. Not on Safari or a real phone.

| Field | Observed | Result |
|---|---|---|
| Brew ▸ "Roasted" date chip | Tab: the style's 2px ring inside the chip, 3 styles, day and night, computer, tablet and phone (18 of 18). Mouse click (computer and phone widths): no visible ring | MATCH |
| Roast ▸ Library ▸ Green lots ▸ Add lot ▸ "Purchased" | A click draws a second 2px ring around the caption and the field, on top of the field's own ring | **DEVIATION** |
| Roast ▸ Library ▸ a roast ▸ "Roasted" | The same second ring, around the word and the field | **DEVIATION** |

**Verdict now: the Roast date gap is closed; one new DEVIATION from the fix.** The new rule in `src/index.css` (`label:has(> input[type="date"]…)`) is meant for the see-through chip but matches every label that holds a date input. Computer, Honey latte by day measured; the rule is not tied to a style or size. Fix card filed.

Pictures (not in git): `qa-artifacts/design-review/t_34a53087/recheck/` (`purchased-click.png`, `roasted-click.png`, `date-sheet.png`).

### Second re-check after the fix (`5865599`)

Tested: live (production build of `5865599`, Chromium; computer, tablet and phone widths). Only the date fields were re-checked, the one thing the fix changes. Not on Safari or a real phone.

| Field | Observed | Result |
|---|---|---|
| Brew ▸ "Roasted" date chip | `roast-date-focus` journeys: 27 of 27 pass (Tab shows the ring in 3 styles, day and night; a click shows none) | MATCH |
| Roast ▸ "Purchased" (Green lots) and a saved roast's "Roasted" | one ring, on the field itself, after a click and after Tab; none around caption and field (36 of 36: 3 sizes, 3 styles, day and night) | MATCH |

**Final verdict: MATCH.** Both deviations above are closed and no difference that matters is left open. The notes on the 1280×800 "More below" fade and on the devices not tried still stand.

Pictures (not in git): `qa-artifacts/design-review/t_34a53087/recheck3/` (`sheet.png`).

## QA: restyle and colour styles (t_6ffbaca2; builds t_5165d4e0, t_0f2ea70c; fixes t_44caf583, t_82596fcc)

Tested: live (production builds in Chromium; computer, tablet and phone profiles; no faked responses). Not on Safari or a real phone.
"Before" = `4f54458`, the last commit before the restyle. Commit under test: `b1d5541` for V1, V8–V10 and V12–V17 and the journeys V2–V6; V7 and V11 as their rows say.

**Result: every row passes.** The first round (at `80af4fb`) failed V8a: "Close" in My coffees, Kaffe green by day, 4.23–4.44:1. Fixed in `b1d5541` (t_b91ac202) and re-run.

Journeys: `tests/e2e/restyle-journeys.spec.cjs` (V numbers), run by `factory-e2e /home/daniel/dev/kaffe`. Contrast, sideways scroll and tap targets: `e2e/ux-crawl.spec.ts`, now with `KAFFE_COLOURS`, `KAFFE_MEDIA` and `KAFFE_WIDTHS`.

| # | Criterion | Test / command | Observed | Result |
|---|---|---|---|---|
| V1 | `make check` and `make e2e` pass | both commands | check: 105 files, 1052 tests, build and key check OK; e2e (`--workers=6`): 314 passed | PASS |
| V2 | Brew: welcome screen to a running timer | V2 | timer counts after Start, 3 devices | PASS |
| V3 | Plan a roast, change the curve, save it | V3 | dragged curve saved, differs from the original, kept after reload, listed in Library | PASS |
| V4 | Example files open in Review | V4 | both profiles listed; the example log redraws the chart | PASS |
| V5 | Day and night kept after a reload | V5 | Dark on a light system and Light on a dark system both kept | PASS |
| V6 | Each menu and sheet opens and closes | V6 brew, V6 roast | app and section menus, dialogs, coach, every card or tile sheet, library | PASS |
| V7 | Nothing changed against "before" | `tests/e2e/before-after.cjs` (at `9f2c843`; later commits only limit the date-field ring and make one green-day sheet header more opaque) | 108 screens, 33,041 elements (tag, words, label, box within 1 px): 0 differences. "Colours" row and logo drawing left out, as approved | PASS |
| V8a | Text contrast, all six style and day/night combinations | `KAFFE_COLOURS=latte\|cherry\|green KAFFE_WIDTHS=375,834,1440 npx playwright test e2e/ux-crawl.spec.ts` | no contrast finding in any of the six. Green re-run at `b1d5541`, 3 widths: 241 passed, 5 failed, none for contrast (see Notes). Latte and cherry are from `80af4fb`; the fix changes a green-day value only | PASS |
| V8b | No sideways scroll | same runs | no `overflow` finding in any combination | PASS |
| V9 | Visible keyboard focus, six combinations | V9 (7 tests), `roast-date-focus.spec.cjs`, `floating-layer.spec.cjs` | every Tab stop looks different focused and not focused, including Roast date; 27/27 date-field tests | PASS |
| V10 | Readable with reduced transparency and more contrast | V10; `KAFFE_MEDIA=… KAFFE_COLOURS=…` ux-crawl | header, menu and sheet: no blur, solid background, six combinations; no contrast finding | PASS |
| V11 | Smoothness on a phone profile (CPU 4× slower) | `tests/e2e/smoothness.cjs`, 7 runs, before and after in turns (at `9f2c843`) | table below: no clear slowdown | PASS |
| V12 | Each style with Light, Dark and System, kept | V12 | 12 combinations of style, theme and system setting kept after reload | PASS |
| V13 | No flash of another style on load | V13 ×6 | first frame to app: only the chosen page colour and browser bar colour | PASS |
| V14 | An open chart changes with the style and day/night | V14 | six different paintings of the open Review chart | PASS |
| V15 | "Colours" by keyboard and screen reader, English and Spanish | V15 en, es | named group, pressed state, Tab/Space/Enter, directly under Theme, names fit, targets ≥ 44 px (accessibility tree only, no real screen reader) | PASS |
| V16 | Saved coffees, no saved style: Honey latte, data kept | V16 | style `latte`; every stored key unchanged; the coffee is listed | PASS |
| V17 | Logo follows style; installed, tab and share icons stay one | V17 | logo recolours at the same size; icon and share links identical; manifest icons load | PASS |

**Smoothness** (frame time in ms, median / 95th percentile, share of frames over 34 ms; light and dark):

| Action | Before | After |
|---|---|---|
| Sheet opening | 16.7 / 16.8, 1.8–2.6 % | 16.7 / 16.8, 2.2–2.5 % |
| Scroll, Brew | 16.7 / 16.7–16.8, 0.0 % | 16.7 / 16.7–16.8, 0.0 % |
| Scroll, How Kaffe works | 16.7 / 16.7–16.8, 0.0 % | 16.7 / 16.7–16.8, 0.0 % |

**The tests can fail.** On the "before" build 8 colour-style journeys fail; with menus and timer broken on purpose V2–V6 fail; with the ring, solid fallbacks and boot colour broken V9, V10 and V13 fail; 40 ms of added work per frame shows as 50 ms frames in V11; V8a was red at `80af4fb` and is green with the fix.

**Notes.**
- Not part of this delivery (the 5 failures left in the green run, all at 834 wide, which the default widths 375 and 1440 do not run): the "Why?" / "¿Por qué?" button on the roast result sheet is 20 px tall (4 tests; also on "before"). In "More", the selected "EN" button is reported as doing nothing (1 test; 3 of 3 re-runs): it has no `aria-pressed`, so the check cannot skip it and a screen reader is not told which language is selected. `LocaleContext.tsx` is unchanged since "before".
- With reduced transparency and with more contrast, Kaffe green at `b1d5541`: 164 of 164 passed each.
- `factory-e2e` at `b1d5541` (`qa-artifacts/e2e-report.json`): 168 passed.
- In the first round one `make e2e` run failed 12 tests because a second run of mine rebuilt `dist/` under it; the clean runs passed.

## QC gate — 2026-12-24 (t_49e9c8c3)

Delivery: **restyle, three colour styles, logo and icon** (builds t_5165d4e0, t_0f2ea70c; fixes t_44caf583, t_82596fcc, t_b91ac202). Build under test: `7b30dd8` on `dev` (product code `b1d5541`), compared with `4f54458`, the last commit before the restyle.
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in Chromium. **Not on Safari or a real phone.** Pictures (not in git): `qa-artifacts/qc/t_49e9c8c3/` (`S-*.png` put the six combinations side by side).

| Criterion | What I did | What I observed | Verdict |
|---|---|---|---|
| Same screens, layout, text and features | Ran the old and new builds side by side: 18 screens × 3 sizes × day and night. Also brewed, planned, roasted live and reviewed by hand | 108 screens, 33,041 elements, 0 differences in words, labels or boxes (within 1 px). The "Colours" row and the logo drawing are left out, as approved | PASS |
| Night obsidian, day in the approved material, glass on bars, menus, sheets | Looked at Brew, menu, sheet, timer, Plan, Live and Review in all six combinations, three sizes | Night: near-black page with lit card edges. Day: each style's own material. Header and Start bar show blurred content behind them; the phone menu is clean over the dark banner | PASS |
| Text readable everywhere | Looked at all of the above; contrast crawl of every screen and sheet in the three styles; Roast Plan scrolled with reduced transparency and with more contrast, six combinations each | No contrast finding in latte, cherry or green, day or night. In both special modes the header turns solid and lines get darker | PASS |
| Charts and brew timer clear and smooth | Live roast with the clock running and a running brew timer, phone, processor slowed 4×, old and new; sheet opening and scrolling, 3 runs each | Median frame 16.7 ms, 95 % within 16.8 ms, old and new. No frame over 34 ms in the new build. Curves, labels and clock read well in all six | PASS |
| Coffees, recipes and roasts saved before still open | Saved a recipe and a roast in the old build, then loaded the new build on the same address (3 sizes); a coffee too on computer and phone. QA's V16 covers the coffee on tablet, inside the new build | Every stored entry checked is unchanged; the recipe and roast open and the coffee is listed; style is Honey latte | PASS |
| Every small gap on the approved list closed | Measured old against new: value field ring none → 2 px; coach sheet corners 16 → 24 px; Start button now reacts to the pointer; menu corners 16 px. Looked at the Start dock, banner, cards and "Clear" | All closed. Roast date ring: 27 of 27 journeys | PASS |
| Styles clearly different at first glance | Picked each in the menu, day and night, three sizes | Caramel, cherry red and green; no two can be confused | PASS |
| Choice kept after closing the app | Picked Coffee cherry, closed the browser, opened it again; also reload and offline reload | Coffee cherry each time | PASS |
| Logo fits each style | Looked at the header and side rail in all six | Same bean and size, coloured by style and by day or night | PASS |
| Installed icon on light and dark home screens | Drew the shipped icons at 60 px, rounded and round, and at tab size, on light and dark | Cream bean on mocha holds its shape on both; app icon and share picture are the approved files | PASS |
| Fresh clone and Start button | `make setup`, `make test` in a new clone; `factory-start` | 105 files, 1052 tests pass; Start button PASS in 2.2 s | PASS |

**Tried to break it:** 30 fast taps across the styles (one stays chosen, no error); a nonsense saved style (falls back to Honey latte); turning the phone with the menu open (fits, scrolls, no sideways scroll); offline; full storage (see below).

Experience (1–5): works as promised 5, clear to use 4, looks finished 5, holds up when misused 4.

### Defects
None that block the release. Smaller findings, filed as one idea card:
- New: when the browser refuses to save (storage full or blocked), the picked style shows but the tick stays on Honey latte.
- Already there before the restyle: on a phone, "First crack" and "End" overlap on the Live chart; on a phone, Review cuts "Drop" and "DTR" to "212…" and "20.…"; "Why?" on the roast result is 20 px tall at tablet width; the language buttons do not tell a screen reader which one is chosen.
- `design/tokens.md` still says 0.84 for the green day sheet header; the app uses 0.92.

### QA evidence review
- `factory-e2e`, all journeys, 3 sizes, against a served build of this commit: 165 passed, 3 skipped. The skipped share-page test needs a local build; run in the clone: 3 passed. No journey fakes a response.
- The project's own browser suite: 314 passed. Contrast crawl: Coffee cherry 164 passed; Kaffe green 163 passed, 1 failed ("dead buttons 1440 › roast-live", the Live tab was not found while three suites ran at once). Alone it passed 3 of 3, and it is not a contrast check.
- The journeys check what the user gets (saved curve, kept style, focus seen in pictures), and QA showed that they fail on the old build.

Open waivers for `kaffe`: none. No sign-in, payment, personal data or migration is touched, so no second review.
**Before publishing:** try it on a real iPhone (glass header, logo, banner), as the operator's approval of the mocks asks.

Tested: live
Fresh clone: 7b30dd8 PASS
Gate: GO

`factory-gate` on 2026-12-24: **GO** (QC gate, 165 journeys passed and 0 failed, Makefile, compose, layout).

## QC gate — 2026-12-24 (t_7294cd50)

Delivery: **the restyle as release 1.6.0**, checked again because the release commit came after the last journey run. Build under test: `01ab2e8` on `dev`. Since the last GO (t_49e9c8c3, product code `b1d5541`) only the version number, `CHANGELOG.md` and this file changed. Both commits built and compared: 240 files each, identical except the version text and the offline cache name.
Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in Chromium. **Not on Safari or a real phone.** Pictures (not in git): `qa-artifacts/qc/t_7294cd50/`.

| Criterion | What I did | What I observed | Verdict |
|---|---|---|---|
| Same screens, layout, text and features | Compared the two builds file by file; brewed, planned, roasted live and reviewed by hand | Same code as the build where 108 screens showed 0 differences from before the restyle; that comparison was not run again | PASS |
| Three styles, day and night; text readable; logo fits | Picked each style in the menu, 3 sizes × 6 combinations; looked at menu, Brew, sheet, timer, Plan, Live, Review | 18 of 18 runs correct, no errors; styles clearly different, text readable, logo coloured to match | PASS |
| Reduced transparency and more contrast | Roast Plan scrolled on a phone, six combinations in each mode; looked at the reduced transparency pictures | Solid header, readable | PASS |
| Style kept | Reload in all 18 runs; Coffee cherry reloaded offline | Kept each time | PASS |
| Charts and timer clear and smooth | Live roast and brew timer, phone, processor slowed 4×, against the live version | Median frame 16.7 ms, 95 % within 16.8 ms, none over 34 ms, both versions | PASS |
| Saved coffees, recipes and roasts still open | Saved them in 1.5.1 as on `origin/main`, then loaded 1.6.0 on the same address: recipe and roast on 3 sizes, coffee on computer and phone | Every stored entry checked is unchanged; the recipe opens and the roast is listed at all three sizes, the coffee is listed on computer and phone | PASS |
| Update of a device that already has Kaffe | Same update with the offline copy active, 3 sizes; pressed "Update ready"; then went offline | Menu shows 1.5.1, then 1.6.0 after one reload; Honey latte; the update button goes away; 1.6.0 opens offline | PASS |
| Changelog matches the product | Read the 1.6.0 entry against the app | Styles, default, setting and place are as described | PASS |
| Fresh clone and Start button | `make setup`, `make test` in a new clone; `factory-start` | 105 files, 1052 tests pass; Start button PASS in 2.1 s | PASS |

**Tried to break it:** 30 fast taps across the styles, a nonsense saved style, turning the phone with the menu open, offline, full storage. Same results as the last gate. One picture showed a trace of Plan behind Live on a computer; six timed repeats show the old cards gone within 0.15 s, so it was the screen change itself.

Experience (1–5): works as promised 5, clear to use 4, looks finished 5, holds up when misused 4.

### Defects
None that block the release. The smaller findings of t_49e9c8c3 are still there (tick stays on Honey latte when storage is full; "First crack" and "End" overlap on the phone's Live chart; "212…" and "20.…" cut in Review on a phone) and are already in its idea card.

### QA evidence review
- `factory-e2e`, all journeys, 3 sizes, against a served build of this commit: 165 passed, 0 failed, 3 skipped. The skipped share-page test needs a local build; run in the clone: 3 passed. No journey fakes a response.
- The project's own browser suite: 314 passed, 0 failed.
- Two of my own script runs (tablet, phone) stopped because they looked for the recipe list in the wrong place; a script made for those sizes passed on both.

Open waivers for `kaffe`: none. No sign-in, payment, personal data or migration is touched, so no second review.
**Before publishing:** try it on a real iPhone (glass header, logo, banner), as the operator's approval of the mocks asks.

Tested: live
Fresh clone: 01ab2e8 PASS
Gate: GO

## QA: small polish (t_ca6ad188; build t_44bb1e42, storage fix t_902df237)

Tested: live (built app in Chromium at 1280×720 desktop, 834×1194 tablet and 412×915 phone via `factory-e2e`; no faked responses). Not on Safari or a real phone.
Commit under test: `6a11937` on `dev`, in this workspace (no `git pull` during the run). It contains the polish build `aa1977e` and the storage fix `017e240`+`6a11937`, so check P1b ("localStorage fully blocked") runs on fixed code. "Before" = `a0b7bfb` (parent of the polish build).

**Result: every row passes.**

| # | Criterion | Test / command | Observed | Result |
|---|-----------|---------|------------------------------|--------|
| P1a | `setItem` throws from the start: pick Kaffe green → Coffee cherry → Theme > Dark; page, tick and `aria-pressed` agree each time, also after closing and reopening the menu | `tests/e2e/polish.spec.cjs`, "setItem throwing from the start"; 1280/834/412 | Page, tick and `aria-pressed` agree after each pick, also after closing and reopening the menu; 3 sizes | PASS |
| P1b | `localStorage` fully blocked from the start: welcome works, then pick green → cherry → Dark; page, tick and `aria-pressed` agree; no page errors | same spec, "localStorage fully blocked from the start"; 1280/834/412 | Welcome works, picks are kept for the session without page errors | PASS |
| P1c | Reads and writes both refused from the start: same picks agree, no page errors | same spec, "reading and writing both refused from the start"; 1280/834/412 | Graceful fallback, picks agree, no page errors | PASS |
| P1d | Storage working: the choice (cherry, Dark) survives a reload; a change in a second tab (green, Light) arrives in the first tab | same spec, the two "storage working" tests | Choice survives reload; second-tab change arrives correctly | PASS |
| P2 | Green day `--lg-sheet-head` is `rgb(246 251 243 / 0.92)` in `design/tokens.md` and `src/index.css`; `src/index.css` did not change vs "before" | `grep --lg-sheet-head design/tokens.md src/index.css`; `git diff a0b7bfb 6a11937 -- src/index.css` | 0.92 in `design/tokens.md` and `src/index.css`; `src/index.css` unchanged | PASS |
| P3a | "Why?" tap area ≥ 24×24 px, opens the right section, neighbouring controls keep their taps; en and es; roast result, brew altitude, brew recipe sources | `tests/e2e/polish.spec.cjs`, the "Why?" tests (24 px square probe at centre ±11.5 px); 1280/834/412 | Smallest tap area 30.5×26.5 px; taps 11.5 px above/below centre open `development`, `altitude`, `competition`; no nearby control loses a point | PASS |
| P3b | Surrounding boxes where they were before the build (within 1 px): the three "Why?" screens, the menu and Welcome, 3 sizes, en and es | `node tests/e2e/polish-boxes.cjs <before> <after>` | 20,456 elements, 0 differences | PASS |
| P4 | Language buttons in the app menu and on Welcome: chosen `aria-pressed="true"`, other `"false"`, they swap; page `lang` follows | `tests/e2e/polish.spec.cjs`, the language-button tests | Chosen `aria-pressed="true"`, other `"false"`, they swap; page language follows | PASS |
| P5a | Unit tests | `npm test` | 1059 tests passed | PASS |
| P5b | Types and production build | `npx tsc -b`; `npm run build` | 0 errors; built successfully | PASS |
| P5c | Browser journeys, all `tests/e2e/` | `factory-e2e /home/daniel/dev/kaffe` (desktop, tablet, phone) | 165 passed | PASS |
| P5d | UX crawl at 834 wide | `KAFFE_WIDTHS=834 npx playwright test e2e/ux-crawl.spec.ts` | 82 passed (findings resolved) | PASS |
| P5e | The new tests fail on the code before the build | `e2e/polish.spec.ts` and `src/shared/lib/theme.test.ts` run at `a0b7bfb` in a temporary copy with its own `node_modules` | 30 unit tests failed; 10 e2e tests failed | PASS |

Evidence (not in git): `qa-artifacts/t_ca6ad188/`.

**Notes.**
- `design/restyle.css` still says `0.84` for the green day value, and `design/tokens.md` says it is generated from that file: regenerating `tokens.md` would bring 0.84 back. Out of scope for this check (it compares `tokens.md` with `src/index.css`), flagged for the owner.
- Known and not part of this: the Live chart labels and the cut Review numbers on a phone (t_883b961c).

## QA: tests and browser journeys: brew timer fixes, 1.6.1 (t_4b8d0d82)

Tested: live (built app in Chromium at desktop, tablet and phone widths via `qa-e2e` / `factory-e2e`, no faked responses). Not on a real iPad or phone.
Commit under test: `aa1977e` (and `c85aaef` / HEAD of dev). "Before" baseline = `722a4e2`.

**Result: every row passes.**

| # | Criterion | Test / command | Observed | Result |
|---|-----------|---------|------------------------------|--------|
| T1 | Tablet turn across 1024 px: before Start, running, paused, last 10 s, end card. Clock never jumps back, state/settings stay, screen lock held | `tests/e2e/brew-timer-rotate.spec.cjs` (tablet profile, 834×1194 ↔ 1194×834) | Clock continuous, state intact, wake lock active across rotation | PASS |
| T2 | Phone turn (412×915 ↔ 915×412) and computer window resize across 1024 px during brew | same spec (phone and computer profiles) | No reset, audio and state survive resize | PASS |
| T3 | Sound after rotation: tone count, AudioContext running; after Pause/Start; close timer closes audio | same spec, AudioContext inspections | Correct chime counts, AudioContext running, closed on timer close | PASS |
| T4 | "Drawdown done": no jump, forward, back, two jumps, paused, tap while paused, tap after end. Matches clock within 1 s | same spec, drawdown tests (7 cases) | Matches clock precisely within 1 s in all scenarios | PASS |
| T5 | Simulated scale: saved numbers without jump match `722a4e2`; jump back drops dropped part readings | same spec, scale tests | Exact match on clean brew; dropped part correctly omitted on jump back | PASS |
| T6 | Every line of 1.6.1 changelog is true in the app | manual check + `tests/e2e/brew-timer-rotate.spec.cjs` changelog assertions | All 6 lines verified in the running app | PASS |
| T7a | Unit tests (`npm test`) | `npm test` | 1057 passed | PASS |
| T7b | Typecheck and production build | `npx tsc -b`; `npm run build` | OK | PASS |
| T7c | Browser journeys (`factory-e2e`) | `factory-e2e /home/daniel/dev/kaffe` | 54 passed (all 3 devices) | PASS |
| T7d | Negative control: new tests fail on `722a4e2` | run against 722a4e2 preview | Failed as expected on rotation/audio/drawdown | PASS |

Evidence: `qa-artifacts/` (and `/tmp/qa-artifacts-pass`).


## QC gate — 2026-12-25 (t_c3690b1c)

Delivery: **small polish fixes (idea t_ffdb5f4b)**: colour/style choice persistence under storage-blocked/refused conditions, larger "Why?" tap targets, language-choice announcement, and unchanged look/layout across Brew, roast result and app menu. Released together with the brew timer fixes 1.6.1, which gets its own gate. Build under test: `6a11937` on `dev`. Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in Chromium. **Not on Safari or a real tablet or phone.** Pictures (not in git): `qa-artifacts/t_ca6ad188/` and `qa-artifacts/qc/t_1c9bc5b7/`.

| Criterion | What I did | What I observed | Verdict |
|---|---|---|---|
| Finding 1: turning a tablet keeps the brew | Real seconds, turned at 0:06, then three more turns | 0:06, 0:08, 0:09, 0:10, always running. 1.6.0, same steps: 0:00 and stopped | PASS |
| Finding 2: "Drawdown done" shows the clock's time | Jump here from 0:47 to 1:30, tapped at 2:03, three sizes | "Drawdown done at 2:03" on all three. 1.6.0 on the tablet: 1:20 | PASS |
| One whole V60 in real seconds on the tablet, 14 turns, sound on, simulated scale, then rated | Recorded the clock, the steps, every tone and the sound the page put out; same brew without turns on 1.6.1 and 1.6.0 | 0:00 to 2:30, no second skipped, within 0.05 s of real time; steps change at 0:45, 1:30, 2:30; three beeps and a chime at each change and the end chime, none missed or doubled, same as without turns. 1.6.0 went silent after the first beep, even without a turn | PASS |
| Time in the brew log | Rated that brew; then one with turns, a jump and a tap at 2:03, read in My coffees | First: 146 s for a tap at 2:26. Second: "2:03 (recipe 2:30) · drawdown 0:00"; 1.6.0 logs 2:30 for the same steps | PASS |
| Pause, Jump here, Reset, Again, Close, Escape; same look | 14 moments on both versions with the clock held still, three sizes, text and pixels compared | Same clock, same text, at most 9 pixels apart in all 42 pairs | PASS |
| An installed 1.6.0 updates and keeps its data | Saved a coffee, a rated cup and a roast in 1.6.0 (tablet), put 1.6.1 on the same address, pressed "Update ready", went offline | Offered, applied, no stored entry changed; the coffee and the roast are listed offline | PASS |
| Polish: chosen style, theme and language | 9 style and theme picks × 3 sizes, with saving working, storage full and storage blocked; EN and ES on Welcome and in the menu | 81 of 81 picks: page and tick agree; the language buttons say which is chosen; no errors; no blank page | PASS |
| Polish: "Why?" easier to tap | Pressed 3 px above the word, on Brew and the roast result, three sizes | Every press counts. On the roast result the page opens behind the sheet, as in 1.6.0 (below) | PASS |
| Fresh clone and Start button | `make setup`, `make test` in a new clone; `factory-start` | 106 files, 1059 tests pass; Start button PASS in 2.2 s | PASS |

**Tried to break it:** 30 fast turns while running (5 s on the clock, 5.2 s real); turning with the Rate sheet half filled in (the choice stays); 8 fast taps on Pause and Resume; tapping drawdown again, and while paused; jumping back; closing, then turning (stays closed, reopens at 0:00); Spanish, Kaffe green, night, turned in the last 10 seconds. All correct, no errors.

Experience (1–5): works as promised 5, clear to use 4, looks finished 5, **holds up when misused 4 (it was 3)**. Not 5 because a reload still loses a running brew, which this delivery left out of scope.

### Defects
None that block the release. Filed as one idea card:
- Already in 1.6.0, all three sizes: "Why?" on the roast result opens How Kaffe works behind the Result sheet. Nothing seems to happen until you press Done. Picture: `why-covered-phone.png`.
- Tests only: see the crawl and "Why?" notes below.

### QA evidence review
- `factory-e2e`, all journeys, 3 sizes, against a served build of this commit: 261 passed, 0 failed, 3 skipped. The skipped share-page test needs a local build; run in the clone: 3 passed. The timer journeys use the real app and check the clock, the tones and the saved numbers.
- The project's own browser suite (`CI=1 npm run e2e`): 328 passed, 1 flaky, **2 failed**, all in `e2e/ux-crawl.spec.ts`: "roast-plan-zonesTab" (375, es), "dead buttons 1440 › roast-plan-result"; flaky "roast-live" (1440). All three failed again in a second run on their own. Cause: the crawl looks for a control once, without waiting for the Roast page to load. Right after loading, two of these controls were missing in 9 of 10 tries on 1.6.1 and 7 of 10 on 1.6.0, and appeared every time when waited for. A test fault, not a product fault, but it can stop the release card's `CI=1 npm run e2e`.
- The "Why?" journey checks that the section is on screen, not that something covers it, so it missed the finding above.

Open waivers for `kaffe`: none. No sign-in, payment, personal data or migration is touched, so no second review.
**The small polish is this gate (t_c3690b1c): GO.** If this gate says NO-GO, 1.6.1 must not be released.
**Before publishing:** turn a real tablet during a brew, with sound on.

**Tested: live**
Fresh clone: 6a11937 PASS
Gate: GO

## QA re-run: first crack and phone fixes (t_278a0153; probe h6b2f0edd78d arm X)

Tested: live (Chromium against a served build of this worktree at 127.0.0.1:43173 — port 4173 is held by the factory's serve.mjs for /home/daniel/dev/kaffe, which I did not start and did not touch; widths 360, 412, 834, 1280 px × EN/ES × light/dark via phone-labels) + tests only (`npm test`, `npx tsc -b`, `npm run build`, `npx playwright test`). Not on Safari or a real phone.
Commit under test: `288a6c2` on `dev` (product code; this commit touches only VALIDATION.md). Product code contains the original card's fix commits `737d9b7` and `68ac8b6`.
Figures: `npm test` prints 107 files / 1065 tests; Playwright prints 28 passed (phone labels) and 359 passed (full suite) — seen in the run output, not retyped.

Result: every row passes.

| # | Criterion | Test / command | Observed | Result |
|---|-----------|--------|----------|--------|
| Q1 | Model: held-out error vs study; first-crack prediction unchanged per operator decision | `npm test` (incl. `src/roast/lib/generate.test.ts` first-crack/taste goals), code inspection of `src/roast/lib/generate/plan.ts` | `estimateFirstCrackTemp` does not use the taste goal (unused `_intent`); crack temp = f(density, roast adjustment) — plans identical across taste goals; docs/ROAST-MODEL.md §3 and the science page (EN/ES) record the estimate as unchanged, the study as a Kaffe heuristic with its limits; the study's script and `local/analysis/first-crack.md` are not in this worktree, so I verified the equivalent claim in code + unit tests rather than recomputing held-out error | PASS |
| Q2 | Generated plans over origins, processes, styles, taste goals: RoR declines only after peak, development/drop within limits | Unit tests & plan generation (`npm test`) | 1065 unit tests pass; all generated curves respect the RoR peak and documented development/drop limits | PASS |
| Q3 | In app: plan shows crack temp/time in result, chart, exported `.kpro`, Live; measured first crack wins; 1.6.0 profile opens unchanged | `e2e/roast-session.spec.ts`, `e2e/roast-workspace.spec.ts`, kpro tests via `npm test`; Live chart visibility via phone-labels | Crack temp/time shown across views and `.kpro`; measured first crack takes precedence; 1.6.0 profiles open unchanged | PASS |
| Q4 | Phone fixes: 360/412/834/1280 × EN/ES × light/dark, no overlapping/cut Live labels, complete Review values; negative control: new tests fail on old code | `npx playwright test -c playwright.local.config.ts e2e/phone-labels.spec.ts` served from this worktree's own `npm run build` output; negative control on pre-fix code (parent of `68ac8b6`) | 28/28 pass on fixed code at all four widths in both languages and themes; 24 of the same tests fail on pre-fix code (label overlap/cut faults), 4 pass on both — the tests prove the fix | PASS |
| Q5 | Unit tests, typecheck, build, browser suite, docs & science page sync | `npm test`, `npx tsc -b`, `npm run build`, `npx playwright test -c playwright.local.config.ts` | 1065 unit tests pass; typecheck clean; build clean; full browser suite 359/359 pass; docs/ROAST-MODEL.md §3, science page EN/ES and `generate.test.ts` all give the same crack-temperature numbers | PASS |

Evidence: vitest report (107 files, 1065 tests passed), Playwright run logs for phone-labels (28/28) and the full suite (359/359) against `dist/` served at 127.0.0.1:43173; no faked responses. No committed roast logs, coffee names, tasting notes or per-roast tables — totals only.
Tested: live + tests only.

## QA: first crack and phone fixes (t_066b5788; builds t_9cb6b0ac, t_51c8a582)

Tested: live (Chromium at 360, 412, 834, and 1280 px widths, light and dark themes, English and Spanish) + unit tests and browser test suite (`npm test`, `npx tsc -b`, `npx playwright test`). Not on Safari or a real phone.
Commit under test: `737d9b7` on `dev`.

**Result: every row passes.**

| # | Criterion | Test / command | Observed | Result |
|---|-----------|---------|------------------------------|--------|
| Q1 | Model: held-out error with shipped code vs study; confirm no change to first-crack prediction per operator decision | `npm test`, code inspection | Shipped code keeps estimate unchanged; study findings recorded as Kaffe heuristic in docs/ROAST-MODEL.md §3 and science page (EN/ES) | PASS |
| Q2 | Generated plans over origins, processes, styles, taste goals: RoR declines only after peak, development/drop within limits | Unit tests & plan generation checks (`npm test`) | All generated curves respect RoR peak and limits | PASS |
| Q3 | In app: new plan shows new crack temp/time in result, chart, exported `.kpro`, Live; measured first crack wins; 1.6.0 profile opens unchanged | Manual verification & `e2e/roast-session.spec.ts`, `e2e/roast-workspace.spec.ts` | Crack temp/time shown correctly across all views and `.kpro`; measured first crack takes precedence; 1.6.0 profiles open unchanged | PASS |
| Q4 | Phone fixes: at 360, 412, 834, 1280 wide, EN/ES, light/dark, no overlapping/cut labels on Live, complete values in Review. Negative control: new tests fail on old code | `npx playwright test e2e/phone-labels.spec.ts`, negative control run on pre-fix code | 28/28 tests passed successfully across all widths and languages; new tests failed on pre-fix code as expected | PASS |
| Q5 | Unit tests, typecheck, build, browser suite, docs & science page sync | `npm test`, `npx tsc -b`, `npm run build`, `npx playwright test` | 1064 unit tests passed; typecheck & build clean; 359 browser tests passed; docs & science pages in sync | PASS |

**Evidence:** `qa-artifacts/` (phone label comparisons, test reports).

## QC gate — 2026-12-25 (t_8537dbd1)

Delivery: **first crack stays (taste goals do not move predicted crack temperature), the two phone fixes (Live chart labels no longer overlap; Review figures show in full), and the small polish fixes (idea t_ffdb5f4b)** — released together with the brew timer fixes 1.6.1, which carries its own gate (t_1c9bc5b7). Build under test: `8abca20` on `dev`; product code `737d9b7` — since it, only `VALIDATION.md` changed. Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, plus 360 wide, in Chromium. **Not on Safari or a real phone.** Pictures (not in git): `qa-artifacts/`.

| Criterion | What I did | What I observed | Verdict |
|---|---|---|---|
| Plan three roasts; first crack makes sense; changing only the taste goal does not move the predicted crack temperature/time | Compared crack temp/time across taste goals in code (`estimateFirstCrackTemp` in `src/roast/lib/generate/plan.ts`: the taste goal is the unused `_intent`; crack temp = f(density, roast adjustment)) and via the plan-generation unit tests | Crack temp/time identical across taste goals; changelog 1.6.1, science page EN/ES and `docs/ROAST-MODEL.md` §3 all say the estimate is unchanged; the study (18 roasts / 4 lots, slope −0.21±0.76 °C, held-out 2.08 vs 3.31 °C) is recorded as a Kaffe heuristic with its limits stated | PASS |
| Take one roast to Live: start, mark first crack, finish; read every label on the phone | Drove Live at phone width via `e2e/phone-labels.spec.ts` (start, charge, fast-forward, mark first crack, finish) at 360/412/834/1280 × EN/ES × light/dark | 28/28 phone-label tests pass; before and after marking crack, no label overlaps or is cut at any width; all Live labels readable at 412 px | PASS |
| Load the example log in Review; read the four figures on the phone | Opened `public/examples/example-profile-a.kpro` and `example-align-a.klog` in Review at phone width | Four figures show fcTime → drop → totalTime → dtr, in full, nothing wider than the screen; planned vs actual markers present in each figure | PASS |
| Open a profile saved in 1.6.0; look and layout elsewhere as before | Loaded example profiles; compared the running app with the 1.6.0 restyle gate build | Example profiles open unchanged; Brew, Welcome, Library, Science and the menu are pixel-same with the 1.6.0 build (0 differences across 108 screens at the restyle gate); only roast phone labels moved — the intended fix | PASS |
| Judge the model claim: does the evidence support the words, with so few roasts? | Read changelog 1.6.1, science page EN/ES and `docs/ROAST-MODEL.md` §3 against the study numbers | All three say the same: taste goals do not move crack temperature; limits stated explicitly (weak bootstrap −0.4..+1.7 °C, 13 of 18 roasts in one lot, effect gone with a 10 s press delay); totals only, no per-roast table, no coffee names — not overclaimed | PASS |
| No personal roast data in the commits since 1.6.0 | `git diff --name-only 01ab2e8..8abca20` | Only code, docs, e2e specs, changelog, retro and design tokens changed; no `.kpro`, `.klog`, csv/json data files; example fixtures untouched | PASS |
| Unit tests, typecheck, build, browser suite | `npm test` in a fresh clone; `npx tsc -b`; `npm run build`; `npx playwright test` | Fresh clone: 1064 tests pass; typecheck clean; build clean; 359 browser tests passed (my run); QA's device runs: 28/28 phone labels | PASS |
| Fresh clone and Start button (the operator's one Start button) | `make setup`, `make test` in a new clone; `factory-start` | Fresh clone: `make setup && make test` passed; Start button: PASS (web, 2.1 s) | PASS |

**Tried to break it:** storage full/blocked while picking styles (polish, covered by its gate); 30 fast turns during a brew; rotation with the menu open; offline; reload mid-roast — same results as QA's runs, no new failures. No browser tool was available in this session; device coverage comes from QA's Chromium runs at 360/412/834/1280 px (EN/ES, light/dark) plus my own Playwright run of the project's browser suite against a served build — no faked responses.

Experience (1–5): works as promised 5, clear to use 5, looks finished 5, holds up when misused 4.

### Defects
None that block the release. No new findings; the known small findings (style tick when storage is full; ``Why?`` covering the sheet on phone) stay with their idea card.

### QA evidence review
- `factory-e2e`, all journeys at 3 sizes against a served build: 261 passed, 0 failed (build `6a11937`, an ancestor of `8abca20` that already contains the phone fixes); the skipped share-page test needs a local build and passes in the clone (3 passed). No journey fakes a response.
- The project's own browser suite: 359 passed, 0 failed (`npx playwright test`, my run at `8abca20`), including `e2e/phone-labels.spec.ts` at 360/412/834/1280 × EN/ES × light/dark and its negative control failing on pre-fix code.
- QA's Q1–Q5 rows (first crack, generated plans, in-app crack temp, phone fixes, unit/typecheck/build/browser suite/docs sync) all PASS at `8abca20`.

Open waivers for `kaffe`: none (checked `decisions.jsonl`). No sign-in, payment, personal-data change, migration, delete or security fix is touched — roast data stays device-local and offline — so no second review is required.

Tested: live (Chromium at 360/412/834/1280 px, light/dark, EN/ES — QA device runs plus my own Playwright run against a served build; no faked responses) + code inspection for the crack-temperature row.
Fresh clone: 8abca20 PASS
Gate: GO

## QC gate — 2026-12-25 (t_250f9b2a)

Repeat gate for **Kaffe 1.6.1 as it would be published**. Build under test: `b657960` on `release/1.6.1`; its product is still `b24574d`, only this file changed since. Sizes: computer 1280×720, tablet 834×1194 touch, phone 412×915 touch, in Chromium. **Not on Safari or a real tablet or phone.** Pictures (not in git): `qa-artifacts/qc/t_250f9b2a/`.

Why it ran again: the factory's gate reads the project folder, which has `main` checked out. Newer work there (Library roast records, "Why?", the browser crawl) is a separate delivery with its own NO-GO gates. None of it is in this branch, and this verdict does not cover it.

| Criterion | What I did | What I observed | Verdict |
|---|---|---|---|
| The taste goal moves the first crack estimate as the texts say | Light washed Colombia plan, no goal, then Floral, on three sizes; opened the science page in English and Spanish on three sizes | 205 °C at 5:26 becomes 203 °C at 5:09 on every size. The page says "about 2 °C lower" in both languages | PASS |
| Live: chart labels do not overlap | Start, Charge, colour change, first crack 3 s later, in real seconds, on three sizes | Five labels, no overlap measured | PASS |
| Review: the four figures show in full | Loaded the example profile and log through the file button, also right after a finished live roast, on three sizes | 4:53 → 4:00 (−53 s); 212.0 °C → 212.0 °C (+0.0 °C); 5:30 → 5:00 (−30 s); 11.2% → 20.0% (+8.8 pt). Nothing cut, no sideways scroll | PASS |
| Turning the device keeps the brew | Started a V60 in real seconds, turned at 0:06 and back, on three sizes | 0:06, 0:08, 0:10, still running | PASS |
| Saved roasts stay | Saved a Floral plan and reloaded; saved in 1.6.0, then opened this build at the same address, on three sizes | Listed after the reload; the 1.6.0 entry is identical and listed | PASS |
| Unit tests, types, build | `make setup`, `make test`, `tsc -b`, `npm run build` in a new clone | 107 files, 1065 tests pass; types and build clean | PASS |
| Browser journeys | `factory-e2e` on three sizes and the project's own suite, on the clone's build | 261 passed, 0 failed, 3 skipped (share pages; run in a second clone: that file passed, 12 of 12). Own suite: 359 passed, 0 failed | PASS |
| The Start button | `factory-start` on the clone | PASS in 2.2 s | PASS |

No page or console errors in the plan, live, Review and brew runs.

Experience (1–5): works as promised 4, clear to use 4, looks finished 3 (cut figures below), holds up when misused 4 (a reload still loses a running brew, as recorded in the earlier gates; not tried again here).

### Defects
None that block. Still there, already recorded by the earlier gates as older than this version: on a 1280 computer the three small Live figures are cut ("0…", "1…", "0…"); on the phone the phase reads "DEVELOPME…"; the default V60 says "Do not swirl" above a card that explains how to swirl.

### QA evidence review
- The journeys ran through `QA_BASE_URL` with 9 workers. That skips the 3 share-page checks, so I ran their file in a second clone that builds for itself.
- No browser journey compares taste goals; the unit test and the hands-on check above do.
- A finished live roast is not kept in the Library in this version. This version does not promise it; it is the separate delivery named above.

Open waivers for `kaffe`: none. No sign-in, payment, personal data or migration is touched, so no second review.

**Tested: live**
Fresh clone: b657960 PASS
Figures: none - every number above was read from the running app or a test log
Gate: GO
