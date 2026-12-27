# Kaffe Operations

Local install, run, test, and build commands that actually work on this machine.

## Prerequisites

- **Node 22+** (or Docker). The app is static: there is no backend, no database, no cloud account needed for local development.
- No `.env` file is required. `.env.example` holds only optional provider keys for the dev-only AI overlay coach (never bundled into the published app).

## Install

```bash
cd /home/daniel/dev/kaffe
npm ci            # install dependencies (uses package-lock.json)
```

## Run

```bash
npm run dev       # dev server in the foreground on http://localhost:5173 (Ctrl+C to stop)
```

Or via Make:

```bash
make up           # dev server in the background → http://localhost:5173
make status       # what is running
make logs         # follow the dev server log
make down         # stop background dev and preview servers
```

## Test

```bash
npm test          # unit tests once (Vitest, src/**/*.test.ts)
npm run test:watch   # unit tests in watch mode
npx tsc -b        # TypeScript typecheck
npm run build     # production build into dist/
npm run preview   # serve the production bundle on http://localhost:4173
```

Or via Make:

```bash
make test         # run unit tests once
make typecheck    # TypeScript check
make build        # production build into dist/
make check        # everything CI runs: typecheck + tests + build + key-leak check on dist/
make coverage     # unit tests with HTML coverage report in coverage/
make e2e          # Playwright browser smoke tests (first run: npx playwright install chromium)
```

CI has two workflows:
- **Deploy** (`.github/workflows/pages.yml`), on every push to `main`: unit tests, the core browser tests (`npm run e2e:core`) and the build, then GitHub Pages.
- **Checks** (`.github/workflows/checks.yml`), on every pull request: typecheck, unit tests, the core browser tests and the UX crawl (`npm run e2e:crawl`) split over 6 machines. The same set runs nightly on `main`.

Browser tests are skipped when only docs changed (root `*.md`, `docs/`, `design/`; see `scripts/ci-needs-browser.sh`). A deploy compares with the last commit that deployed.

## Project commands

`make help` lists every target. The common ones:

| Command | What it does |
|---|---|
| `make install` / `node_modules` | Install dependencies (`npm ci`) |
| `make dev` | Run dev server in foreground (port 5173) |
| `make up` / `make down` | Start / stop background dev server |
| `make status` / `make logs` | What is running · follow dev server log |
| `make preview-up` | Build and serve production bundle on port 4173 |
| `make test` | Run unit tests once |
| `make typecheck` | TypeScript check (`npx tsc -b`) |
| `make build` | Production build into `dist/` |
| `make check` | Typecheck + tests + build + key-leak check |
| `make coverage` | Unit tests with HTML coverage report |
| `make e2e` | Playwright browser smoke tests |
| `make clean` | Stop servers and remove build output |

## Production preview (what GitHub Pages serves)

```bash
npm run build
npm run preview
# open http://localhost:4173
```

## Docker

```bash
docker compose up --build
# serves on port 4173
```

## Optional: AI overlay coach

The dev server can run an AI coach in the roast workspace (dev only; never in the published app). See `docs/AI-COACH.md`.

## Optional: Roaster sync (local dev only, read-only)

Records files Kaffelogic Studio writes during a roast:

```bash
make roast-watch   # → .tools/studio-watch.log
make sync-status   # summarize the sync folder → local/sync/
make sync-watch    # stream sync-folder changes → local/sync/journal.jsonl
```

Optional: local read-only MCP server over stdio:

```bash
make mcp   # see docs/AI-COACH.md
```
