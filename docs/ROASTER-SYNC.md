# Roaster sync (local dev tool)

Watches the folder a roaster's desktop app syncs to and turns file changes into a stream of events (new roast log, profile added/removed/changed, status change). It exists only on the developer's machine: the production build is a static PWA and contains none of this code.

## What it does
- `make sync-status`: summarises the sync folder (profile and log counts, newest log, operational status), reports what changed since the last run, then saves a snapshot.
- `make sync-watch`: streams events to stdout and appends them to a JSONL journal until Ctrl+C. On start it diffs against the saved snapshot, so logs synced while it was not running are reported.
- Dev server only: `GET /api/roaster-sync/status` (JSON, paths shown `~`-relative) and `GET /api/roaster-sync/events` (Server-Sent Events). The watcher starts on the first subscriber and stops when the last leaves. There is no UI yet.

## Read-only guarantee
The service never writes inside the sync folder. Kaffelogic Studio syncs both ways, so adding or deleting files under `roast-profiles/` would reach the roaster on the next sync. All output goes to `local/sync/` (gitignored).

The dev endpoints answer only requests from this machine (loopback socket **and** a `localhost` / `127.0.0.1` Host header). The dev server also listens on the LAN and may run behind a tunnel, and roaster data should not leave the computer.

## Config (`local/sync/config.json`, optional)
If absent, the Kaffelogic Studio config is auto-detected (macOS only; other platforms need the file). See `services/roaster-sync/config.example.json`.

| Field | Meaning |
|---|---|
| `roasterId` | Registry id, e.g. `kaffelogic-nano7` |
| `source` | Source implementation, `kaffelogic-studio` |
| `syncFolder` | Studio's sync folder (contains `kaffelogic/<SERIAL>/`) |
| `serial` | Roaster serial (folder name under `kaffelogic/`) |
| `journalPath`, `snapshotPath` | Default `local/sync/journal.jsonl` and `local/sync/snapshot.json` |
| `live` | Reserved, see below |

Files read: `roast-profiles/*.kpro`, `roast-logs-archive/*.klog`, `.operational_status.json` (JSON of string values, numbers are converted). `.sync_base` is opaque and ignored.

## Live tracking
`live: { enabled, transport, device?, pollMs }` and the `LiveSample` / `LiveTransport` types (`none | replay | klog-tail | serial | wifi`) are reserved for realtime roast tracking. Only `replay` (a saved log fed as a stream, used by the Live screen's dev mode and tests) exists; see [LIVE-ROAST.md](LIVE-ROAST.md). There is no roaster transport: Studio holds the roaster's serial port exclusively and Kaffe does not open it. `transport` in the sync config must stay `"none"`.

## Adding a roaster
1. Add a `RoasterInfo` to `src/shared/lib/roasters.ts`.
2. Create `src/roast/roasters/<brand>/index.ts` exporting a `RoasterAdapter` (profile and log parsers, `classifyPath`), and register it in `src/roast/roasters/adapters.ts`. Keep it browser-safe (no `node:` imports) with synthetic-data tests.
3. Add a source under `services/roaster-sync/sources/` that builds a `Snapshot` and watches the vendor's folder, reusing `diffSnapshots`.
