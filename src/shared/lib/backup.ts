import { migrateProfile, type SavedProfile, MAX_ROAST_RECORDS, TASTE_LOG_LIMIT, EXTRACT_HISTORY_LIMIT, JOURNAL_PER_COFFEE, MAX_SESSIONS } from "./storage";
import { contentText } from "./editTime";
import type { MessageKey } from "../../i18n/en";
import { idbAvailable, idbGetAll, idbPutMany, idbUpdate } from "./idb";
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
  /**
   * Replace keeps this device's value when the file has none. For data an older version did not write: its file
   * must not wipe the newer meaning and leave only the old one.
   */
  keepWhenMissing?: boolean;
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
  { key: "kaffe.grinderCorrection.v2", kind: "map", area: "brew", keepWhenMissing: true },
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
  /** Reading failed, so what this device has is unknown. Never written to a file; see BackupFile.chatsMissing. */
  unreadable?: true;
}

export interface BackupFile {
  kind: typeof BACKUP_KIND;
  version: number;
  exportedAt: string;
  data: Record<string, unknown>;
  idb?: BackupIdb;
  /** The Coach chats could not be read when the file was made: Replace leaves this device's chats alone. */
  chatsMissing?: true;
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

/** Everything in IndexedDB that backs up, or undefined when there is none (or no IndexedDB at all). A failed read
 * says so with `unreadable`. */
export async function readIdbSection(): Promise<BackupIdb | undefined> {
  if (!idbAvailable()) return undefined;
  try {
    const chats = (await idbGetAll<unknown>("coachChats")).map(cleanChat).filter((c): c is Record<string, unknown> => c !== null);
    return chats.length ? { coachChats: chats } : undefined;
  } catch {
    return { unreadable: true };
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
  return {
    kind: BACKUP_KIND,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    data,
    ...(idb?.coachChats?.length ? { idb } : {}),
    ...(idb?.unreadable ? { chatsMissing: true as const } : {}),
  };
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
  const chatsMissing = raw.chatsMissing === true && !idb ? { chatsMissing: true as const } : {};
  return { ok: true, backup: { kind: BACKUP_KIND, version: BACKUP_VERSION, exportedAt, data, ...(idb ? { idb } : {}), ...chatsMissing }, ignored };
}

export interface BackupCounts {
  coffees: number;
  journal: number;
  recipes: number;
  tasteLog: number;
  /** Library plans. */
  library: number;
  /** Roast records inside the Library plans. */
  roasts: number;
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
    roasts: roastIds(backup.data["kaffe.library.v1"]).size,
    green: n("kaffe.green.v1"),
    cupping: n("kaffe.cupping.v1"),
    chats: backup.idb?.coachChats?.length ?? 0,
  };
}

/** Every roast record in a list of Library plans, as "plan|roast". */
function roastIds(plans: unknown): Set<string> {
  const out = new Set<string>();
  for (const p of Array.isArray(plans) ? plans : []) {
    if (!isObject(p) || !Array.isArray(p.roasts)) continue;
    for (const r of p.roasts) if (isObject(r) && typeof r.id === "string") out.add(`${String(p.id)}|${r.id}`);
  }
  return out;
}

export type RestoreMode = "merge" | "replace";

/** Edit time of an item, when it carries one: ISO text (recipes, coffees, plans, lots, cuppings) or epoch ms
 * (Coach chats). `createdAt` is not an edit time. */
function editTimeOf(x: unknown): number | undefined {
  if (!isObject(x)) return undefined;
  const v = x.updatedAt;
  const t = typeof v === "number" ? v : typeof v === "string" ? Date.parse(v) : NaN;
  return Number.isFinite(t) && t > 0 ? t : undefined;
}

/** Is the incoming copy the later edit? An item edited since edit times exist is taken as later than a copy
 * with none (never edited, or not since before them). With no time on either side, or a tie, the current copy
 * stays. */
function incomingIsLater(cur: unknown, inc: unknown): boolean {
  const inT = editTimeOf(inc);
  if (inT === undefined) return false;
  const curT = editTimeOf(cur);
  return curT === undefined || inT > curT;
}

/** Roast record time (ISO time of Start), when known. Records from before this version carry none (0). */
function roastTimeOf(x: unknown): number {
  if (!isObject(x) || typeof x.at !== "string") return 0;
  const t = Date.parse(x.at);
  return Number.isNaN(t) ? 0 : t;
}

/** Every roast of both sides by id, oldest first, not yet capped. Two records of one roast are joined: every
 * field either side has; where both have one, the record with the newer time wins, else the current one. */
function joinRoasts(cur: unknown[], inc: unknown[]): unknown[] {
  const byId = new Map<string, Record<string, unknown>>();
  for (const r of [...cur, ...inc]) {
    if (!isObject(r) || typeof r.id !== "string") continue;
    const prev = byId.get(r.id);
    byId.set(r.id, !prev ? r : roastTimeOf(r) > roastTimeOf(prev) ? { ...prev, ...r } : { ...r, ...prev });
  }
  return [...byId.values()].sort((a, b) => roastTimeOf(a) - roastTimeOf(b));
}

/** Library profiles keep their roasts capped at MAX_ROAST_RECORDS, newest kept. */
function capLibraryProfileRoasts(p: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(p.roasts)) return p;
  return { ...p, roasts: [...p.roasts].sort((a, b) => roastTimeOf(a) - roastTimeOf(b)).slice(-MAX_ROAST_RECORDS) };
}

