import { kaffelogicNano7 } from "../../src/roast/roasters/kaffelogic";
import { loadConfig, tildify } from "./config";
import { appendEvents, loadSnapshot, saveSnapshot } from "./journal";
import { diffAgainst, serialDir, sourceAvailable, watchSource } from "./sources/kaffelogic-studio";
import type { SyncEvent } from "../../src/roast/roasters/types";

export function summarize(snap: Record<string, { mtimeMs: number }>) {
  const paths = Object.keys(snap);
  const profiles = paths.filter((p) => kaffelogicNano7.classifyPath(p) === "profile");
  const logs = paths.filter((p) => kaffelogicNano7.classifyPath(p) === "log");
  const newestLog = logs.sort((a, b) => snap[b].mtimeMs - snap[a].mtimeMs)[0];
  return {
    profiles: profiles.length,
    logs: logs.length,
    newestLog: newestLog ? { file: newestLog.split("/").pop()!, modified: new Date(snap[newestLog].mtimeMs).toISOString() } : null,
  };
}

function fmt(e: SyncEvent): string {
  return `${e.at}  ${e.kind}${e.file ? "  " + e.file : ""}${e.detail ? "  " + JSON.stringify(e.detail) : ""}`;
}

function main() {
  const cmd = process.argv[2];
  const res = loadConfig();
  if (!res.ok) {
    console.error(res.message);
    process.exit(1);
  }
  const cfg = res.config;

  if (cmd === "status") {
    console.log(`roaster:     ${kaffelogicNano7.info.brand} ${kaffelogicNano7.info.model}`);
    console.log(`config:      ${res.origin === "file" ? "local/sync/config.json" : "auto-detected from Kaffelogic Studio"}`);
    console.log(`sync folder: ${tildify(cfg.syncFolder)}`);
    if (!sourceAvailable(cfg)) {
      console.log(`source:      NOT FOUND (${tildify(serialDir(cfg))}) - is the sync folder available?`);
      return;
    }
    const prev = loadSnapshot(cfg.snapshotPath);
    const r = diffAgainst(cfg, prev ?? {}, undefined);
    const s = summarize(r.next);
    console.log(`profiles:    ${s.profiles}`);
    console.log(`logs:        ${s.logs}`);
    console.log(`newest log:  ${s.newestLog ? `${s.newestLog.file} (${s.newestLog.modified})` : "none"}`);
    if (r.status) console.log(`status:      ${JSON.stringify(r.status)}`);
    if (!prev) console.log("changes:     first run, baseline saved");
    else if (!r.events.length) console.log("changes:     none since last snapshot");
    else {
      console.log(`changes:     ${r.events.length} since last snapshot`);
      for (const e of r.events) console.log("  " + fmt(e));
      appendEvents(cfg.journalPath, r.events);
    }
    saveSnapshot(cfg.snapshotPath, r.next);
    return;
  }

  if (cmd === "watch") {
    console.log(`Watching ${tildify(serialDir(cfg))} (read-only). Ctrl+C to stop.`);
    const w = watchSource(cfg, (events) => {
      for (const e of events) console.log(fmt(e));
      appendEvents(cfg.journalPath, events);
    });
    process.on("SIGINT", () => {
      w.stop();
      process.exit(0);
    });
    return;
  }

  console.error("Usage: cli.ts <status|watch>");
  process.exit(2);
}

main();
