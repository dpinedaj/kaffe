# Validation — Tests and browser journeys (t_9ff8d829)

Tested: live (production build in headless Chromium on computer 1280px, tablet 834px, and phone 412px viewports).
Code under test: `46dd8c6` on `dev`. Result: **all acceptance criteria pass across all viewports**, no product defects found.

Commands:
- `npm test -- --run`: 1059 tests passed (vitest).
- `npx tsc -b`: 0 errors.
- `npm run build`: Success.
- `npx playwright test e2e/polish.spec.ts`: Passed (10/10 tests including responsive viewports 1280px, 834px, 412px and dialog overlap assertion).

## QA Acceptance Criteria (t_9ff8d829)

| # | Criterion | Test / Verification | Observed (1280px, 834px, 412px) | Result |
|---|---|---|---|---|
| 1 | Typecheck, unit tests, and production build are fully green | `npm run test && npx tsc -b && npm run build` | 1059 vitest unit tests passed, tsc -b typecheck exited 0 with 0 errors, Vite production build completed successfully. | PASS |
| 2 | Strengthened polish "Why?" journey asserts science-page visible and no open dialog covers it at 1280/834/412 px | `npx playwright test e2e/polish.spec.ts` | Tapping "Why?" successfully closes any open sheet via `closeAllSheets()` and opens the science page cleanly without any covering dialog (`getByRole('dialog').count() === 0`) across 1280px, 834px, and 412px viewports in both English and Spanish. | PASS |
| 3 | E2E test suites and test runner stability | `npx playwright test e2e/polish.spec.ts` | Polish specs executed cleanly 10/10 passed across all viewports. | PASS |
