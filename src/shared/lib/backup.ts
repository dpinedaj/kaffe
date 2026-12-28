import { migrateProfile, type SavedProfile, MAX_ROAST_RECORDS } from "./storage";
import { idbAvailable, idbGetAll, idbPutMany } from "./idb";
import { sanitizeSources } from "./ai/skills/sources";
import { KNOWN_SKILL_IDS } from "./ai/skills/types";

/**
 * One-file backup of everything Kaffe keeps on this device (localStorage keys under `kaffe.`).
 * Nothing leaves the browser: the file is downloaded or saved to a folder the person picks.
 * The BYOK API key is deliberately not part of it.
 */
export const BACKUP_KIND = "kaffe.backup";
export const BACKUP_VERSION = 1;
/** A backup file bigger than this is refused before it is read (real ones are well under 1 MB). */
export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;

/** list = JSON array (items are the same when their `idFields` match, else when equal by value); map = JSON object; text = plain string. */
export interface BackupKey {
  key: string;
  kind: "list" | "map" | "text";
  /** String fields that identify a list item (what the real type has: `id`, or lot + time + method for log entries). */
  idFields?: string[];
  area: "brew" | "roast" | "settings";
}

export const BACKUP_KEYS: BackupKey[] = [
  // Brew
  { key: "kaffe.coffees.v1", kind: "list", idFields: ["id"], area: "brew" },
  { key: "kaffe.journal.v1", kind: "list", idFields: ["lot", "at", "method"], area: "brew" },
  { key: "kaffe.taste.v1", kind: "list", idFields: ["lot", "at", "method"], area: "brew" },
  { key: "kaffe.brew.mine.v1", kind: "list", idFields: ["id"], area: "brew" },
  { key: "kaffe.extract.v1", kind: "list", idFields: ["at", "method"], area: "brew" },
  { key: "kaffe.grinder", kind: "text", area: "brew" },
  { key: "kaffe.grinderOffset.v1", kind: "map", area: "brew" },
  { key: "kaffe.voice.v1", kind: "map", area: "brew" },
  { key: "kaffe.voiceAdded.v1", kind: "map", area: "brew" },
  { key: "kaffe.brew.bag.v1", kind: "map", area: "brew" },
  { key: "kaffe.brew.water", kind: "text", area: "brew" },
  { key: "kaffe.brew.waterChoice", kind: "text", area: "brew" },
  { key: "kaffe.brew.brewer.aeropress", kind: "map", area: "brew" },
  { key: "kaffe.brew.brewer.frenchpress", kind: "map", area: "brew" },
  { key: "kaffe.brew.brewer.clever", kind: "map", area: "brew" },
  { key: "kaffe.brew.brewer.switch", kind: "map", area: "brew" },
  { key: "kaffe.brew.brewer.siphon", kind: "map", area: "brew" },
  { key: "kaffe.brew.kitchenAltitudeM", kind: "text", area: "brew" },
  { key: "kaffe.brew.recentBrewers", kind: "text", area: "brew" },
  { key: "kaffe.extract.target", kind: "text", area: "brew" },
  { key: "kaffe.timer.sound", kind: "text", area: "brew" },
  { key: "kaffe.timer.voice", kind: "text", area: "brew" },
  { key: "kaffe.timer.large", kind: "text", area: "brew" },
  { key: "kaffe.timer.contrast", kind: "text", area: "brew" },
  { key: "kaffe.scale.autostart", kind: "text", area: "brew" },
  // Roast
  { key: "kaffe.library.v1", kind: "list", idFields: ["id"], area: "roast" },
  { key: "kaffe.green.v1", kind: "list", idFields: ["id"], area: "roast" },
  { key: "kaffe.cupping.v1", kind: "list", idFields: ["id"], area: "roast" },
  { key: "kaffe.listenSessions", kind: "list", idFields: ["id"], area: "roast" },
  { key: "kaffe.densityVolumeMl", kind: "text", area: "roast" },
  { key: "kaffe.ai.liveCommentary", kind: "text", area: "roast" },
  // Settings
  { key: "kaffe.mode", kind: "text", area: "settings" },
  { key: "kaffe.roaster", kind: "text", area: "settings" },
  { key: "kaffe.locale", kind: "text", area: "settings" },
  { key: "kaffe.brewStyle", kind: "text", area: "settings" },
  { key: "kaffe.brew.afterTab", kind: "text", area: "settings" },
  { key: "kaffe.learning", kind: "text", area: "settings" },
  { key: "kaffe.luci.hidden", kind: "text", area: "settings" },
];

