# Retro — screen stays on during a brew (Kaffe 1.5.1)

Delivery: the brew timer keeps the screen awake from opening the timer to closing it, and lets it go after 10 untouched minutes on a stopped clock or after a cold brew longer than 30 minutes.

Cards: build t_cf458cd3 → QA t_469e4503 → QC gate t_8d19e046 → release t_341eada8
Build under test: 6aa5ecd on dev, compared with 9cc3bbf (before the change)
Operator's decision on the release card: push the fix branch and open a PR to main; the operator validates and merges. Not live yet — Pages source must be set to "GitHub Actions" before merging, or the site may show a blank page until the deploy replaces it.
Gate result: `factory-gate` GO → delivery **GREEN**

## Answers

### 1. Did the screen stay on, on the operator's own phone?

Not proven — nobody has tried it on a real phone yet. QA ran live against headless Chromium on computer, tablet and phone profiles (42 journeys, all pass). QC exercised all three sizes, including one full 2:30 V60 in real seconds, untouched, on each size. Both documents state the limit explicitly: a test browser cannot show that a real iPhone or Android screen stays lit, and a phone may refuse the lock (low battery, power saving) so its own auto-lock applies.

The outstanding step is the operator's phone check named on the release card: open the published link, set auto-lock to 30 s, start a 2-minute brew timer, switch apps and return; if the screen turns off, report the phone model and system version.

### 2. If it still turned off: which phone and system version, and is a visible notice worth an `[idea]` card in triage?

Unknown — no phone check has happened, so there is no phone model or system version to report. If the operator's check shows the screen turning off, record the phone model and system version, then decide whether a visible notice ("keep your screen awake while the timer runs") or another method is worth one `[idea]` card in triage; a notice needs a design review (ui-ux). Not filed now because the check hasn't happened.

### 3. SPECS.md B3 "the screen stays awake" is `pass` while no test checked it. Are there other promises like that?

Closed in this delivery: the build card gave B3 its tests — `src/brew/lib/brewTimer.test.ts`, `src/brew/lib/timerCues.test.ts`, `src/shared/lib/wakeLock.test.ts`, `e2e/brew-wake-lock.spec.ts` — so B3 no longer reads "no test". What remains unproven is the real-world effect: those tests verify the app takes and releases the wake lock in a test browser; no test browser can prove a real iPhone/Android screen stays lit (documented limit in VALIDATION.md; the operator's phone check is the outstanding step).

Scanning every other `pass` entry in SPECS.md (S2, S4, S6, S7, B1–B15, R1–R12, Sh1–Sh6, I1–I3): each lists test files, so none lacks tests the way B3 did. The closest parallel is S7 "never in the published app" — a deployment claim about dev-only code, tested by where the code lives, not by publication. S5 "Nothing leaves the device" is `no test` (architectural; verified by absence of network calls) — never claimed as `pass`. Result: no other `pass` promise outruns its tests; B3's real-phone effect is the one `pass` the suite cannot prove.

## What worked

- Wake-lock take/release fully covered: A1–A7 and B1–B4 plus roast R1, all PASS on all three sizes. Negative controls confirm the tests catch the old build (before the change, A1–A5 and B2–B4 fail on all three devices).
- Fresh clone reproduces the release: `make setup`, `make test` (1028 tests), `make e2e` (285 browser tests), `factory-start` PASS (2.1 s).
- QC gate GO with no defects from this delivery; `factory-gate` GO; 42/42 e2e journeys pass; layout and structure checks pass.

## What failed / what was slow

Nothing failed in this delivery and nothing was slow. QC's experience score "holds up when misused: 3" comes from two older faults, not from this change.

## Old faults found during this delivery (not from this change — identical in 9cc3bbf, not blocking)

QC found two pre-existing faults, both going to the CEO in one `[idea]` card in triage:

1. Rotating a tablet mid-brew resets the clock to 0:00 and loses the brew (happens when width crosses 1024 px; a 412×915 phone keeps its clock). Evidence: `shots/rotate-old.png`, `shots/rotate-new.png`.
2. "Drawdown done" shows the wrong time after Jump here (says 1:20 with the clock at 2:03; `jumpTo` in `BrewTimer.tsx` does not move `startPerf`).

## Repo hygiene

- Tests green: `make check` pass (105 test files / 1028 tests), `make e2e` 285 passed, `factory-gate` GO.
- `.gitignore` present; generated evidence under `qa-artifacts/` is not committed.
- Only `RETRO.md` is committed by this card. The uncommitted `design/prototype/*` and `design/*` changes belong to the restyle design card (t_e7137e43) and are left untouched.

## Follow-up ideas (triage — operator OK required)

- `[idea] Fix: tablet rotation resets the brew clock to 0:00; "Drawdown done" shows the wrong time after Jump here` — one triage idea card filed from this retro covers both pre-existing defects; evidence in VALIDATION.md (QC gate t_8d19e046, defects section); neither blocks the 1.5.1 release.
- Conditional, not filed yet: if the operator's real-phone check shows the screen turning off — phone model and system version to be reported by the operator — then a visible "keep screen awake" notice or another method; needs a design review; one `[idea]` card in triage.

Decision: delivery **GREEN**. No harness card: no card of this delivery blocked, crashed or needed a fix card from validation.

Next for the operator: the phone check on their own device, then merge the PR (setting Pages source to "GitHub Actions" first). If the screen turns off on the phone, the conditional notice idea above becomes the natural next slice.
