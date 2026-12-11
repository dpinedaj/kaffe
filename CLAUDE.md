# Kaffe — working rules for Claude

Static, local-first React 19 + Vite 7 + Tailwind 4 PWA. Deployed free on GitHub Pages (`.github/workflows/pages.yml` runs `npm ci && npm test && npm run build`). No backend in production — keep it that way.

## Commands
- `npm test` (vitest, node env, `src/**/*.test.ts` and `services/**/*.test.ts`) · `npx tsc -b` (typecheck) · `npm run dev` · `npm run build`
- `make up` / `make down` / `make check` (Makefile wraps the above; background server pid/log in `.tools/`)
- Both test and typecheck must pass before any task is called done.

## Map
- Code layout: `src/brew/`, `src/roast/`, `src/shared/` (each with `lib/`, `components/`, `pages/`, `hooks/`). Brew never imports roast; shared imports neither (enforced by `src/boundary.test.ts`). `src/App.tsx`, `src/i18n/`, `src/science/` are the shell. React hooks live in `<area>/hooks/`. A file used by both brew and roast goes in `src/shared/`.
- Roast model: `src/roast/lib/generate/` (`plan.ts` durationPlan, `zones.ts` suggestedZones, `fan.ts`, `adjust.ts`, `build.ts`, `profile.ts` generateProfile; `index.ts` is the public API), `src/roast/lib/curve.ts`, `src/shared/lib/kpro.ts`, `src/shared/lib/knowledge.ts` (origins/varieties). Doc: `docs/ROAST-MODEL.md`.
- Brew: `src/brew/lib/brewRecommend.ts` (recommendBrew), `src/brew/lib/brewCatalogue.ts` (methods, techniques, types), `src/brew/lib/brewRecipes.ts`, `src/brew/lib/brewSteps.ts`, `src/brew/lib/brewTimer.ts`, `src/brew/lib/grinders*.ts`, UI `src/brew/components/BrewTimer.tsx`, `src/brew/pages/BrewPage.tsx`. Doc: `docs/BREW.md`.
- Live roast + first-crack listening: `src/roast/lib/crackListen/` (detector, session, plan, audio), `src/roast/pages/LivePage.tsx`. Doc: `docs/LIVE-ROAST.md`.
- Roaster sync (local dev only, read-only): `src/roast/roasters/` (adapters; roaster registry in `src/shared/lib/roasters.ts`), `services/roaster-sync/` (Node watcher + CLI), `vite/roaster-sync.ts`. Doc: `docs/ROASTER-SYNC.md`.
- i18n: every user string in `src/i18n/en.ts` AND `src/i18n/es.ts` (Latin American Spanish). Recipe copy: `src/i18n/recipeCopy.ts`.
- In-app science page `src/science/content.ts` must stay in step with the two docs (EN + ES).
- Dev-only overlay coach: `vite/overlay-coach.ts` (Vite dev-server middleware, `apply: "serve"`). AI providers (OpenAI, Anthropic, Gemini, OpenAI-compatible incl. NVIDIA) + browser BYO key: `src/shared/lib/ai/`. Doc: `docs/AI-COACH.md`.

## Secrets
- `.env` is gitignored. Never print, commit, log, or bundle `OPENAI_API_KEY`. Server-side env only (no `VITE_` prefix). `.env.example` holds placeholders only.

## Public repo rule
This repository is public. Plans, roadmaps, backlogs, research to-dos, personal roast notes and anything about the owner's own coffees live in **Jira only**, never in committed files. Docs in the repo describe what the app does and the science behind it. Jira identifiers and other account details go in `CLAUDE.local.md` (gitignored).

## Science rule
Roast/brew coefficients must cite a source (paper, SCA, manufacturer doc) or be labelled explicitly as a Kaffe heuristic in the doc. Update the doc + science page when a number changes.

## Team & token budget (see `.claude/agents/`)
Goal: maximum value per token.
- **Opus (main session)** — coordinates, decides, designs science changes, reviews diffs. Does not do bulk reading or routine edits.
- **scout (Haiku)** — all broad reading/searching of the repo, summaries, and ALL Jira reads/writes (site/project ids in `CLAUDE.local.md`, not committed).
- **implementer (Sonnet)** — writes code + tests for a well-specified ticket; runs `npm test` and `npx tsc -b`.
- **reviewer (Opus)** — only for large/risky diffs (roast model, timer engine). Small diffs: main session reviews the diff directly.

Rules of thumb:
- Brief subagents with exact files, the goal, and acceptance criteria; ask for short reports (≤ 15 lines, file:line refs, no file dumps).
- Run independent subagents in parallel. Don't re-read what a scout already summarized.
- One Jira ticket per piece of work worth tracking (epic → story/task). Skip tickets for trivial edits.