/** `kaffe.*` strings in the code that are not stored data, or that must never be exported. */
export const BACKUP_EXCLUDED: string[] = [
  "kaffe.ai.byok.v1", // the person's own API key: never written to a file
  "kaffe.brew-recipe", // file-format markers, not storage keys
  "kaffe.brew-recipe-pack",
  "kaffe.community-recipe",
  "kaffe.community-grinder",
  "kaffe.backup",
  // per-device UI state, not data: one-time scroll peeks and the pending "rate this cup" reminder
  "kaffe.brew.peekedRecipes",
  "kaffe.brew.peeked",
  "kaffe.brew.rate",
  "kaffe.theme", // per-device appearance (System / Light / Dark)
  "kaffe.colours", // per-device appearance (colour style)
  "kaffe.luci.pos", // where Luci was carried on this screen size
  "kaffe.luci.e2e", // a test-only switch
];

/** IndexedDB records by store name (today only Coach chats). Optional: older files and devices without IndexedDB have none. */
export interface BackupIdb {
  coachChats?: unknown[];
}

export interface BackupFile {
  kind: typeof BACKUP_KIND;
  version: number;
  exportedAt: string;
  data: Record<string, unknown>;
  idb?: BackupIdb;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function parseJson(raw: string | null): unknown {
  if (raw == null) return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

const hasIdentity = (spec: BackupKey, x: Record<string, unknown>) => !spec.idFields || spec.idFields.every((f) => typeof x[f] === "string");
const identityOf = (spec: BackupKey, x: unknown) =>
  spec.idFields ? spec.idFields.map((f) => String((x as Record<string, unknown>)[f])).join("|") : JSON.stringify(x);

/** Keep only well-formed items of a list: objects, with string identity fields when the key has them. */
function cleanList(spec: BackupKey, value: unknown): unknown[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const items = value.filter((x) => isObject(x) && hasIdentity(spec, x));
  if (spec.key === "kaffe.library.v1") {
    return items
      .filter((x) => typeof (x as { kproText?: unknown }).kproText === "string")
      .map((x) => {
        const p = migrateProfile(x as unknown as SavedProfile);
        return capLibraryProfileRoasts(p as unknown as Record<string, unknown>);
      });
  }
  return items;
}

function cleanValue(spec: BackupKey, value: unknown): unknown {
  if (spec.kind === "list") return cleanList(spec, value);
  if (spec.kind === "map") return isObject(value) ? value : undefined;
  return typeof value === "string" && value.length <= 4000 ? value : undefined;
}

const str = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
const num = (v: unknown, fallback: number) => (typeof v === "number" && Number.isFinite(v) ? v : fallback);

/** One Coach chat from a file, rebuilt field by field; null when it is not a chat. */
export function cleanChat(raw: unknown): Record<string, unknown> | null {
  if (!isObject(raw) || typeof raw.id !== "string" || !raw.id || raw.id.length > 80 || !Array.isArray(raw.messages)) return null;
  const messages = raw.messages
    .filter((m): m is Record<string, unknown> => isObject(m) && (m.role === "user" || m.role === "assistant") && typeof m.content === "string")
    .map((m) => {
      // Keep what a reply carried: the skill it used (a known id only), web sources (http(s) links only) and the
      // "no action" note. Without them a restored research reply would lose its citations and its sources rule.
      const sources = sanitizeSources(m.sources);
      return {
        role: m.role,
        content: (m.content as string).slice(0, 40_000),
        at: num(m.at, 0),
        ...(typeof m.skill === "string" && (KNOWN_SKILL_IDS as readonly string[]).includes(m.skill) ? { skill: m.skill } : {}),
        ...(sources.length ? { sources } : {}),
        ...(m.noAction === true ? { noAction: true } : {}),
      };
    });
  const attachments = (Array.isArray(raw.attachments) ? raw.attachments : [])
    .filter((a): a is Record<string, unknown> => isObject(a) && typeof a.context === "string")
    .map((a) => ({
      kind: ["studio", "overlay", "library", "live", "brew"].includes(a.kind as string) ? a.kind : "studio",
      label: str(a.label, 120) ?? "",
      context: (a.context as string).slice(0, 20_000),
    }));
  return {
    id: raw.id,
    area: raw.area === "brew" ? "brew" : "roast",
    title: str(raw.title, 80) ?? "",
    createdAt: num(raw.createdAt, 0),
    updatedAt: num(raw.updatedAt, 0),
    attachments,
    messages,
    ...(typeof raw.webSearch === "boolean" ? { webSearch: raw.webSearch } : {}),
  };
}

/** Everything in IndexedDB that backs up, or undefined when there is none (or IndexedDB is unavailable). */
export async function readIdbSection(): Promise<BackupIdb | undefined> {
  if (!idbAvailable()) return undefined;
  try {
    const chats = (await idbGetAll<unknown>("coachChats")).map(cleanChat).filter((c): c is Record<string, unknown> => c !== null);
    return chats.length ? { coachChats: chats } : undefined;
  } catch {
    return undefined;
  }
}

/** Everything Kaffe stores, as one versioned object. Keys that are absent or unreadable are left out. `idb` comes from readIdbSection. */
export function buildBackup(storage: StorageLike, now: Date = new Date(), idb?: BackupIdb): BackupFile {
  const data: Record<string, unknown> = {};
  for (const spec of BACKUP_KEYS) {
    const raw = storage.getItem(spec.key);
    if (raw == null) continue;
    const value = cleanValue(spec, spec.kind === "text" ? raw : parseJson(raw));
    if (value !== undefined) data[spec.key] = value;
  }
  return { kind: BACKUP_KIND, version: BACKUP_VERSION, exportedAt: now.toISOString(), data, ...(idb?.coachChats?.length ? { idb } : {}) };
}

export function serializeBackup(backup: BackupFile): string {
  return JSON.stringify(backup, null, 2);
}

export function backupFileName(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `kaffe-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.json`;
}

/** Name for sharing through the device's share sheet: text/plain so Android and Chromium accept it. */
export function shareFileName(now: Date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `kaffe-backup-${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}.txt`;
}

export type BackupError = "tooBig" | "notJson" | "notBackup" | "newer" | "empty";

export type ParsedBackup = { ok: true; backup: BackupFile; ignored: number } | { ok: false; error: BackupError };

/** Validate a file's text. Unknown keys are ignored (counted), malformed values and items are dropped. */
export function parseBackup(text: string): ParsedBackup {
  if (text.length > MAX_BACKUP_BYTES) return { ok: false, error: "tooBig" };
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "notJson" };
  }
  if (!isObject(raw) || raw.kind !== BACKUP_KIND || !isObject(raw.data) || typeof raw.version !== "number") {
    return { ok: false, error: "notBackup" };
  }
  if (raw.version > BACKUP_VERSION || raw.version < 1) return { ok: false, error: "newer" };
  const known = new Map(BACKUP_KEYS.map((s) => [s.key, s]));
  const data: Record<string, unknown> = {};
  let ignored = 0;
  for (const [key, value] of Object.entries(raw.data)) {
    const spec = known.get(key);
    if (!spec) {
      ignored++;
      continue;
    }
    const clean = cleanValue(spec, value);
    if (clean === undefined) ignored++;
    else data[key] = clean;
  }
  let idb: BackupIdb | undefined;
  if (isObject(raw.idb) && Array.isArray(raw.idb.coachChats)) {
    const chats = raw.idb.coachChats.map(cleanChat).filter((c): c is Record<string, unknown> => c !== null);
    ignored += raw.idb.coachChats.length - chats.length;
    if (chats.length) idb = { coachChats: chats };
  }
  if (Object.keys(data).length === 0 && !idb) return { ok: false, error: "empty" };
  const exportedAt = typeof raw.exportedAt === "string" ? raw.exportedAt : "";
  return { ok: true, backup: { kind: BACKUP_KIND, version: BACKUP_VERSION, exportedAt, data, ...(idb ? { idb } : {}) }, ignored };
}

