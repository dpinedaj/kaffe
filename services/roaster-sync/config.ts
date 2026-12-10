import { existsSync, readFileSync } from "node:fs";
import { homedir, platform } from "node:os";
import { join, resolve } from "node:path";
import { parseStudioConfig } from "../../src/roast/roasters/kaffelogic/studio";
import type { LiveTransport } from "../../src/roast/roasters/types";

export interface SyncConfig {
  roasterId: "kaffelogic-nano7";
  source: "kaffelogic-studio";
  syncFolder: string;
  serial: string;
  journalPath: string;
  snapshotPath: string;
  /** Reserved for realtime tracking (KAF-60); not implemented. */
  live: { enabled: boolean; transport: LiveTransport; device?: string; pollMs: number };
}

export type ConfigResult = { ok: true; config: SyncConfig; origin: "file" | "auto" } | { ok: false; message: string };

export const ROOT = resolve(import.meta.dirname, "../..");
export const CONFIG_PATH = join(ROOT, "local/sync/config.json");

export function studioConfigPath(): string | null {
  if (platform() !== "darwin") return null;
  return join(homedir(), "Library/Application Support/com.kaffelogic/Kaffelogic Studio/config");
}

function withDefaults(partial: Partial<SyncConfig> & { syncFolder: string; serial: string }): SyncConfig {
  const abs = (p: string) => (p.startsWith("/") || /^[A-Za-z]:/.test(p) ? p : join(ROOT, p));
  return {
    roasterId: "kaffelogic-nano7",
    source: "kaffelogic-studio",
    journalPath: abs(partial.journalPath ?? "local/sync/journal.jsonl"),
    snapshotPath: abs(partial.snapshotPath ?? "local/sync/snapshot.json"),
    live: { enabled: false, transport: "none", pollMs: 1000, ...partial.live },
    syncFolder: partial.syncFolder,
    serial: partial.serial,
  };
}

export function loadConfig(): ConfigResult {
  if (existsSync(CONFIG_PATH)) {
    try {
      const j = JSON.parse(readFileSync(CONFIG_PATH, "utf8")) as Partial<SyncConfig>;
      if (!j.syncFolder || !j.serial) return { ok: false, message: "local/sync/config.json needs syncFolder and serial." };
      return { ok: true, config: withDefaults({ ...j, syncFolder: j.syncFolder, serial: j.serial }), origin: "file" };
    } catch (e) {
      return { ok: false, message: `Could not read local/sync/config.json: ${(e as Error).message}` };
    }
  }
  const p = studioConfigPath();
  if (!p) {
    return {
      ok: false,
      message: "Auto-detect only supports macOS. Create local/sync/config.json (see services/roaster-sync/config.example.json).",
    };
  }
  if (!existsSync(p)) {
    return { ok: false, message: "Kaffelogic Studio config not found. Create local/sync/config.json (see services/roaster-sync/config.example.json)." };
  }
  const studio = parseStudioConfig(readFileSync(p, "utf8"));
  if (!studio.syncFolder || !studio.serial) {
    return { ok: false, message: "Studio config has no sync_folder / last_connect_serial_num. Connect the roaster in Studio once, or write local/sync/config.json." };
  }
  return { ok: true, config: withDefaults({ syncFolder: studio.syncFolder, serial: studio.serial }), origin: "auto" };
}

/** Replace the home directory with `~` so paths are safe to show. */
export function tildify(p: string): string {
  const h = homedir();
  return p === h || p.startsWith(h + "/") ? "~" + p.slice(h.length) : p;
}
