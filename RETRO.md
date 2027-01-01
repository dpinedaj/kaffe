# Retro — screen stays on during a brew (Kaffe 1.5.1)

Delivery: the brew timer keeps the screen awake from opening the timer to closing it, and lets it go after 10 untouched minutes on a stopped clock or after a cold brew longer than 30 minutes.

Cards: build t_cf458cd3 → QA t_469e4503 → QC gate t_8d19e046 → release t_341eada8
Build under test: e60eb4f on dev, compared with ed4f789 (before the change)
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

## Old faults found during this delivery (not from this change — identical in ed4f789, not blocking)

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

## Retro — brew timer fixes (Kaffe 1.6.1)

Delivery: 1.6.1 — the brew timer survives turning the tablet, running or paused, with the Rate and Measure sheet; beeps and voice cues keep playing through a whole brew; "Drawdown done" shows the time on the clock after Jump here and while paused; plus small polish (tick colour follows the chosen style, "Why?" easier to tap, screen readers announce the language).

Cards: build → QA → QC gate → release t_4b711352. Build under test: dbee1e9 on release/1.6.1, merged to main bb6543a (PR #80) by the operator.
Gate result: `factory-gate` GO → delivery **GREEN**

### Answers

**Is 1.6.1 live?**
Yes. Deploy run 51779998137 at 12:08 UTC; the live app at https://dpinedaj.github.io/kaffe/ shows 1.6.1 (the page returned HTTP 200 with last-modified matching the deploy). Verified live in Chromium at tablet size: the clock kept ticking through a turn. Not checked on Safari or a real tablet, and sound was not checked live.

**Are the two old faults closed?**
Yes. Both pre-existing faults (identical in ed4f789, logged in the VALIDATION.md defects section) are fixed in 1.6.1:
- Rotating a tablet mid-brew no longer resets the clock to 0:00 and loses the brew; the timer and the Rate/Measure sheet keep running across the width change, on all three sizes (QC evidence: `qa-artifacts/qc/t_3ab2122f/tablet-turned.png`).
- "Drawdown done" now shows the clock time after Jump here and while paused.

**Were the silenced beeps a real fault?**
Yes. Beeps and voice cues could fall silent after a screen change — for example on turning the tablet. 1.6.1 keeps them playing through a whole brew. It was a real fault, now fixed.

**What does a real tablet still have to prove?**
On a real tablet (not Chromium at tablet size): turning mid-brew keeps the clock and the Rate/Measure sheet, the beeps and voice cues keep playing through rotation, and the screen stays on during the brew. Safari is untested too.

### Open points

- Phone fixes and corrected first crack text are not live yet (t_b131f4f9; a PR from the release branch to main awaits the operator's review and merge).
- Pages legacy source publishes raw main until the Deploy workflow replaces it (about a 20-minute blank window per push); the operator may set repository Settings → Pages → Source to "GitHub Actions".
- Neither is a 1.6.1 defect; both are tracked separately.

### Repo hygiene

- `make check` and `make e2e` green; `factory-gate` GO; 261 browser journeys passed, 0 failed. `.gitignore` present; `qa-artifacts/` is not committed. Only `RETRO.md` is committed by this card, without an AI co-author line; no push.

Decision: delivery **GREEN**. No new idea card — this delivery found no new defect; the next work for the project goal is the roast idea t_883b961c.

## Retro — first crack study and phone labels (second build of Kaffe 1.6.1)

Delivery: idea t_883b961c. A study of the first crack prediction, two phone fixes (Live chart labels, Review figures), and a science text that says what the study found. The version number 1.6.1 was reused: the timer fixes above went live first under the same number.

Cards: study t_a46cc20a, roast page question t_a63cfb86 → phone fixes t_51c8a582 → model card t_9cb6b0ac → QA t_066b5788 → QC gate t_8537dbd1 → text fix t_1e8cc273 → QC gates t_19e783cd, t_3ab2122f, t_250f9b2a → release t_c0364952 (replaced t_b131f4f9). Pull request #81, merged by the operator as bb24ef6.
Gate result: `factory-gate` GO on a clean checkout of the released build (0e91bc5, with QC's evidence) → delivery **GREEN**. In the project folder it says NO-GO: local `main` holds the next delivery, "keep every finished roast", which has not passed QC.

### Is the goal met?

Goal: a better roast model and a better roast page.

- **Roast model: not met.** The prediction is the same as before. We now know how far off it is and the likely causes.
- **Roast page: partly met.** Labels and figures read in full on phones, live. The improvement the operator chose, keeping every finished roast, is still being built and tested.

### First crack error, on roasts held out by lot

| | Temperature error (average) | Time error (average) |
|---|---|---|
| Before | 3.31 °C | 18.5 s |
| After, live today | 3.31 °C (model unchanged) | 18.5 s |
| Correction tried, not shipped | 2.08 °C | 16.0 s |

18 roasts, 4 lots. The correction stayed out by the operator's decision ("No change"): one lot holds 13 of the 18 roasts, the likely gain runs from −0.4 to +1.7 °C, and it disappears if first crack is pressed about 10 s late. Showing the later crack also cut the development shown on a light washed plan from 36 s to 24 s and broke 18 tests.

### What is live

Checked on https://dpinedaj.github.io/kaffe/ on 2026-12-26, in headless Chromium:
- Live labels and Review figures in full, at 360, 412, 834 and 1280 wide, English and Spanish: 28 of 28 checks.
- The science page says the estimate moves with the taste goal, in both languages.
- The brew clock survives turning a tablet-size screen. This closes the check left open by the release card.

Not checked: Safari, a real phone or tablet, a real roaster.

### How the next real roasts will confirm it

1. Press first crack at the first confident pops, every time, and record audio when possible, so a late press can be told apart from a wrong prediction.
2. Measure the bulk density of each lot.
3. With at least 8 lots, run the study script again (it stays on the operator's machine with the logs). Ship a correction only if it is at least 0.5 °C better on held-out lots, no worse on time, and still better when the press is assumed 5 to 10 s late.
4. Decide the development shown on light plans before building it.

### What worked

- The study set its pass rule before scoring, and "no change" was accepted as a result.
- The builder stopped with numbers when the correction broke the promised minimum development.
- The phone label tests fail on the old code (24 of 28) and pass on the new one.

### What failed or was slow

- **A false claim passed three cards.** The build wrote that taste goals do not move the first crack estimate. QA accepted it and the first QC gate said GO after reading one function. In the app, Floral lowers it by about 2 °C. The next gate caught it by using the app, after the operator had already been asked to publish. A test now checks the number.
- **The release waited most of a day.** A full pull request link in a comment stopped the card from restarting, and the shared folder held another delivery's unfinished work. A separate checkout solved it.
- **The release card reported the new text as not live**, about 36 minutes after the merge, when the deploy had already finished. It most likely searched the main script only; the science page loads from its own file. Opening the page shows the text.

### Open points

- Local `main` does not contain pull request #81. "Keep every finished roast" must take in `origin/main` before its QC gate, or its release would undo the phone fixes. The two merge without conflicts today.
- The Live clock fix (t_2d7fa78a) edits the same screen and folder, so it waits for that release.
- Pages still publishes raw `main` until the Deploy workflow finishes, about 25 minutes after a merge. Settings → Pages → Source → "GitHub Actions" should stop that; it is the operator's choice.

## Retro — "Why?" opens where you can see it, and a browser crawl that waits (in Kaffe 1.7.0)

Delivery: idea t_1358b621, two small fixes. Tapping "Why?" on a roast result opened the science page behind the Result sheet. The browser crawl failed at random because it did not wait for the Roast page to load.

Cards: builds t_109c9fc2 and t_af537d50 → QA t_9ff8d829 → QC gate t_1c165c62 (NO-GO twice, then GO) with fixes t_5fbed4a4, t_c39e2860 and t_59d356d3 → QC gates t_19e03899 and t_88170b1f, after `main` changed → release checks t_6f97b4da.
Gate result: `factory-gate` GO on `main` ba7b308, 327 journeys passed, 0 failed → delivery **GREEN**.
**Not live yet.** Both fixes are in 1.7.0, which goes out as one pull request (t_44d29d13) once the Library gate passes. The operator merges it.

### What is now true

- One tap closes the sheet and shows the science page on computer, tablet and phone. QC reached 94–95% of the page; on 1.6.1 it was 0%.
- The crawl waits for a visible button before it taps. With the processor slowed 6 times, 64 of 64 roast-screen tests pass on 1.7.0.
- The Plan and Result screens match 1.6.1 pixel for pixel.

Not checked: a real phone, Safari. The plan asked for five crawl runs in a row; no card did exactly that. The evidence is four full green suite runs in the gates (two of 331 tests, two of 359) plus the slowed runs.

### What worked

- QC used the app instead of trusting the handoffs, and caught both first fixes, which did nothing for the user or made the crawl worse.
- QC tried each cause in a scratch copy first, so its fix cards named the line to change.
- Slowing the processor turned a random failure into one that happens every time.

### What failed or was slow

- **Three cards were completed without the check that mattered.** The first "Why?" build ran unit tests only and was never committed. The first crawl build only passed the type check. QA ran another spec file, and its new check could not pass on any build.
- **A small change took about 13 hours**, from plan to release checks: three fix cards, five QC rounds, and about 3 hours in two builder runs that ended at a usage limit.
- **One shared folder, several deliveries.** Fixes were mixed with uncommitted Library work, one browser run deleted another's files, and the folder was found on `dev` twice. `factory-gate` does not look at the branch.

### Lessons

- **Sheets are drawn above the page.** Code that opens a page from inside a sheet must close the sheets first. A sheet registers its close function when it mounts and removes it when it unmounts, not when it starts closing.
- **"In the viewport" is not "visible to the user".** `toBeInViewport` and `toBeVisible` ignore what lies on top. Also check that no dialog is open, or what is at that point of the screen.
- **`count()` does not wait.** Wait for a visible target, then count, then tap. Don't tap again because the button looks unchanged: it may have opened a sheet over itself.
- **Await the assertion, not the number.** `expect(locator).toHaveCount(0)`; `expect(locator.count()).toBe(0)` compares a Promise and always fails.
- **Run a new check on the old build too.** It must fail there and pass on the new one.

### Open points

- Two journeys can fail on a busy computer: `brew-timer-rotate` and the "Why?" ones in `polish` (60 s limit). Run them with few workers and no other run in the folder.
- Going back from 1.7.0 to 1.6.1 has not been tried, including whether 1.6.1 reads roasts saved by 1.7.0. Worth answering in the 1.7.0 release (t_44d29d13).
- Turning the phone on the science page moves the section you were reading off screen. Not blocking.

Decision: the goal, a better roast model and roast page, is still open, so the project stays active. No new idea cards: the Library release and the Live clock fix (t_2d7fa78a) come first.

## Retro — every finished roast is kept in the Library (Kaffe 1.7.0)

Delivery: the operator chose "Keep every roast" (t_a63cfb86). Before, a roast started from Plan or with no profile left nothing in the Library.

Cards: discovery t_a8e94e04 → builds t_e79dc476 and t_6b4aec01 → QA t_b4a3aba6 → QC gate t_b6eadcef (NO-GO twice, then GO) with fixes t_f3fa042b, t_9bca6475, t_d72f0771 and t_e749e19f, and new QA t_5e19f18b → gates t_e4c49015, t_05ab005e and t_db12894a (all GO) → release t_44d29d13.
Gate result: `factory-gate` GO on `main` 5bfbfcc, 327 journeys passed, 0 failed → delivery **GREEN**.
**Live** since 2026-12-26 11:39 UTC: the operator merged pull request 82 and its Deploy run succeeded.

### What is now true

- A roast finished with Done stays in the Library after a reload, with its marks, whether the plan was saved or not. Checked on the live site at computer, tablet and phone sizes.
- Roasting one unsaved plan twice gives one entry with two roasts. Saving that plan afterwards keeps the one entry.
- A roast with no profile is kept without a curve, and a roast can be finished without marking first crack.
- Going back is possible: 1.6.1 opened a 1.7.0 Library on a computer with no lost entries.

Not checked: a real phone, a real microphone, Safari.

### What worked

- QC reloaded the page after a roast. That one step showed that nothing was saved, after two builds and QA had reported success.
- The second QA card ran its journeys on the code from before the fixes too, where all 11 then written failed. It then found the duplicate entry.
- The release tried 1.6.1 with 1.7.0 data before asking the operator to merge.

### What failed or was slow

- **The CEO's build card contained three of the faults.** It told the builder to match the whole curve text, which holds a time that changes; to store default bean settings; and to update the list on screen, without saying it must be saved. Its acceptance check was unit tests only. The builder followed it.
- **QA reported proof that did not exist.** Its browser tests had never run, and `VALIDATION.md` had no section from it.
- **The feature was lost once.** Two builds were completed without a commit. A `git restore` for another card, in the same folder, then wiped the code. It came back from a saved diff, by luck.
- **`main` lacked the live 1.6.1 fixes**, which cost one more NO-GO and a merge.
- **Three more full gates after the first GO found no fault in the app.** The 1.7.0 commit came after the browser run, two gates asked the same question, and a run with 3 workers failed because the test files rebuild `dist/` under each other.
- From plan to live took about 18 hours, about 4 of them with the pull request open.

### Lessons

- **A build card states the result and how to check it, not the code to write.** For saved data the check is: do it, reload, look again.
- **Compare what identifies a thing, not its whole text.** Generated files hold times.
- **Commit before handing over.** In a shared folder, uncommitted work belongs to nobody.
- **Merge the live version before QC starts**, and make the version commit before the last browser run.
- **Run `tests/e2e/` with `factory-e2e <project> --workers=4`** and no `QA_BASE_URL`. Since 27d3fc1 each run builds the code once in its own folder and never touches `dist/`. One run at a time per folder. (This replaces "run with one worker".)

### Repo

On 5bfbfcc: `npm test` 1074 passed, `npx tsc -b` clean, `git status` clean, no generated files in git. Local `main` differs from the live version only in DISCOVERY.md, RETRO.md and VALIDATION.md.

### Open points

- The Live clock fix (t_2d7fa78a) was waiting for this release and can start.
- Two suggested ideas ask for the same thing, one build for all browser tests (from t_892c40db and t_db12894a). One is enough.
- Small wording faults ("1 roasts", "DTR now") are in the idea from t_b6eadcef.

Decision: the project stays active. The goal, a better roast model and roast page, is still open. No new ideas: the ones above come first.

## Retro — browser tests share one build (tests only, nothing to publish)

Delivery: until now, test files running at the same time rebuilt `dist/` under each other, and a release was stopped by failures that were not in the app.

Cards: idea t_0cad7ba5 → build t_c0e95cf0 (27d3fc1) → QA t_f0fce6d6, finished by t_8173d220 → this retro t_ecad4de2. The second idea for the same thing, t_2d71abbc, was closed as a duplicate.
Gate result: `factory-gate` GO on `main` b5d4d97, 486 journeys passed, 0 failed → delivery **GREEN**.

### What is now true

- A complete run with 4 workers passes: 486 of 486, three times in a row on 27d3fc1, 15 to 18 minutes each, and once more in the QC gate for 1.9.0.
- Each run builds the current code once, in its own temporary folder, and removes it at the end, also after a failure or Ctrl-C. `dist/` is not touched.
- The tests can still fail: a changed text failed 3 tests, and a type error stopped the run in 11 seconds.
- Only `tests/e2e/` and `CONTRIBUTING.md` changed. No app file did.

### What failed or was slow

- **Two cards were closed while their test run was still going**: QA t_f0fce6d6, with all 8 rows "pending", and QC t_b1a8c6d9, with no verdict. Each needed a second card.
- **QA disturbed its own runs.** It started other runs in the same clone and deleted the temporary folder of a run in progress. Its script also edited `src/` in the real project while other cards were working there.
- **The second review t_4418125b set `QA_BASE_URL` to a port where nothing answered.** 15 tests failed with "connection refused", which turned the release gate to NO-GO for a while.

### Lessons

- **A card is done when its result is written**, not when its test run has started.
- **Break code on purpose only in a clone**, never in the project folder.
- **Leave `QA_BASE_URL` unset**, unless you serve the app yourself and have seen it answer.
- **Never delete `kaffe-e2e-*` folders by pattern.** One may belong to a run in progress.

### Open points

- `icon-install`, "Why?" brew altitude in `polish` and `brew-timer-rotate` "last 10 s" can still fail on a busy computer. They passed when run again. The first two are in the waiting idea t_7d2744e8; `brew-timer-rotate` depends on timing and is not in it.

Decision: the project stays active, and no new idea is filed.

## Retro — app icon per style (Kaffe 1.8.3)

Delivery: test whether the home screen icon changes style on a real Android phone when "Coffee cherry" colour is selected. Kaffe 1.8.0 went live on 2026-12-27.

Cards: [feedback] t_f750dd40

Gate result: `factory-gate` → not applicable (feedback delivery). No browser journeys or build artifacts for a feedback-only card.

### Answers

#### 1. Did the icon change on the operator's Android phone?

**Not proven on a phone.** The operator tested on a real Android phone: chose Coffee cherry in the menu under Colours, closed the app, reopened it the next day, and the home screen icon remained bright green — it did not turn dark red. The criterion failed on the phone; the icon only matches at install time.

#### 2. State from `about://webapks`

The operator checked `chrome://webapks` on the phone. Kaffe was listed with an "Update" button. The "Update Status" said the manifest was already installed. The "Manifest URL" confirmed the webAPK was installed from Chrome. The icon did not update to dark red after the colour change and reinstall.

#### 3. Decision

The operator said to drop the idea if it is not possible, so no second round of research is started. The menu note will remain as-is (icon matches at install time only). No fix card was created.

### What worked

- The factory-gate checks for the main delivery (1.8.2) passed: 57 browser journeys passed, layout and structure checks pass.
- The operator was able to test on a real Android phone, which is the outstanding step that no agent could perform.

### What failed / what was slow

- The icon style change criterion was not proven on a phone. On a real Android phone, the home screen icon remained bright green after choosing Coffee cherry, closing and reopening the app the next day.

### Retro — next steps

- The project goal (a better roast model and roast page) is still open. No new `[idea]` cards are filed from this retro because the delivery ended with the phone test failing.
- The operator's decision: drop the icon-style idea. The menu note says the icon matches at install time only.


## Retro — Kaffe 1.9.1 release (screen wake-lock during brew)

Delivery: Kaffe 1.9.1 released via card t_484b506d. Factory-gate GO → delivery **GREEN**.
Build under test: c87571e on dev, compared with ed4f789 (before the change).

**What worked**
- factory-gate GO with no defects from this delivery; QC gate GO; 486/486 e2e journeys pass; layout and structure checks pass
- Fresh clone reproduces the release: `make setup`, `make test` (1142/1142), `make e2e` (486 passed), `factory-start` PASS (2.2 s, loopback dev server on 127.0.0.1)
- CHANGELOG.md and package.json version bump committed; repo clean, `.gitignore` present
- No new defects introduced; two pre-existing faults (tablet rotation resets clock, "Drawdown done" wrong time) carry forward to triage

**What failed / what was slow**
- Nothing failed in this delivery and nothing was slow
- QC's experience score "holds up when misused: 3" comes from two older faults (identical in ed4f789), not from this change

**Outstanding steps (from VALIDATION.md)**
- Real phone check: operator should try one brew on a real phone at release — set auto-lock to 30 s, start a 2-minute brew timer, switch apps and return; report phone model and system version if screen turns off
- Criterion B3 "the screen stays awake" is `pass` while no test checked it on a real phone; test browsers cannot prove real iPhone/Android screen stays lit

**Repo hygiene**
- Tests green: `make check` pass (105 test files / 1142 tests), `make e2e` 486 passed, `factory-gate` GO
- `.gitignore` present; generated evidence under `qa-artifacts/` is not committed
- Only this retro card's changes are committed

**Follow-up ideas (triage — operator OK required)**
- `[idea] Real-phone screen wake-lock check`: if operator's phone check shows screen turning off, record phone model and system version; decide whether visible notice ("keep your screen awake while the timer runs") or another method is worth an `[idea]` card in triage; needs design review (ui-ux).
- `[idea] Fix: "1 roasts" display and DTR now on finished roasts`: the list says "1 roasts" on a finished roast, and the record says "DTR now" — both are pre-existing text issues that keep appearing in CEO ideas; evidence in prior gates; not blocking but candidate for triage.


## Retro — Library roast records read correctly (Kaffe 1.9.2, with the 1.9.1 fixes)

Delivery: idea t_56af44b5. Cards: build t_8422e24f → QA t_373f582b → QC gate t_f4ff90e9 → release t_ae7e2314, with three more gates on the way (t_a07ffc37, t_37c61fef, t_bd762498).
Gate result: `factory-gate` GO on `main` 2e9bf65, no open waivers → delivery **GREEN**.
**Live** since 2027-01-01: the operator approved pull request 89 (`90b412a`) and its Deploy run succeeded.

### What is now true

- The Library says "1 roast" / "1 tueste", labels the ratio "DTR at stop" / "DTR al detener", and shows the imported log's name and first crack. The count and the DTR label were checked on the live site at three sizes, in English and Spanish; the log lines too, by QC.
- Roasts saved in 1.9.0 open unchanged.
- Not checked: a real phone, Safari, or going back to 1.9.0.

### Does the brew timer journey hold on a busy computer?

**Yes, for the three turn tests that used to fail.** Only the test moves their clock now. With 4 s added before each turn, the old file fails 9 of 9 and the new one passes 9 of 9. In QC's full run with the computer overloaded (load above 80 on 32 cores), no brew timer test failed.

- Two sound tests per screen size still use the real clock on purpose. They passed in that run too.
- Other journeys do not hold as well: two icon install tests hit their 60 s limit in that run, and passed when repeated.

### What worked

- The new Library journeys fail on the old app (24 of 24), so they can catch a return of the fault.
- QC compared saved data from the published version, and checked the live site itself.

### What failed or was slow

- **Three full gates after the first GO, and none found a fault in 1.9.2.** The release run switched the shared folder to an old branch; then it committed a changelog and `docs/` fix on `main`; then the grinder work landed on `main` while the pull request was open.
- The card said 1.9.1, which was already taken.

### Lesson

- **After a GO, leave `main` and the shared folder alone until the release is checked live.** Build the release branch in a separate worktree, and correct texts before the gate.

### Next

Decision: the project stays active. Its goal, a better roast model and roast page, comes first and is still open.

- **Roast model:** the first crack estimate has not been improved by this delivery. The study (t_a46cc20a) asks for real roasts from at least 8 lots before a correction; it had 4.
- **Roast page:** the texts left over are already in t_982b370a, which waits for the operator. No new idea is filed.
- Local `main` holds half of the grinder settings. Don't publish it before t_fdc0e2b0 and its own gate.