export interface BackupCounts {
  coffees: number;
  journal: number;
  recipes: number;
  tasteLog: number;
  library: number;
  green: number;
  cupping: number;
  chats: number;
}

/** Headline item counts in a backup, for the confirm step. */
export function countBackup(backup: BackupFile): BackupCounts {
  const n = (k: string) => (Array.isArray(backup.data[k]) ? (backup.data[k] as unknown[]).length : 0);
  return {
    coffees: n("kaffe.coffees.v1"),
    journal: n("kaffe.journal.v1"),
    recipes: n("kaffe.brew.mine.v1"),
    tasteLog: n("kaffe.taste.v1"),
    library: n("kaffe.library.v1"),
    green: n("kaffe.green.v1"),
    cupping: n("kaffe.cupping.v1"),
    chats: backup.idb?.coachChats?.length ?? 0,
  };
}

export type RestoreMode = "merge" | "replace";

/** Edit time of an item, when it carries one: recipes hold ISO strings; Coach chats hold epoch ms.
 * Missing or old (0) means no edit time: the current copy stays, as today. */
function editTimeOf(x: unknown): number | undefined {
  if (!isObject(x)) return undefined;
  const v = x.updatedAt ?? x.createdAt;
  if (typeof v === "number" && Number.isFinite(v) && v > 0) return v;
  if (typeof v === "string") {
    const t = Date.parse(v);
    if (!Number.isNaN(t) && t > 0) return t;
  }
  return undefined;
}

