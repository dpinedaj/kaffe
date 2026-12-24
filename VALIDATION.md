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
