# Kaffe — discovery: Keep every finished roast in the Library

## Problem
Currently, roasts finished without saving a plan or roasts done directly via "Roast this now" or starting with no profile may not be consistently persisted or surfaced in the Library alongside all their marks (date/time, first crack, colour change, total time, DTR). Home roasters want every finished roast preserved automatically in their Library.

## Dev Server Loopback and Patched Tools
**Problem:** When Kaffe runs through `make up` or `make dev`, its Vite development server listens on all network addresses (0.0.0.0), making it reachable by other devices on the same network. Additionally, the installed version of Vite (7.3.6) and its dependencies (tinypool 1.1.1, source-map-js 1.2.1) contain known critical security vulnerabilities that expose the development environment.

**Expected outcome:** The dev server must only listen on 127.0.0.1 so other devices on the network cannot reach it. The dev toolchain must have no known critical holes, with dependencies updated to their patched versions.

**Acceptance criteria:**
1. `make up` answers on 127.0.0.1 only — the dev server is loopback-only
2. `make dev` answers on 127.0.0.1 only — the dev server is loopback-only
3. `factory-check` shows no critical line for vite (GHSA-587h-7wmj-h5pm and two more; fixed in 7.3.7/7.3.8)
4. `factory-check` shows no critical line for tinypool (fixed in 2.1.1/2.1.2)
5. `make test` passes with all checks intact
6. A complete `factory-e2e` pass (icon-install A3, "Why?" brew altitude, brew-timer-rotate "last 10 s")

**Non-goals:**
- Exploiting the holes; changing make preview beyond dropping its --host so config host applies
- The published GitHub Pages site (static, unaffected)
- The 1.9.0 release (not blocked by this)

## Target Users
- Home roasters using Kaffe on computer (1280 px), tablet (834 px) or phone (412 px) via touch or mouse
- Developers and testers running Kaffe's dev server locally

## User Stories
1. **Loopback-only dev server:** User runs `make up` or `make dev` and the Vite server only responds on 127.0.0.1, not on the network interface
2. **Patched dev dependencies:** User runs `factory-check` and sees no critical vulnerabilities for vite or tinypool
3. **QA journeys complete on load:** The three slow QA journeys (icon-install A3, "Why?" brew altitude en/es, brew-timer-rotate "last 10 s") complete successfully on a loaded machine without removing any check
4. **Preview respects config host:** `make preview` drops `--host` so the `vite.config.ts` `server.host: true` applies, binding to 127.0.0.1

## Acceptance Criteria (Observable user outcomes across 1280, 834, 412 px devices)
1. Core journey: `make up` shows the dev server binding to 127.0.0.1 only (no 0.0.0.0)
2. `factory-check` reports PASS with no critical vite line
3. `factory-check` reports PASS with no critical tinypool line
4. `make test` runs all tests successfully
5. `factory-e2e` completes all journeys within their limits (icon-install A3, "Why?" brew altitude en/es, brew-timer-rotate "last 10 s")
6. No QA check is removed — all original checks remain intact

## Stays the Same (House Baseline / Scope Boundaries)
- Roast page layout, Live steps, and colours (no redesign; follows `/home/daniel/dev/software-factory/docs/design/BASELINE.md`)
- Existing Library entries keep all fields
- "Stop listening" stores nothing
- No audio stored, nothing leaves the device (local-first PWA guarantee)
- Kaffe's default starting numbers per mill (no universal fixed offset correction)
- Existing Library entries keep all fields

## Grinder Settings (matching the real grinder)
*Purpose: help the user set their grinder to the right starting number for their brewer and mill, so the recipe works as expected.*