/** Roast record time (ISO time of Start), when known. Records from before this version carry none (0). */
function roastTimeOf(x: unknown): number {
  if (!isObject(x) || typeof x.at !== "string") return 0;
  const t = Date.parse(x.at);
  return Number.isNaN(t) ? 0 : t;
}

/** One record array, newest first, capped at MAX_ROAST_RECORDS: the same id keeps the newer mark. */
function mergeRoasts(cur: unknown[], inc: unknown[]): unknown[] {
  const byId = new Map<string, unknown>();
  for (const r of cur as Record<string, unknown>[]) if (typeof r.id === "string") byId.set(r.id, r);
  for (const r of inc as Record<string, unknown>[]) {
    if (typeof r.id !== "string") continue;
    const prev = byId.get(r.id);
    if (prev === undefined || roastTimeOf(r) > roastTimeOf(prev)) byId.set(r.id, r);
  }
  return [...byId.values()].sort((a, b) => roastTimeOf(a) - roastTimeOf(b)).slice(-MAX_ROAST_RECORDS);
}

/** Library profiles keep their roasts capped at MAX_ROAST_RECORDS, newest kept. */
function capLibraryProfileRoasts(p: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(p.roasts)) return p;
  return { ...p, roasts: [...p.roasts].sort((a, b) => roastTimeOf(a) - roastTimeOf(b)).slice(-MAX_ROAST_RECORDS) };
}

/** Two versions of the same list item: the later edit wins, when both carry an edit time; otherwise the
 * current copy stays. Library profiles merge their roasts from both sides, and the newer profile wins
 * on profile fields. */
function mergeItemFor(spec: BackupKey, cur: unknown, inc: unknown): unknown {
  if (spec.key === "kaffe.library.v1") {
    const c = cur as Record<string, unknown>;
    const i = inc as Record<string, unknown>;
    const roasts = mergeRoasts((c.roasts ?? []) as unknown[], (i.roasts ?? []) as unknown[]);
    const curT = editTimeOf(c);
    const inT = editTimeOf(i);
    if (curT !== undefined && inT !== undefined && inT > curT) return { ...i, roasts };
    return { ...c, roasts };
  }
  const curT = editTimeOf(cur);
  const inT = editTimeOf(inc);
  if (curT !== undefined && inT !== undefined && inT > curT) return inc;
  return cur;
}

function mergeList(spec: BackupKey, current: unknown[], incoming: unknown[]): unknown[] {
  const byId = new Map<string, unknown>();
  for (const x of current) byId.set(identityOf(spec, x), x);
  const result = [...current];
  for (const x of incoming) {
    const id = identityOf(spec, x);
    const cur = byId.get(id);
    if (cur === undefined) { byId.set(id, x); result.push(x); continue; }
    const merged = mergeItemFor(spec, cur, x);
    if (merged !== cur) { const i = result.indexOf(cur); result[i] = merged; byId.set(id, merged); }
  }
  if (spec.key === "kaffe.library.v1") {
    return result.map((x) => capLibraryProfileRoasts(x as Record<string, unknown>));
  }
  return result;
}

