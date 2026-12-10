# Live roast and first-crack listening

The **Live** screen (Roast section) is a glanceable roast companion. Pick a profile (from the library, or "Roast this now" in Studio or Library) and step through one primary button: **Start** (session, optional mic) → **Charge** (clock starts) → **Mark first crack** → **Done** (summary). The clock and plan work without a microphone.

## Plan
From the profile curve: yellow = time the roast curve reaches 150 °C; expected first crack = time it reaches `expect_fc`; planned end = `designEndTime` at `recommended_level`. Target DTR = (end − crack) / end. After you mark crack, live DTR = (now − mark) / now and the "end about" time = mark / (1 − target DTR). The curve is the plan; there is no live temperature.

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

## Privacy
Audio is analysed on the device and never stored or sent. Only a one-per-second level trace, alerts and marks are saved in `localStorage` (`kaffe.listenSessions`, last 30) and can be exported as JSON. The Overlay shows a "Listening session" line when a saved session matches a log's `roast_date` (±10 min of charge).

## Scope
Kaffe does not control the roaster. You press first crack on the roaster; with firmware "Dial in using DTR" that press sets development. The alert and mark are for your own record and comparison.
