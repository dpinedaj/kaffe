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

# Retro — restyle, three colour styles, new logo and icon (Kaffe 1.6.0)

Delivery: Kaffe looks new and works the same. Honey latte is the default; Coffee cherry and Kaffe green are in the app menu under "Colours", each by day and by night. The logo follows the style; the installed icon is a fixed cream bean on mocha.

**Result: GREEN. The restyle is live** at https://dpinedaj.github.io/kaffe/ (1.6.0, pull request #79, `e2226cf` on `main`), because the operator chose "Publish now". `dev` was not pushed.

Cards: design t_8680fffa → builds t_5165d4e0, t_0f2ea70c → design review t_34a53087 (fixes t_44caf583, t_82596fcc) and QA t_6ffbaca2 (fix t_b91ac202) → QC gate t_49e9c8c3 → release t_fd5eab16 (second QC gate t_7294cd50).

## Why GREEN

- `factory-gate`: GO, run again for this retro. QC gave GO twice; no waivers.
- Run again for this retro: 1052 unit tests pass, typecheck passes, the live address answers, working tree clean, no generated files in git.
- From QC, not run again here: 165 factory journeys and 314 project browser tests pass on `01ab2e8`; only `VALIDATION.md` changed after it. 108 screens showed no change in words or layout.

**Not proven:** Safari, a real iPhone or Android phone, and how an installed copy behaves on a real phone. QC did test the 1.5.1 → 1.6.0 update in Chromium.

## The operator's decisions

- Mocks v4: changes requested. The layout was right, but the new style could not be seen. Asked for two colour directions on one screen first.
- Mocks v5: picked "Honey latte". v6: added the other two styles and the "Colours" setting. v7: approved, with app icon 3.
- Release: "Publish now".

## What worked

- Two directions on one screen (v5) got a clear choice in one round.
- Both builds took 71 minutes together, because the approved mocks came with real tokens.
- Comparing old and new builds element by element proved "same layout" with numbers.
- The release branch kept the new design pictures (264 MB for v7 alone) out of the public repo.

## What failed or was slow

- **Design took over 13 of the 20 hours**, including waits for review and a usage limit. v4 restyled every screen before anyone had agreed on the look, and was sent back. One run also hit the 120-minute limit and another ran out of turns.
- **Three small fix cards.** The Roast date field had no focus ring; its fix was too broad and gave two other date fields a second ring; the Close link was too faint in Kaffe green by day.
- **QA's first run stopped at 120 minutes**, and the shared `node_modules` was emptied during testing. The likely cause, not confirmed, is a temporary copy that linked to it.
- **A second QC gate was needed** only because the version and changelog were committed after the last browser run.

## Lessons

1. A restyle shows two directions on one screen first. The other screens wait for the operator's pick.
2. Commit the version and changelog before the final browser run and QC gate.
3. A temporary copy of a project gets its own `node_modules`, never a link to the real one.
4. A shared style rule is checked on every element it matches, in every colour style, before the build card closes.

## Open points

- The operator's phone check: glass top bar, logo, banner, and the screen staying on during a brew (still open from 1.5.1).
- Factory documents and design pictures (about 145 MB in `design/`) have been public on `main` since #77 and #78. Removing them needs the operator's decision. Until then, never merge `dev` into `main`; release from a branch.
- The operator's side asked to keep AI co-author lines out of the public repo. The 1.6.0 commit has one, as #77 and #78 already did.

## Next

- The project goal, a better roast model and roast page, is **not met** by this delivery. The next step is the existing card t_883b961c, starting from the new tokens in `src/index.css`. Its scope needs correcting first; the evidence is in a comment on that card. No duplicate filed.
- QC's small findings are in t_ffdb5f4b, also waiting for the operator.
- One team-tuning card is filed, because cards in this delivery blocked, timed out and needed fixes.

# Retro — small polish after the restyle (goes out with Kaffe 1.6.1)

**Result: GREEN. Not live yet.** The fixes are on `dev` (`6a11937`) and wait for release 1.6.1, together with the brew timer fixes. Release card t_4b711352 asks the operator before publishing. The live site is still 1.6.0.

Cards: idea t_ffdb5f4b → build t_44bb1e42 → QA t_ca6ad188 (fix t_902df237) → QC gate t_c3690b1c.

## What changes for users

- The tick follows the colour style and theme you pick, also when the browser cannot save them.
- Kaffe opens when the browser blocks site data. Before, the page was blank. QA found this older fault; it is not in the 1.6.1 changelog.
- "Why?" is easier to tap, and nothing around it moved.
- Screen readers say which language is chosen.
- `design/tokens.md` now has the right sheet header value (0.92).

## Why GREEN

- `factory-gate`: GO, run again for this retro. No waivers.
- Also run again: 1059 unit tests, the typecheck, the project's 10 polish browser tests, and QA's 42 polish journeys (14 each on computer, tablet and phone) on a copy of `6a11937`. All pass.
- From QA and QC, not run again: the full 261 factory journeys.

**Not proven:** Safari, a real phone or tablet.

## What failed or was slow

- **The build card's criterion was incomplete.** The CEO described blocked storage as "`getItem` throws". Some browsers deny `localStorage` itself. QA tested that case and found the blank page, which cost one fix card and a second QA run.
- **The gate record is mixed up.** t_c3690b1c renamed the 1.6.1 timer gate's section (t_1c9bc5b7) in `VALIDATION.md` instead of adding its own. The table is the timer gate's evidence, which also covers the polish, and t_c3690b1c left no evidence folder. The timer gate's original text is in `3b4f423`. This is why the polish journeys were run again here.
- Two runs stopped on a usage limit and were retried (about 40 and 33 minutes).

## Lessons

1. "Storage blocked" means three cases: writing fails, reading and writing fail, and touching `localStorage` fails. Test each from a fresh page load.
2. Each QC gate adds its own section and names its own evidence folder.

## Open points

- The two phone faults, overlapping labels in Live and cut numbers in Review, are being fixed in t_51c8a582, under the approved roast idea t_883b961c. They have their own QA and gate, so they are not part of 1.6.1.
- `design/restyle.css` still says 0.84. Making `design/tokens.md` again from it would undo the 0.92.
- "Why?" on the roast result opens behind the Result sheet, as in 1.6.0. QC filed an idea for it.
- One team-tuning card is filed for the gate record and the storage check. No new idea is filed.