/** Which headline count a list belongs to; other lists are merged but not reported. */
const COUNT_OF: Record<string, keyof BackupCounts> = {
  "kaffe.coffees.v1": "coffees",
  "kaffe.journal.v1": "journal",
  "kaffe.brew.mine.v1": "recipes",
  "kaffe.taste.v1": "tasteLog",
  "kaffe.library.v1": "library",
  "kaffe.green.v1": "green",
  "kaffe.cupping.v1": "cupping",
};

const noCounts = (): BackupCounts => ({ coffees: 0, journal: 0, recipes: 0, tasteLog: 0, library: 0, roasts: 0, green: 0, cupping: 0, chats: 0 });

/** What a restore did, for the dialog. All but `written` is filled by a merge only. */
export interface RestoreReport {
  /** Storage keys written (the Coach chat store counts as one). */
  written: number;
  added: BackupCounts;
  /** Items on this device that the merge changed. */
  updated: BackupCounts;
  /** Items that differ and have no edit time on either side: this device's copy stayed. */
  keptUndated: BackupCounts;
  /** Names of the Library plans whose roasts from both sides passed the limit, so the oldest were left out. */
  trimmedPlans: string[];
  /** Lists whose limit left older entries out: the line to show and the limit. */
  trimmedLists: { note: MessageKey; max: number }[];
  /** A merge put something on this device that was not there (also in lists the counts don't cover). */
  changed: boolean;
}

const emptyReport = (): RestoreReport => ({ written: 0, added: noCounts(), updated: noCounts(), keptUndated: noCounts(), trimmedPlans: [], trimmedLists: [], changed: false });

/** The parts of a journal entry that carry their own save time. */
const TIMED_PARTS = [
  ["taste", "tasteAt"],
  ["extract", "extractAt"],
] as const;

/** What a journal entry says about the grind dial; `grindModel` tells how the numbers are counted. */
const GRIND_PART = ["setting", "settingLabel", "modelAt", "grindModel"] as const;

/** The two sides' dial numbers are counted differently: the marked side's are kept together. */
function grindSide(cur: Record<string, unknown>, inc: Record<string, unknown>) {
  return !cur.grindModel && inc.grindModel && inc.grinderId === cur.grinderId ? inc : undefined;
}

const savedAt = (v: unknown) => (typeof v === "string" ? Date.parse(v) || 0 : 0);

/** A journal entry joined by field: what either side has stays. Where both have a taste or a reading, the one
 * saved later wins (one with a time beats one without); with no time on either side, the current one. */
function joinEntries(cur: Record<string, unknown>, inc: Record<string, unknown>): Record<string, unknown> {
  const out = { ...inc, ...cur };
  const marked = grindSide(cur, inc);
  if (marked) for (const f of GRIND_PART) if (marked[f] !== undefined) out[f] = marked[f];
  // An unmarked copy must not lend its dial numbers to a marked one: they may be counted differently.
  if (cur.grindModel && !inc.grindModel) for (const f of GRIND_PART) if (cur[f] === undefined) delete out[f];
  for (const [part, time] of TIMED_PARTS) {
    if (inc[part] && savedAt(inc[time]) > savedAt(cur[time])) {
      out[part] = inc[part];
      out[time] = inc[time];
    }
  }
  return out;
}

