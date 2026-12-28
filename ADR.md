# Kaffe Architecture Decision Record

## Status
Accepted — documents the layout and decisions as found in the repo. No moves, no rewrites.

## Context
Kaffe is a static, local-first client-side PWA for coffee brewing guidance and roast profile design. It runs entirely in the browser; there is no backend, no database, no server-side code, and no production hosting beyond GitHub Pages. Data stays on the user's device (IndexedDB, localStorage, file exports). The app is deployed free on GitHub Pages via `.github/workflows/pages.yml` (`npm ci && npm test && npm run build`).

## Decisions

### D1: Static client-side app, no backend
**Decision:** Kaffe has no server, no database, no API. It is a single-page React app built with Vite 7, Tailwind 4, deployed as static files on GitHub Pages. It works offline as a PWA.

**Alternatives considered:**
- Add a backend (Node/Postgres): rejected — would break the "nothing leaves your device" promise and add cost/complexity for a single-user tool.
- Electron / Tauri desktop app: rejected — web PWA reaches phones and desktops without installation friction.

**Consequences:** No server code, no migrations, no database module, no secrets at build time. The only env var is optional OpenAI/Anthropic/Gemini key for the dev-only AI overlay coach (never bundled into the published app).

### D2: Code split by feature, not by layer
**Decision:** `src/` is split into `brew/`, `roast/`, `shared/` — each owning its components, hooks, lib, and pages. `src/i18n/` and `src/science/` are cross-cutting app-shell modules. `src/App.tsx`, `src/main.tsx`, `src/CoachRoot.tsx`, `src/index.css` are the app shell.

**Enforcement:** `src/boundary.test.ts` asserts brew never imports roast, and shared imports neither. App shell and i18n/science may import anything.

**Consequences:** A later split into two builds is a mechanical move. No `components/` + `hooks/` + `lib/` + `pages/` layer folders at the top of `src/`.

### D3: One app entry point
**Decision:** `src/main.tsx` is the only app entry point. `index.html` loads `/src/main.tsx`.

**Alternatives considered:** Multiple entry points for brew vs roast — rejected; the mode switch is a UI concern inside one app.

### D4: Tests colocated with features
**Decision:** Unit tests live next to the code they test (`src/**/*.test.ts`, run by Vitest in node environment). Browser E2E journeys live in `e2e/` (Playwright). `vite.config.ts` includes `services/**/*.test.ts` too.

### D5: Local-first data, no accounts
**Decision:** User data stays in the browser. Recipes, coffees, journal, taste notes, roast library, green lots, cupping notes and preferences are in `localStorage` (keys under `kaffe.`, listed in `src/shared/lib/backup.ts`); Coach chats are in IndexedDB (`src/shared/lib/idb.ts`). Backups are one-file JSON export/import. No sign-in, no automatic sync, no cloud account.

### D6: The installed icon follows the colour style, inside Chrome's limit
**Decision:** each colour style has its own manifest (`public/manifest*.webmanifest`: same `id`, `start_url` and `scope`, only the icons differ) and touch icon. `index.html` sets them before the first paint and `applyTheme` on change. **Any two installed icons must differ by 9.0 % or less** (`src/shared/lib/installIcons.test.ts`), so the tiles are dark: the in-app logo colours differ by 17 to 43 % and cannot be used.

