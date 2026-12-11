# Live roast and first-crack listening

**Roast mode** of the roast workspace (Plan | Roast | Review) is a glanceable roast companion on the shared chart. Pick a profile (from the Library, or "Roast this now" in Plan or the Library layer) and step through one primary button: **Start** (session, optional mic) → **Charge** (clock starts) → **Mark first crack** → **Done** (summary). The clock and plan work without a microphone. **Stop listening** ends the session at any point and turns the mic off. The session keeps running while another mode is open (so an alert can bring Roast back); meanwhile a bar at the bottom says the roast is listening, with **Open** and **Stop listening**.

## Plan
From the profile curve: yellow = time the roast curve reaches 150 °C; expected first crack = time it reaches `expect_fc`; planned end = `designEndTime` at `recommended_level`. Target DTR = (end − crack) / end. After you mark crack, live DTR = (now − mark) / now and the "end about" time = mark / (1 − target DTR). The curve is the plan; the Live screen itself has no live temperature (see Live monitor below).

## Crack detector (`src/roast/lib/crackListen/detector.ts`)
Frames are made by `src/roast/lib/crackListen/frameMaker.ts`, which the browser runs in an AudioWorklet on the audio thread (every sample, not throttled when the tab is hidden or covered by Studio) and offline tools/tests call directly, so live and tuning numbers match. The detector is pure and incremental over 50 ms frames of high-passed (2.5 kHz, Q 0.707) RMS and peak plus broadband RMS. All thresholds are **Kaffe heuristics** (no published constants for phone-microphone crack detection) and are named constants, overridable per run for tuning:

| Constant | Value | Meaning |
|---|---|---|
| `BASELINE_S` | 30 s | Rolling median of high-passed RMS (pops excluded) |
| `POP_K` | 5 | Pop = peak ≥ 5 × baseline |
| `POP_GAP_S` | 0.08 s | Minimum spacing between pops |
| `RISE_DB` / `RISE_HOLD_S` | 3 dB / 4 s | 5 s mean RMS above baseline, sustained |
| `CLUSTER_N` / `CLUSTER_S` | 3 / 10 s | Pops needed in the window |
| `REARM_S` | 20 s | Quiet period after dismissing an alert |

An alert needs, once armed, `CLUSTER_N` pops in `CLUSTER_S` and either an active band rise or `CLUSTER_N + 2` pops. It fires once and re-alerts only after the user dismisses it ("Not crack") and `REARM_S` passes. Alerts are armed from 90 s before the expected crack (after Charge); with no profile, 180 s after Charge; with no Charge tap, 240 s after Start (preheat comes first). Only pops heard after arming count. Thresholds were tuned on two Nano 7 recordings: `POP_K` 6 missed one roast and 4 fired on fan noise; 5 alerted ~14 s before the FC press on the recording with the mic closest to the roaster, and in development (late, but no false alarm) on the one recorded with a laptop's built-in mic at a distance.

## Run screen
- **Timeline**: planned colour change (yellow, 150 °C), first crack and end on one bar, with your marks (green) and the clock. **Mark colour change** and **Mark first crack** are buttons; the mic alert, when it fires, still asks you to confirm ("Mark FC") before anything is recorded.
- **Short development warning** (Kaffe heuristic): if the planned end leaves less than `MIN_DEVELOPMENT_S` = **60 s** after the expected crack (or after your real mark, once you press it), an orange warning shows. Evidence: one Kaffe-generated profile ended 43 s (14 %) after crack against 78 to 98 s (about 20 %) in the logs that tasted as designed. Not a published constant.
- **Library**: when the roast started from a Library profile, your first-crack mark (source `mic` or `manual`), colour change, end time and DTR are stored on that entry (`roasts`, newest 20). Importing the log adds its file name and its own first crack.

## After the roast: import the log
On the summary, load the finished `.klog` with a file input, or (Chromium) **Pick sync folder**, which uses the File System Access API read-only: it walks the folder (5 levels), takes the newest `.klog` modified after the run start (minus 120 s of clock slack, a Kaffe heuristic) and reads it. The log is matched to the run by `roast_date` against the Charge time (+-10 min, same as Review mode's "Listening session" line). **Open plan vs actual in Review** opens the profile and the log as two tracks, reusing Review mode's comparison. Nothing is uploaded.

## Live monitor (`src/roast/lib/liveMonitor/`)
A deterministic, offline engine (no LLM) that consumes `LiveSample` events (`t`, mean probe temperature, optional profile temperature, RoR, power, fan). The only transport implemented is **replay**: a parsed `.klog` fed as a timed stream (speed factor, or instant for tests). There is no roaster transport: Kaffe never opens the roaster's serial port and does not control the roaster. The Live screen exposes replay only with `?live=replay` (dev/demo).

| Constant | Value | Meaning (all Kaffe heuristics) |
|---|---|---|
| `MONITOR_ROR_WINDOW_S` | 15 s | Trailing least-squares slope of mean temp (°C/min). Same width as Review mode's 15 s smoothing, but trailing because a live view cannot see the future. Needs 5 samples spanning at least half the window |
| `MONITOR_BAND` | 3 °C | Deviation band = Review mode's `DEVIATION_BAND` |
| `MONITOR_DEVIATION_START_S` | 30 s | Ignore the charge transient (same as the Review summary) |
| `MONITOR_ALERT_HOLD_S` | 10 s | Drift alert needs the deviation beyond the band this long |
| `MONITOR_CLEAR_MARGIN` | 1 °C | Hysteresis: an alert clears only at +-2 °C, then may fire again |
| `MONITOR_FC_MIN_ROR` / `MONITOR_FC_MIN_T` | 1 °C/min / 60 s | Minimum RoR and time before predicting crack |

Deviation = mean temp minus the profile temperature (the sample's, else the design curve at that time). **First-crack prediction**: time to reach the profile's `expect_fc` = (target - temp) / RoR_eff, with RoR_eff = the mean of the current RoR and the design RoR at the design crack (RoR falls toward crack, so the current RoR alone predicts too early). It stops once crack is marked or the temperature is reached. The monitor records the session as klog text (`toKlogText`, `toLog`): same header keys as the profile, `roast_date`, marks as `!first_crack` / `!colour_change` / `!roast_end`, one row per sample. Tested by replaying `public/examples/example-align-a.klog`.

## Privacy
Audio is analysed on the device and never stored or sent. Only a one-per-second level trace, alerts and marks are saved in `localStorage` (`kaffe.listenSessions`, last 30) and can be exported as JSON. Review mode shows a "Listening session" line when a saved session matches a log's `roast_date` (±10 min of charge).

## Scope
Kaffe does not control the roaster. You press first crack on the roaster; with firmware "Dial in using DTR" that press sets development. The alert and mark are for your own record and comparison.
