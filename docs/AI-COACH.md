# AI coach

The coach is an optional side panel (button "AI coach" on the Overlay page). Overlay itself never depends on it: with no key and no server it works exactly the same. The panel reads what you are viewing (loaded profiles and logs), answers questions, and can propose a new Generate intent that Kaffe turns into a `.kpro` locally (the model never writes curve points).

There are two ways to connect it:

| Mode | Where | Key lives in |
|---|---|---|
| Dev server | `npm run dev` only | `.env` on your machine, read by the Vite server |
| Bring your own key | Any build, including GitHub Pages | This browser's localStorage, opt-in |

In dev, when the server coach is configured it is the default; the panel offers a switch to your own key.

## Providers

| `AI_PROVIDER` | API | Key variable | Default model | Browser (own key) |
|---|---|---|---|---|
| `openai` (default) | Responses API | `OPENAI_API_KEY` | `gpt-5.4-mini` | yes |
| `anthropic` | Messages API | `ANTHROPIC_API_KEY` | `claude-sonnet-5-5` | yes (needs the `anthropic-dangerous-direct-browser-access: true` header, sent automatically) |
| `gemini` | `generateContent` | `GEMINI_API_KEY` | `gemini-2.5-flash` | yes |
| `nvidia` | NVIDIA NIM, OpenAI Chat Completions | `NVIDIA_API_KEY` | `nvidia/nemotron-3.5-lightning-30b-a3b` | no (see below) |
| `openai-compatible` | Chat Completions on `AI_BASE_URL` (Ollama, LM Studio, OpenRouter) | `AI_API_KEY` (optional) | none: set `AI_MODEL` | depends on the server |

NVIDIA: create a key at [build.nvidia.com](https://build.nvidia.com) (the hosted API has a free tier with rate limits; see NVIDIA's terms there). The base URL defaults to `https://integrate.api.nvidia.com/v1`; `AI_BASE_URL` overrides it. Model ids change often: list them with the `/v1/models` endpoint and set `AI_MODEL` if the default is retired. Local models (Ollama, LM Studio) cost nothing and need no key.

## Dev server setup

1. Copy `.env.example` to `.env`.
2. Set `AI_PROVIDER` and the matching key (placeholders only in `.env.example`). Optionally set `AI_MODEL`. `OPENAI_MODEL` still works for OpenAI.
3. Run `npm run dev` (or `make up`) and restart it after editing `.env`.

Model per task: `AI_MODEL_<TASK>` (for example `AI_MODEL_TIPS`) overrides `AI_MODEL` when a request carries `"task": "tips"`. This lets a cheap model answer quick questions and a stronger one do analysis. Order: `AI_MODEL_<TASK>`, `AI_MODEL`, `OPENAI_MODEL` (OpenAI only), provider default.

`GET /api/overlay-coach/status` returns `{ enabled, provider, model, reason }`. A missing key, base URL or model gives a message naming the variable to set. The panel shows provider and model.

## Bring your own key (production)

Opt-in inside the panel: pick a provider, paste a key, tick the acknowledgement, save. What this means:

- The key is stored in this browser's localStorage only (`kaffe.ai.byok.v1`) and is sent only to the provider you chose, directly from the page. No Kaffe server exists to see it.
- Anyone with access to the device or browser profile can read it, and a browser extension or an XSS bug on the page could too. Use a key with a spending limit.
- Costs are billed to your account.
- "Forget key" removes it. Nothing is stored unless you save.
- No key is ever bundled: `make check` greps `dist/` for `OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `GEMINI_API_KEY`, `NVIDIA_API_KEY`, `sk-`, `sk-ant-`, `AIza` and `nvapi-` patterns.

CORS (checked with a preflight request from a foreign origin): `api.openai.com`, `api.anthropic.com` (documented header above), `generativelanguage.googleapis.com` and `openrouter.ai` allow browser calls. `integrate.api.nvidia.com` returns no `Access-Control-Allow-Origin`, so NVIDIA is **dev-server only** and is not offered in the browser mode. For `openai-compatible`, the server you point at decides; Ollama needs `OLLAMA_ORIGINS` set to the site origin, and a plain `http://` local URL is blocked as mixed content from an `https://` page in some browsers.

## Safety

- The dev endpoint answers only local requests: the socket must be loopback and the `Host` header `localhost`, `127.0.0.1` or `[::1]`, so a LAN address or tunnel (the dev server listens on all interfaces and allows `*.trycloudflare.com`) gets 403. Requests must be `application/json` (415 otherwise) and any `Origin` header must match the host (403), which blocks cross-site form posts. Bodies over 256 KB get 413; history is cut to the last 8 turns and oversized context is dropped.
- Setting `AI_COACH_ALLOW_REMOTE=1` in `.env` disables the local-only rule. Anyone who can reach the dev server (LAN, tunnel) can then spend your API key. Leave it unset.
- Upstream errors are reduced to the provider name and HTTP status; the provider's message is included only if it does not look like it contains a key.
- `AI_JSON_MODE=0` stops asking the model for JSON mode, for local servers that reject `response_format`.

- Server keys are read by the Vite dev server only (no `VITE_` prefix) and are never in the bundle. `.env` is gitignored.
- The dev endpoint is `vite/overlay-coach.ts` (`apply: "serve"`); production stays static with no backend.
- The model is asked for JSON only and has no tools, so it cannot edit the repo or your files. Proposed intent fields are validated before use.

Code: provider layer `src/shared/lib/ai/providers/` (no roast dependency), browser key storage `src/shared/lib/ai/byok.ts`, prompt and transports `src/roast/lib/ai/`, UI `src/roast/components/AiPanel.tsx`.