**Why:** Chrome on Android drops an icon change of 11 % or more without any message (`WebApkUpdateManager.imageDiffValue`, mean difference over all pixels and RGBA channels; Chromium 159.0.8154.112 and 160.0.8195.60). Chrome on a computer (144+) applies under 10 % silently, at most daily, and holds a bigger change behind "Review app update"; it looks at an icon only when its URL in the manifest changed ([developer.chrome.com](https://developer.chrome.com/blog/improvements-to-web-app-updates)). A new or redrawn icon must pass this limit against what phones already have, under a new URL.

**Related apps:** all three manifest URLs are listed in every manifest. Android reads only the first 3 `related_applications` (`MAX_ALLOWED_RELATED_APPS` in `InstalledAppProviderImpl.java`), so a fourth style needs another way. Android also confirms the app directly only when the tab's manifest URL equals the installed one; until the installed app has updated, a browser tab may not know it is installed (the menu then has no icon note). It still offers no second install: Chrome decides that by `start_url` and `id`.

**Saved install prompt:** changing the manifest link restarts Chrome's install check (`AppBannerManager::DidUpdateWebManifestURL`), which leaves the earlier `beforeinstallprompt` event dead, so it is dropped.

### D7: Moving data between devices is by hand
**Decision:** the person sends one file from one device to the other (the system share menu, `navigator.share`, as `.txt`; a download where the browser cannot share files) and Kaffe merges it there (`applyBackup`). A merge writes lists and Coach chats only, never preferences; the later edit (`updatedAt`) wins; journal entries are joined by field, so a taste or reading added on either side stays; the taste and the reading each carry their own save time (`tasteAt`, `extractAt`), so where both have one the later wins and a timed one beats an untimed one (with no time on either side, this device's stays); nothing is deleted, except past the limits the app already keeps, where a merge keeps the newest entries, counts only what stays and says that older ones were left out: 20 roasts per plan (`MAX_ROAST_RECORDS`), 120 taste notes (`TASTE_LOG_LIMIT`), 24 extraction readings (`EXTRACT_HISTORY_LIMIT`), 20 journal entries per coffee (`JOURNAL_PER_COFFEE`) and 30 listening sessions (`MAX_SESSIONS`), all defined in `src/shared/lib/storage.ts`.

**Why browser sync is not available:** the browser's account sync (Chrome, Safari, Firefox) does not carry a website's `localStorage` or IndexedDB, and a web page has no API to read or write it (`chrome.storage.sync` is for extensions only). Syncing by itself would need a server or a cloud account, which D1 and D5 rule out.

**Consequences:** deletions do not travel, and both directions take two sends. The app says so and never promises automatic sync.

## Repo layout

```
kaffe/
├── .claude/              agents/, skills/, settings.json          (owner: architect / ui-ux)
├── .cursor/              rules/                                   (owner: ui-ux)
├── .github/              workflows/pages.yml                      (owner: architect)
├── .gitignore
├── .env.example                                       (owner: architect)
├── AGENTS.md                                          (owner: architect)
├── CHANGELOG.md                                       (owner: architect / PO)
├── CONTRIBUTING.md                                    (owner: PO)
├── Dockerfile                                         (owner: architect)
├── LICENSE
├── Makefile                                           (owner: architect)
├── README.md                                          (owner: PO)
├── THIRD_PARTY_NOTICES.md                             (owner: architect)
├── docker-compose.yml                                 (owner: architect)
├── index.html                                         (owner: architect)
├── package.json / package-lock.json                   (owner: architect)
├── playwright.config.ts                               (owner: qa)
├── structure.json                                     (owner: architect)
├── tsconfig.json / tsconfig.app.json / tsconfig.test.json (owner: architect)
├── vite.config.ts                                     (owner: architect)
├── ADR.md                                             (this file; owner: architect)
├── OPERATIONS.md                                      (owner: architect)
├── SPECS.md                                           (owner: architect)
├── BRAND.md, BUSINESS.md, DESIGN.md, DISCOVERY.md,    stage files, written by their stage
│   RETRO.md, VALIDATION.md
├── design/                                            mocks, tokens, prototypes (owner: ui-ux)
├── tests/                                             factory-run journeys (owner: qa)
├── src/                                               (owner: fullstack)
│   ├── App.tsx                                        app shell + mode switch
│   ├── CoachRoot.tsx                                  dev AI coach overlay root
│   ├── agentFiles.test.ts                             agent instruction mirror test
│   ├── boundary.test.ts                               import boundary test
│   ├── coachSkills.test.ts                            coach skill tests
│   ├── community.test.ts                              community pack tests
│   ├── index.css
│   ├── main.tsx                                       only app entry point
│   ├── vite-env.d.ts
│   ├── brew/                                          feature: brewing (fullstack)
│   │   ├── components/, hooks/, lib/, pages/
│   ├── i18n/                                          en + es locales (fullstack / PO)
│   ├── roast/                                         feature: roasting (fullstack)
│   │   ├── components/, hooks/, lib/, modes/, roasters/
│   ├── science/                                       science page content (fullstack / PO)
│   └── shared/                                        shared code, imports neither brew nor roast (fullstack)
│       ├── components/, hooks/, lib/, pages/
├── e2e/                                               Playwright browser journeys (owner: qa)
├── docs/                                              product docs (owner: PO)
├── services/                                          kaffe-mcp, roaster-sync (owner: data-eng)
├── scripts/                                           watch-studio.mjs (owner: data-eng)
├── community/                                         grinders, recipes, kaffelogic-nano7 (owner: PO)
├── vite/                                              Vite plugins (owner: architect)
├── public/                                            static assets (owner: architect)
└── local/                                             roast data, backups, sync (gitignored; owner: operator)
```

**Rules:**
- Nothing loose at the root except the stage files, Makefile, package/lock files, config files, `.gitignore`, `.env.example`, `structure.json`.
- `src/` split by feature (`brew/`, `roast/`, `shared/`), not by layer.
- Browser code never imports server code — there is no server. `src/boundary.test.ts` enforces brew↛roast and shared↛{brew,roast}.
- Tests mirror the code: `src/**/*.test.ts` for unit, `e2e/` for browser journeys.
- Generated output ignored: `dist/`, `node_modules/`, `.tools/`, `coverage/`, `local/`, `playwright-report/`, `test-results/`, `qa-artifacts/`, `scratch/`, `.env` via `.gitignore`.
- One way to run: `make setup` / `make run` / `make test` / `make help`.
- `local/` holds operator's roast data and backups; it is gitignored and never committed.
