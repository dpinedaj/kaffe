import type { Plugin } from "vite";
import { kaffelogicNano7 } from "../src/roast/roasters/kaffelogic";
import type { SyncEvent } from "../src/roast/roasters/types";
import { loadConfig, tildify } from "../services/roaster-sync/config";
import { loadSnapshot } from "../services/roaster-sync/journal";
import {
  buildSnapshot,
  readStatus,
  serialDir,
  sourceAvailable,
  watchSource,
  type Watcher,
} from "../services/roaster-sync/sources/kaffelogic-studio";

const STATUS_PATH = "/api/roaster-sync/status";
const EVENTS_PATH = "/api/roaster-sync/events";

const LOOPBACK = new Set(["127.0.0.1", "::1", "::ffff:127.0.0.1"]);
const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * The dev server listens on the LAN (`host: true`) and may sit behind a tunnel, whose traffic also
 * arrives from loopback. Serve roaster data only when both the socket and the Host header are local.
 */
function isLocalRequest(req: import("node:http").IncomingMessage): boolean {
  const host = (req.headers.host ?? "").replace(/:\d+$/, "").toLowerCase();
  return LOOPBACK.has(req.socket.remoteAddress ?? "") && LOCAL_HOSTS.has(host);
}

/** Dev-only, read-only bridge from the roaster's sync folder to the app. Never part of the build. */
export function roasterSyncPlugin(): Plugin {
  return {
    name: "kaffe-roaster-sync",
    apply: "serve",
    configureServer(server) {
      const clients = new Set<import("node:http").ServerResponse>();
      let watcher: Watcher | null = null;

      const broadcast = (events: SyncEvent[]) => {
        for (const e of events) for (const c of clients) c.write(`data: ${JSON.stringify(e)}\n\n`);
      };

      server.httpServer?.on("close", () => watcher?.stop());

      server.middlewares.use((req, res, next) => {
        const url = req.url?.split("?")[0] ?? "";
        if (req.method !== "GET" || (url !== STATUS_PATH && url !== EVENTS_PATH)) return next();
        if (!isLocalRequest(req)) {
          res.statusCode = 403;
          res.end("roaster-sync is only served to localhost");
          return;
        }
        const cfg = loadConfig();
        if (url === STATUS_PATH) {
          res.setHeader("Content-Type", "application/json");
          if (!cfg.ok) {
            res.end(JSON.stringify({ enabled: false, message: cfg.message }));
            return;
          }
          const c = cfg.config;
          const available = sourceAvailable(c);
          const snap = available ? buildSnapshot(c) : {};
          const paths = Object.keys(snap);
          const logs = paths
            .filter((p) => kaffelogicNano7.classifyPath(p) === "log")
            .sort((a, b) => snap[b].mtimeMs - snap[a].mtimeMs);
          res.end(
            JSON.stringify({
              enabled: true,
              roaster: kaffelogicNano7.info.id,
              source: c.source,
              origin: cfg.origin,
              syncFolder: tildify(c.syncFolder),
              serialFolder: tildify(serialDir(c)),
              available,
              live: c.live,
              profiles: paths.filter((p) => kaffelogicNano7.classifyPath(p) === "profile").length,
              logs: logs.length,
              newestLog: logs[0]
                ? { file: logs[0].split("/").pop(), modified: new Date(snap[logs[0]].mtimeMs).toISOString() }
                : null,
              status: available ? readStatus(c) : null,
              hasBaseline: loadSnapshot(c.snapshotPath) !== null,
            }),
          );
          return;
        }
        // Server-Sent Events
        if (!cfg.ok) {
          res.statusCode = 404;
          res.end(cfg.message);
          return;
        }
        res.writeHead(200, {
          "Content-Type": "text/event-stream",
          "Cache-Control": "no-cache",
          Connection: "keep-alive",
        });
        res.write(": connected\n\n");
        clients.add(res);
        if (!watcher) watcher = watchSource(cfg.config, broadcast);
        const ping = setInterval(() => res.write(": ping\n\n"), 25_000);
        req.on("close", () => {
          clearInterval(ping);
          clients.delete(res);
          if (!clients.size) {
            watcher?.stop();
            watcher = null;
          }
        });
      });
    },
  };
}
