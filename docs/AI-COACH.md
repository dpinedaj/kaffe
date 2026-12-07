# Set up the AI overlay coach (local only)

When you run Kaffe with `npm run dev`, the Overlay page can show a **Local AI coach** box. Ask it about a loaded `.klog` / `.kpro`. If it proposes new parameters, you can open them in Generate or add the regenerated `.kpro` to the overlay.

The coach exists **only on the local dev server**. GitHub Pages and `npm run build` / `npm run preview` never include it.

## Providers

| Provider | Status |
|---|---|
| OpenAI | Supported |
| Claude, Cursor and others | Not yet. Contributions welcome |

## OpenAI

1. Copy `.env.example` to `.env`.
2. Create a key at [platform.openai.com/api-keys](https://platform.openai.com/api-keys) and paste it as `OPENAI_API_KEY`. Optionally set `OPENAI_MODEL` (default `gpt-5.4-mini`).
3. Run `npm run dev` (or `make up`). The Overlay page shows the coach.

## Safety

- The key is read by the Vite **dev server** only (`OPENAI_API_KEY`, no `VITE_` prefix), so it is never baked into the browser bundle. `make check` also scans `dist/` for leaked keys.
- `.env` is gitignored. Never commit it.
- The model is asked for JSON only and is given no tools, so it cannot edit the repo or your files.

The server middleware is `vite/overlay-coach.ts` (`apply: "serve"`).
