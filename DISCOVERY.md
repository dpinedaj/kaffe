# Kaffe — discovery: Keep every finished roast in the Library

## Problem
Currently, roasts finished without saving a plan or roasts done directly via "Roast this now" or starting with no profile may not be consistently persisted or surfaced in the Library alongside all their marks (date/time, first crack, colour change, total time, DTR). Home roasters want every finished roast preserved automatically in their Library.

## Target Users
- Home roasters using Kaffe on computer (1280 px), tablet (834 px) or phone (412 px) via touch or mouse.

## User Stories
1. **Unsaved roast:** Roast via "Roast this now" without saving → the finished roast appears in the Library.
2. **Saved plan roast:** Roast a saved plan → the roast is added to that entry as a new session/roast, with no duplicate copy of the plan.
3. **No profile roast:** Start with no profile → the finished roast still shows in the Library with date and marks.

## Acceptance Criteria (Observable user outcomes across 1280, 834, 412 px devices)
1. Core journey shows the finished roast in the Library within 1s with date/time, FC, CC, total time, and DTR matching the finished screen.
2. Saved roasts survive page reload.
3. Entry shows the planned curve roasted plus rename and notes capability.
4. Saved plan keeps correct entry count when accessed from Plan and from Library.
5. Two roasts of one unsaved plan group correctly as one entry with two roasts.
6. No-profile roast creates an entry with date and marks, with no invented curve.
7. No first crack leaves FC/DTR empty, not zero.
8. Log import adds file name + FC to the same roast correctly.
9. Backup export contains these roasts and restore brings them back.
10. New UI text/labels are fully translated in both English (`src/i18n/en.ts`) and Spanish (`src/i18n/es.ts`).

## Stays the Same (House Baseline / Scope Boundaries)
- Roast page layout, Live steps, and colours (no redesign; follows `/home/daniel/dev/software-factory/docs/design/BASELINE.md`).
- Existing Library entries keep all fields.
- "Stop listening" stores nothing.
- No audio stored, nothing leaves the device (local-first PWA guarantee).

## Non-Goals
- Recovering past stored sessions prior to this feature.
- Countdown, planned temp, or first-load speed optimizations.
- Accounts, cloud sync, or direct roaster control.

## Size & Recommend
- **Size:** Medium.
- **Recommend:** Implement immediately to ensure complete roast history capture in the Library.