/** Count one item found on both sides; `merged` is what will be stored. */
function tally(report: RestoreReport, kind: keyof BackupCounts | undefined, cur: unknown, inc: unknown, merged: unknown) {
  // A newer save time on the same content is not a change to report.
  const times = ["updatedAt", "tasteAt", "extractAt"];
  const differs = contentText(merged, times) !== contentText(cur, times);
  if (differs) report.changed = true;
  if (!kind) return;
  if (differs) report.updated[kind]++;
  // A plan's roasts are joined, so a difference in them alone is not a copy that was left behind.
  const skip = kind === "library" ? ["roasts"] : [];
  // A journal entry is joined by field, so only a field both sides have, differently, is left behind.
  // A taste or reading the file saved with a time was settled by it, so it is not left behind either. One this
  // device timed and the file did not is: the file's may be the newer one.
  let other = inc;
  if (kind === "journal") {
    const theirs: Record<string, unknown> = { ...(merged as object), ...(inc as object) };
    for (const [part, time] of TIMED_PARTS) {
      const m = merged as Record<string, unknown>;
      if (savedAt((inc as Record<string, unknown>)[time])) theirs[part] = m[part];
      theirs[time] = m[time];
    }
    const m = merged as Record<string, unknown>;
    if (!(cur as Record<string, unknown>).grindModel !== !(inc as Record<string, unknown>).grindModel) {
      for (const f of GRIND_PART) theirs[f] = m[f];
    }
    other = theirs;
  }
  const mine = kind === "journal" ? merged : cur;
  if (editTimeOf(cur) === undefined && editTimeOf(inc) === undefined && contentText(mine, skip) !== contentText(other, skip)) {
    report.keptUndated[kind]++;
  }
}

/** Two versions of the same list item: the later edit wins (see incomingIsLater). Journal entries are joined by
 * field (see joinEntries). Library plans also keep the
 * roasts of both sides, up to MAX_ROAST_RECORDS. */
function mergeItemFor(spec: BackupKey, cur: unknown, inc: unknown, report: RestoreReport): unknown {
  if (spec.key === "kaffe.journal.v1") return joinEntries(cur as Record<string, unknown>, inc as Record<string, unknown>);
  const winner = incomingIsLater(cur, inc) ? inc : cur;
  if (spec.key !== "kaffe.library.v1") return winner;
  const roasts = joinRoasts(
    ((cur as Record<string, unknown>).roasts ?? []) as unknown[],
    ((inc as Record<string, unknown>).roasts ?? []) as unknown[],
  );
  if (roasts.length > MAX_ROAST_RECORDS) {
    const { curveName, name } = winner as { curveName?: unknown; name?: unknown };
    report.trimmedPlans.push(String(curveName || name || ""));
  }
  const out = { ...(winner as Record<string, unknown>) };
  if (roasts.length) out.roasts = roasts.slice(-MAX_ROAST_RECORDS);
  return out;
}

function mergeList(spec: BackupKey, current: unknown[], incoming: unknown[], report: RestoreReport): unknown[] {
  const kind = COUNT_OF[spec.key];
  const byId = new Map<string, unknown>();
  for (const x of current) byId.set(identityOf(spec, x), x);
  const result = [...current];
  for (const x of incoming) {
    const id = identityOf(spec, x);
    const cur = byId.get(id);
    if (cur === undefined) {
      byId.set(id, x);
      result.push(x);
      continue;
    }
    const merged = mergeItemFor(spec, cur, x, report);
    tally(report, kind, cur, x, merged);
    if (merged !== cur) {
      result[result.indexOf(cur)] = merged;
      byId.set(id, merged);
    }
  }
  // Lists with a limit are sorted newest first and capped, so what a later save drops is the oldest.
  const kept = capList(spec.key, result, report);
  // Only what stays counts: an item the cap left out was not added.
  const had = new Set(current.map((x) => identityOf(spec, x)));
  const has = new Set(kept.map((x) => identityOf(spec, x)));
  const added = [...has].filter((id) => !had.has(id)).length;
  if (added || [...had].some((id) => !has.has(id))) report.changed = true;
  if (kind) report.added[kind] += added;
  if (spec.key === "kaffe.library.v1") {
    const plans = kept.map((x) => capLibraryProfileRoasts(x as Record<string, unknown>));
    const hadRoasts = roastIds(current);
    report.added.roasts += [...roastIds(plans)].filter((id) => !hadRoasts.has(id)).length;
    return plans;
  }
  return kept;
}

/** The lists the app itself keeps short, with the limit and the time each one is ordered by. */
const LIST_LIMITS: Record<string, { max: number; time: "at" | "startedAt"; perLot?: boolean; note: MessageKey }> = {
  "kaffe.taste.v1": { max: TASTE_LOG_LIMIT, time: "at", note: "backup.trimmedTasteLog" },
  "kaffe.extract.v1": { max: EXTRACT_HISTORY_LIMIT, time: "at", note: "backup.trimmedExtract" },
  "kaffe.journal.v1": { max: JOURNAL_PER_COFFEE, time: "at", perLot: true, note: "backup.trimmedJournal" },
  "kaffe.listenSessions": { max: MAX_SESSIONS, time: "startedAt", note: "backup.trimmedSessions" },
};

