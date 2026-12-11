---
name: kaffe
description: Working in the Kaffe repo (React + Vite PWA for coffee roasting and brewing): commands, layout and rules. Use before changing code, tests, docs or translations here.
---
# Kaffe — instructions for coding agents

Static, local-first React 19 + Vite 7 + Tailwind 4 PWA for roasting profiles (Kaffelogic) and brewing guidance. Deployed free on GitHub Pages (`.github/workflows/pages.yml` runs `npm ci && npm test && npm run build`). No backend in production: keep it that way.

## Commands
- `npm test` runs vitest (node env, `src/**/*.test.ts`)
- `npx tsc -b` typechecks
- `npm run dev` starts the dev server
- `npm run build` builds into `dist/`
- `make up` and `make down` start and stop the background dev server, `make check` runs typecheck, tests and build
- Test and typecheck must both pass before a task is done.

## Layout
- `src/brew/`, `src/roast/`, `src/shared/`, each with `lib/`, `components/`, `pages/`, `hooks/`. Brew never imports roast; shared imports neither (enforced by `src/boundary.test.ts`). A file used by both goes in `src/shared/`.
- `src/App.tsx`, `src/i18n/`, `src/science/` are the app shell.
- Roast model: `src/roast/lib/generate/` (public API in `index.ts`), `src/roast/lib/curve.ts`, `src/shared/lib/kpro.ts`. Doc: `docs/ROAST-MODEL.md`.
- Brew: `src/brew/lib/brewRecommend.ts`, `brewCatalogue.ts`, `brewRecipes.ts`, `brewSteps.ts`, `brewTimer.ts`. Doc: `docs/BREW.md`.
- Live roast and first-crack listening: `src/roast/lib/crackListen/`, `src/roast/pages/LivePage.tsx`. Doc: `docs/LIVE-ROAST.md`.
- Roaster sync (local dev only, read-only): `src/roast/roasters/`, `services/roaster-sync/`. Doc: `docs/ROASTER-SYNC.md`.
- Dev-only AI coach and providers: `vite/overlay-coach.ts`, `src/shared/lib/ai/`. Doc: `docs/AI-COACH.md`.

## Rules
- Every user-facing string goes in both `src/i18n/en.ts` and `src/i18n/es.ts` (Latin American Spanish). Only English and Spanish.
- The in-app science page `src/science/content.ts` must stay in step with the docs (EN and ES).
- Science: roast and brew coefficients must cite a source (paper, SCA, manufacturer doc) or be labelled as a Kaffe heuristic in the doc. Update the doc and the science page when a number changes.
- Secrets: `.env` is gitignored. Never print, commit, log or bundle API keys. Server-side env only (no `VITE_` prefix). `.env.example` holds placeholders only.
- This repository is public: no personal data, no plans or backlogs, no private account identifiers in committed files. Docs describe what the app does and the science behind it.
- Match the existing style, add vitest tests for logic changes, and do not reformat whole files.
