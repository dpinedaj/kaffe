import { existsSync, readFileSync, readdirSync, statSync, watch, type FSWatcher } from "node:fs";
import { join } from "node:path";
import { kaffelogicNano7 } from "../../../src/roast/roasters/kaffelogic";
import { parseOperationalStatus } from "../../../src/roast/roasters/kaffelogic/studio";
import { diffSnapshots, type Snapshot } from "../../../src/roast/roasters/sync";
import type { SyncEvent } from "../../../src/roast/roasters/types";
import type { SyncConfig } from "../config";
import { loadSnapshot, saveSnapshot } from "../journal";

/** READ-ONLY: this module only ever reads from the sync folder. */
export function serialDir(cfg: SyncConfig): string {
  return join(cfg.syncFolder, "kaffelogic", cfg.serial);
}

function walk(root: string, rel = "", out: Snapshot = {}): Snapshot {
  let names: string[];
  try {
    names = readdirSync(join(root, rel));
  } catch {
    return out;
  }
  for (const n of names) {
    const r = rel ? `${rel}/${n}` : n;
    try {
      const st = statSync(join(root, r));
      if (st.isDirectory()) walk(root, r, out);
      else out[r] = { size: st.size, mtimeMs: Math.round(st.mtimeMs) };
    } catch {
      /* file vanished mid-scan */
    }
  }
  return out;
}

export function buildSnapshot(cfg: SyncConfig): Snapshot {
  return walk(serialDir(cfg));
}

export function sourceAvailable(cfg: SyncConfig): boolean {
  return existsSync(serialDir(cfg));
}

const STATUS_FILE = ".operational_status.json";

export function readStatus(cfg: SyncConfig): Record<string, string | number> | null {
  try {
    return parseOperationalStatus(readFileSync(join(serialDir(cfg), STATUS_FILE), "utf8"));
  } catch {
    return null;
  }
}

/** Diff `prev` against the current folder, reading the status file for changed keys. */
export function diffAgainst(cfg: SyncConfig, prev: Snapshot, prevStatus: Record<string, unknown> | undefined) {
  const next = buildSnapshot(cfg);
  const statusNext = readStatus(cfg) ?? undefined;
  const events = diffSnapshots(prev, next, kaffelogicNano7, {
    serial: cfg.serial,
    statusPrev: prevStatus ?? {},
    statusNext,
  });
  return { next, events, status: statusNext };
}

export interface Watcher {
  stop(): void;
}

const DEBOUNCE_MS = 500;

/**
 * Watch the serial folder. On start, diffs against the saved snapshot to report changes
 * that happened while not running. Emits events and persists the snapshot after each batch.
 */
export function watchSource(
  cfg: SyncConfig,
  onEvents: (events: SyncEvent[]) => void,
): Watcher {
  const dir = serialDir(cfg);
  let snap: Snapshot = loadSnapshot(cfg.snapshotPath) ?? buildSnapshot(cfg);
  let status = readStatus(cfg) ?? undefined;
  let up = existsSync(dir);
  let watcher: FSWatcher | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let stopped = false;

  const base = () => ({ at: new Date().toISOString(), roasterId: cfg.roasterId, serial: cfg.serial });

  const rescan = () => {
    timer = null;
    if (stopped) return;
    const nowUp = existsSync(dir);
    const out: SyncEvent[] = [];
    if (nowUp !== up) {
      up = nowUp;
      out.push({ ...base(), kind: nowUp ? "source-up" : "source-down" });
    }
    if (nowUp) {
      if (!watcher) attach();
      const r = diffAgainst(cfg, snap, status);
      out.push(...r.events);
      snap = r.next;
      status = r.status ?? status;
      saveSnapshot(cfg.snapshotPath, snap);
    }
    if (out.length) onEvents(out);
  };

  const schedule = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(rescan, DEBOUNCE_MS);
  };

  function attach() {
    try {
      watcher = watch(dir, { recursive: true }, schedule);
      watcher.on("error", () => {
        watcher?.close();
        watcher = null;
        schedule();
      });
    } catch {
      watcher = null;
    }
  }

  if (up) attach();
  // Catch-up pass; if the folder is missing, poll for it to appear.
  schedule();
  const poll = setInterval(() => {
    if (existsSync(dir) !== up) schedule();
  }, 5000);

  return {
    stop() {
      stopped = true;
      if (timer) clearTimeout(timer);
      clearInterval(poll);
      watcher?.close();
    },
  };
}