/** Newest first, at most the list's limit (the journal's is per coffee). Other lists are returned as they are. */
function capList(key: string, items: unknown[], report: RestoreReport): unknown[] {
  const limit = LIST_LIMITS[key];
  if (!limit) return items;
  const time = (x: unknown) => Date.parse(String((x as Record<string, unknown>)[limit.time])) || 0;
  const seen = new Map<string, number>();
  const kept = [...items].sort((a, b) => time(b) - time(a)).filter((x) => {
    const group = limit.perLot ? String((x as Record<string, unknown>).lot) : "";
    const n = (seen.get(group) ?? 0) + 1;
    seen.set(group, n);
    return n <= limit.max;
  });
  if (kept.length < items.length) report.trimmedLists.push({ note: limit.note, max: limit.max });
  return kept;
}

/** Thrown by applyBackup when storage refused a write; everything was put back as it was. */
export class BackupRestoreError extends Error {
  constructor() {
    super("backup restore failed");
    this.name = "BackupRestoreError";
  }
}

/**
 * Write a validated backup into storage.
 *
 * Replace: every backed-up key is cleared first, so the device ends up as the file says. The exception is the Coach
 * chats when the file is marked `chatsMissing`: they stay.
 *
 * Merge: only data (the lists, and Coach chats) is written. An item new to this device is added. An item on
 * both sides is overwritten by the file's copy when that is the later edit (see incomingIsLater); Library plans
 * keep the roasts and roast fields of both sides, up to MAX_ROAST_RECORDS. Preferences (every text and map key:
 * timer, scale, voice, grinder, water, language...) are never written, not even when this device has none.
 *
 * Coach chats (IndexedDB) go in after localStorage succeeded, in one transaction: merged as above, or the whole
 * store swapped on replace. `onChatsSkipped` is called when the file's chats could not be written (IndexedDB
 * missing or broken, e.g. some private windows): the brew and roast data is still restored.
 *
 * All-or-nothing for localStorage: the new values are worked out first, and if any write fails (quota) every key
 * is put back and BackupRestoreError is thrown.
 */
export async function applyBackup(
  storage: StorageLike,
  backup: BackupFile,
  mode: RestoreMode,
  onChatsSkipped?: () => void,
): Promise<RestoreReport> {
  const report = emptyReport();
  const before = new Map<string, string | null>();
  const next = new Map<string, string | null>();
  for (const spec of BACKUP_KEYS) {
    // A merge writes data (lists) only: everything else is a preference of this device.
    if (mode === "merge" && spec.kind !== "list") continue;
    const existing = storage.getItem(spec.key);
    before.set(spec.key, existing);
    const incoming = backup.data[spec.key];
    let value: unknown = incoming;
    if (incoming !== undefined && mode === "merge") {
      const cur = parseJson(existing);
      value = mergeList(spec, Array.isArray(cur) ? cur : [], incoming as unknown[], report);
    }
    if (incoming !== undefined) next.set(spec.key, spec.kind === "text" ? (value as string) : JSON.stringify(value));
    else if (mode === "replace" && !spec.keepWhenMissing) next.set(spec.key, null);
  }
  const rollback = () => {
    // Twice: a list that was longer may not fit until the ones that grew are back to their old size.
    for (const [key, old] of [...before, ...before]) {
      try {
        if (old === null) storage.removeItem(key);
        else storage.setItem(key, old);
      } catch {
        /* the second pass has the room */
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
  for (const v of next.values()) if (v !== null) report.written++;
  const chats = backup.idb?.coachChats;
  if (chats || (mode === "replace" && !backup.chatsMissing)) {
    let ok = true;
    // Counted apart: chats are reported only once they are written.
    const chatReport = emptyReport();
    try {
      if (!idbAvailable()) {
        if (chats?.length) throw new Error("IndexedDB unavailable");
      } else if (mode === "replace") {
        await idbPutMany("coachChats", (chats ?? []) as object[], true);
      } else if (chats?.length) {
        await idbUpdate<{ id: string }>("coachChats", (stored) => {
          const have = new Map<string, unknown>(stored.map((c) => [c.id, c]));
          const put: object[] = [];
          for (const c of chats as { id: string }[]) {
            const prev = have.get(c.id);
            if (prev === undefined) {
              have.set(c.id, c);
              put.push(c);
              chatReport.added.chats++;
              continue;
            }
            const merged = incomingIsLater(prev, c) ? c : prev;
            tally(chatReport, "chats", prev, c, merged);
            have.set(c.id, merged);
            if (merged !== prev) put.push(merged as object);
          }
          return put;
        });
        report.added.chats = chatReport.added.chats;
        report.updated.chats = chatReport.updated.chats;
        report.keptUndated.chats = chatReport.keptUndated.chats;
        report.changed ||= chatReport.changed || chatReport.added.chats > 0;
      }
    } catch {
      // The localStorage part is already in and fine: keep it. Only chats the file carried are worth reporting.
      ok = false;
      if (chats?.length) onChatsSkipped?.();
    }
    if (ok) report.written += chats?.length ? 1 : 0;
  }
  return report;
}
