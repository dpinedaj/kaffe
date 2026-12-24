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