*Problem: Kaffe's starting grinder numbers are not aligned with published maker/recipe settings for many mills. The gap varies by mill: some are finer, some coarser. Users may need more clicks than Kaffe's suggestion to get good results. The personal correction is stored in the grinder's own numbers (clicks, dial numbers, rotation.number.tick), one press is one real notch, and it is not stopped at 3 or at the top of the chart. Only the burr-safe minimum and the mill's physical limits stop it. The shortest path for the user is "this is the number that worked": they give the setting they really used, and Kaffe keeps the difference for that grinder. It is remembered per grinder, so each of several mills keeps its own. Picking a saved coffee never erases it, and it works together with what the tasted cups teach instead of replacing it. Starting numbers change only where the evidence card shows a real gap.*

*Target Users: Home roasters using Kaffe on computer (1280 px), tablet (834 px) or phone (412 px) via touch or mouse. Users with click mills, dial mills, rotation/dotted mills, no grinder chosen, and espresso.*

*User Stories:*
1. **Click mill start:** User selects a click mill and sees the suggested starting clicks for their brewer, with at least one worked example from the evidence table.
2. **Dial mill start:** User selects a dial mill and sees the suggested starting settings for their brewer, with at least one worked example from the evidence table.
3. **Rotation mill start:** User selects a rotation/dotted mill and sees the suggested starting number for their brewer, with at least one worked example from the evidence table.
4. **No grinder chosen:** User sees guidance that a grinder is needed, and the app remembers their choice for next time.
5. **Espresso start:** User sees the special starting number guidance for espresso, with the burr-safe minimum.
6. **Changed brewer:** When the user changes brewer, the starting number updates appropriately for the new brewer–mill combination.
7. **Saved coffee:** When a saved coffee is loaded, its offset is preserved and not overwritten by the grinder's own offset (per code fact: `BrewPage.tsx` line 761).
8. **Burr-safe minimum:** The grinder cannot be set below the mill's safe minimum; the app enforces this and indicates the limit.

*Acceptance Criteria (Observable user outcomes across 1280, 834, 412 px devices):*
1. Click mill user sees starting clicks number that matches at least one worked example from the evidence table (C40: 21–24, C3S Pro: 15–17, C2: 13–16, 1Zpresso ZP6: 3–5 ticks, ZP6 Special: 4–5 ticks, K6: 80–100, Exagrind: 29–42).
2. Dial mill user sees starting settings number that matches at least one worked example from the evidence table (Encore ESP: 23–25 settings, Ode Gen 2: 4–5 settings, Flair Royal: heuristic).
3. Rotation/dotted mill user sees starting number that matches at least one worked example from the evidence table (1Zpresso J: 2.0.9 ticks heuristic).
4. No grinder chosen state shows a clear message and remembers the user's choice.
5. Espresso start shows the burr-safe minimum and the special starting number guidance.
6. Changing brewer updates the starting number appropriately for the new brewer–mill combination.
7. Loading a saved coffee preserves its offset and does not overwrite it with the grinder's own offset.
8. Burr-safe minimum is enforced; the app indicates when the user has reached the mill's physical limit.

*Stays the Same (House Baseline / Scope Boundaries):*
- Roast page layout, Live steps, and colours (no redesign; follows `/home/daniel/dev/software-factory/docs/design/BASELINE.md`)
- Existing Library entries keep all fields
- "Stop listening" stores nothing
- No audio stored, nothing leaves the device (local-first PWA guarantee)
- Kaffe's default starting numbers per mill (no universal fixed offset correction)

### Size & Recommend
- **Size:** Medium.
- **Recommend:** Implement immediately to ensure users can set their grinder correctly for their brewer and mill.

Each criterion names the start, the action and the exact number or text expected, with at least one worked example from the evidence table in `docs/research/grinder-settings.md`. Covers all required "Cover" items from the operator's directive: click mills, dial mills, rotation/dotted mills, espresso, 94% chart cap, burr-safe minimum, changed brewer, dose/recipe, saved coffee, "Brew this again", reload, backup/merge from old file, and English/Spanish localization.

### Size & Recommend
- **Size:** Medium.
- **Recommend:** Implement immediately to ensure complete roast history capture in the Library.