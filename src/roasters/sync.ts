import type { RoasterAdapter, SyncEvent } from "./types";

export interface SnapshotEntry {
  size: number;
  mtimeMs: number;
  hash?: string;
}

/** Relative path (inside the roaster's folder) -> file stamp. */
export type Snapshot = Record<string, SnapshotEntry>;

export interface DiffOptions {
  serial?: string;
  now?: Date;
  /** Parsed contents of the status file before/after, used to report changed keys. */
  statusPrev?: Record<string, unknown>;
  statusNext?: Record<string, unknown>;
}

function changed(a: SnapshotEntry, b: SnapshotEntry): boolean {
  if (a.hash && b.hash) return a.hash !== b.hash;
  return a.size !== b.size || a.mtimeMs !== b.mtimeMs;
}

/** Pure diff of two snapshots into sync events, ordered by path. */
export function diffSnapshots(
  prev: Snapshot,
  next: Snapshot,
  adapter: RoasterAdapter,
  opts: DiffOptions = {},
): SyncEvent[] {
  const at = (opts.now ?? new Date()).toISOString();
  const base = { at, roasterId: adapter.info.id, serial: opts.serial };
  const events: SyncEvent[] = [];
  const paths = [...new Set([...Object.keys(prev), ...Object.keys(next)])].sort();
  for (const path of paths) {
    const kind = adapter.classifyPath(path);
    if (kind === "ignore") continue;
    const a = prev[path];
    const b = next[path];
    if (kind === "profile") {
      if (!a && b) events.push({ ...base, kind: "profile-added", file: path });
      else if (a && !b) events.push({ ...base, kind: "profile-removed", file: path });
      else if (a && b && changed(a, b)) events.push({ ...base, kind: "profile-changed", file: path });
    } else if (kind === "log") {
      if (!a && b) events.push({ ...base, kind: "log-added", file: path });
    } else if (kind === "status") {
      if (b && (!a || changed(a, b))) {
        const prevObj = opts.statusPrev ?? {};
        const nextObj = opts.statusNext ?? {};
        const keys = opts.statusNext
          ? [...new Set([...Object.keys(prevObj), ...Object.keys(nextObj)])].filter((k) => prevObj[k] !== nextObj[k])
          : undefined;
        events.push({ ...base, kind: "status-changed", file: path, detail: keys ? { changedKeys: keys, values: Object.fromEntries(keys.map((k) => [k, nextObj[k]])) } : undefined });
      }
    }
  }
  return events;
}
