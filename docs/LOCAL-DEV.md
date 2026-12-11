# Run Kaffe locally

You need **Node 22+** (or Docker). The app is static: there is no backend.

## Dev server

```bash
npm install
npm test
npm run dev
```

Open http://localhost:5173.

## With make

`make help` lists every target. The common ones:

| Command | What it does |
|---|---|
| `make up` / `make down` | Start / stop the dev server in the background (http://localhost:5173) |
| `make status` / `make logs` | What is running · follow the dev server log |
| `make preview-up` | Build and serve the production bundle on http://localhost:4173 |
| `make check` | Typecheck, unit tests and build, like CI, plus a key-leak check on `dist/` |
| `make coverage` | Unit tests with an HTML coverage report in `coverage/` |

## Production preview

What GitHub Pages serves:

```bash
npm run build
npm run preview
```

Open http://localhost:4173.

## Docker

```bash
docker compose up --build
```

## Tests

| Command | What it runs |
|---|---|
| `npm test` | Unit tests (Vitest, `src/**/*.test.ts`) |
| `npx tsc -b` | Typecheck |
| `npm run e2e` | Browser smoke tests (Playwright, `e2e/`). Builds and serves the app on :4173. First time: `npx playwright install chromium` |

CI (`.github/workflows/pages.yml`) runs all three and the build on every push to `main`, then deploys to GitHub Pages.

## Optional: AI overlay coach

The dev server can run an AI coach in the roast workspace. See [AI-COACH.md](AI-COACH.md).
