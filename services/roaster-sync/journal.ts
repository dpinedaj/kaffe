import { appendFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname } from "node:path";
import type { Snapshot } from "../../src/roast/roasters/sync";
import type { SyncEvent } from "../../src/roast/roasters/types";

export function appendEvents(path: string, events: SyncEvent[]): void {
  if (!events.length) return;
  mkdirSync(dirname(path), { recursive: true });
  appendFileSync(path, events.map((e) => JSON.stringify(e)).join("\n") + "\n");
}

export function loadSnapshot(path: string): Snapshot | null {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, "utf8")) as Snapshot;
  } catch {
    return null;
  }
}

export function saveSnapshot(path: string, snap: Snapshot): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, JSON.stringify(snap, null, 1));
}