/** Thrown by applyBackup when storage refused a write; everything was put back as it was. */
export class BackupRestoreError extends Error {
  constructor() {
    super("backup restore failed");
    this.name = "BackupRestoreError";
  }
}

/**
 * Write a validated backup into storage. Replace: every backed-up key is cleared first, so the device
 * ends up as the file says. Merge: nothing existing is overwritten; list items with a new identity are added,
 * missing map entries and settings are filled in. Returns the number of keys written.
 * Coach chats (IndexedDB) go in after localStorage succeeded, in one transaction: merge adds chats with a new id,
 * replace swaps the whole store. If that fails, localStorage is put back too.
 * All-or-nothing: the new values are worked out first, and if any write fails (quota) every key is put back and
 * BackupRestoreError is thrown.
 */
/**
 * `onChatsSkipped` is called when the file's Coach chats could not be written (IndexedDB missing or broken, e.g. some
 * private windows): the brew and roast data is still restored, only the chats are left out.
 */
export async function applyBackup(
  storage: StorageLike,
  backup: BackupFile,
  mode: RestoreMode,
  onChatsSkipped?: () => void,
): Promise<number> {
  const before = new Map<string, string | null>();
  const next = new Map<string, string | null>();
  for (const spec of BACKUP_KEYS) {
    if (mode === "merge" && spec.area === "settings") continue; // a merge never changes settings
    const existing = storage.getItem(spec.key);
    before.set(spec.key, existing);
    const incoming = backup.data[spec.key];
    let value: unknown = incoming;
    if (incoming !== undefined && mode === "merge" && existing != null) {
      if (spec.kind === "text") continue;
      const cur = parseJson(existing);
      if (spec.kind === "list" && Array.isArray(cur)) value = mergeList(spec, cur, incoming as unknown[]);
      else if (spec.kind === "map" && isObject(cur)) value = { ...(incoming as object), ...cur };
    }
    if (incoming !== undefined) next.set(spec.key, spec.kind === "text" ? (value as string) : JSON.stringify(value));
    else if (mode === "replace") next.set(spec.key, null);
  }
  const rollback = () => {
    for (const [key, old] of before) {
      try {
        if (old === null) storage.removeItem(key);
        else storage.setItem(key, old);
      } catch {
        /* putting back the old value cannot need more room than it had */
      }
    }
  };
  try {
    for (const [key, value] of next) {
      if (value === null) storage.removeItem(key);
      else storage.setItem(key, value);
    }
  } catch {
    rollback();
    throw new BackupRestoreError();
  }
  let written = 0;
  for (const v of next.values()) if (v !== null) written++;
  const chats = backup.idb?.coachChats;
  if (chats || mode === "replace") {
    let ok = true;
    try {
      if (!idbAvailable()) {
        if (chats?.length) throw new Error("IndexedDB unavailable");
      } else if (mode === "replace") {
        await idbPutMany("coachChats", (chats ?? []) as object[], true);
      } else if (chats?.length) {
        const have = new Map<string, unknown>();
        for (const c of (await idbGetAll<{ id: string }>("coachChats"))) have.set(c.id, c);
        for (const c of chats as { id: string }[]) {
          const prev = have.get(c.id);
          if (prev === undefined) { have.set(c.id, c); continue; }
          // Same id: the later edit wins, when both carry an edit time.
          const curT = editTimeOf(prev);
          const inT = editTimeOf(c);
          if (curT !== undefined && inT !== undefined && inT > curT) have.set(c.id, c);
        }
        await idbPutMany("coachChats", [...have.values()] as object[], true);
      }
    } catch {
      // The localStorage part is already in and fine: keep it. Only chats the file carried are worth reporting.
      ok = false;
      if (chats?.length) onChatsSkipped?.();
    }
    if (ok) written += chats?.length ? 1 : 0;
  }
  return written;
}
