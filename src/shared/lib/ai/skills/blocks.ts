import { BLOCK_TAGS, type BlockTag } from "./types";

export const MAX_BLOCKS = 3;

/**
 * Any fenced block: three or more backticks or tildes (some models, e.g. Gemini flash-lite, emit two backticks), an
 * optional info tag, the body, and the same fence again.
 */
const ANY_FENCE = /(`{2,}|~{3,})[^\S\n]*([\w.-]*)[^\S\n]*\n?([\s\S]*?)\1/g;

/** Info tags under which a JSON object may still be a Kaffe block: models often write ```json instead of the tag. */
const GENERIC_INFO = new Set(["", "json", "json5", "jsonc", "js", "javascript"]);

/**
 * Fields that tell the block kinds apart when a model used a generic fence. Kept to fields only one kind has; shared
 * code cannot import the areas, so the validators there still decide what is valid.
 */
const SIGNATURE: Record<BlockTag, readonly string[]> = {
  "kaffe-recipe": ["method", "doseG", "ratio", "steps"],
  "kaffe-check": ["diagnosis", "change"],
  "kaffe-profile": ["originId", "varietyId", "roastStyle", "level", "drinkPlan", "flavors", "expectFc", "densityGL", "altitudeM"],
};

interface Found {
  tag: BlockTag;
  /** The exact text of the block, fence included, to strip it from the prose. */
  raw: string;
  body: string;
}

function parseStrict(body: string): Record<string, unknown> | null {
  try {
    const raw = JSON.parse(body.trim()) as unknown;
    return raw && typeof raw === "object" && !Array.isArray(raw) ? (raw as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

/**
 * The near-JSON small models write, made strict: curly quotes, // and block comments, and trailing commas outside
 * strings. Only used when strict parsing failed.
 */
export function looseJson(body: string): string {
  const s = body.trim().replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"');
  return outsideStrings(outsideStrings(s, (c, rest) => (c === "/" && rest[1] === "/" ? (rest.match(/^[^\n]*/)?.[0].length ?? 1) : c === "/" && rest[1] === "*" ? (rest.indexOf("*/") < 0 ? rest.length : rest.indexOf("*/") + 2) : 0)),
    (c, rest) => (c === "," && /^,\s*[}\]]/.test(rest) ? 1 : 0));
}

/** Walks `s` outside JSON strings; `drop` returns how many characters to remove at a position (0 keeps it). */
function outsideStrings(s: string, drop: (c: string, rest: string) => number): string {
  let out = "";
  let inString = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inString) {
      out += c;
      if (c === "\\") out += s[++i] ?? "";
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    const n = drop(c, s.slice(i));
    if (n > 0) {
      i += n - 1;
      continue;
    }
    out += c;
  }
  return out;
}

function parseObject(body: string): Record<string, unknown> | null {
  return parseStrict(body) ?? parseStrict(looseJson(body));
}

/** Version 1, written as a number or (some models) as the string "1". */
export const isV1 = (v: unknown): boolean => v === 1 || v === "1";

/** Which block an untagged JSON object is: the kind with the most signature fields, or null when it has none. */
function classify(obj: Record<string, unknown>): BlockTag | null {
  let best: BlockTag | null = null;
  let score = 0;
  for (const tag of BLOCK_TAGS) {
    const n = SIGNATURE[tag].filter((k) => k in obj).length;
    if (n > score) [best, score] = [tag, n];
  }
  return best;
}

/** "kaffe-recipe", "kaffe_recipe", "Kaffe Recipe" → the block tag, or null. */
function tagFromInfo(info: string): BlockTag | null {
  const norm = info.toLowerCase().replace(/[_.\s]+/g, "-");
  return (BLOCK_TAGS as readonly string[]).includes(norm) ? (norm as BlockTag) : null;
}

/** The end index of the balanced JSON object starting at `start` (a "{"), or -1. Strings and escapes are respected. */
function objectEnd(text: string, start: number): number {
  let depth = 0;
  let inString = false;
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    if (inString) {
      if (c === "\\") i++;
      else if (c === '"') inString = false;
    } else if (c === '"') inString = true;
    else if (c === "{") depth++;
    else if (c === "}" && --depth === 0) return i + 1;
  }
  return -1;
}

/**
 * Every Kaffe block in a reply, in order. A fence tagged with a block name is that block whatever its body; a generic
 * fence (```json, ``` or none) counts only when its body is a JSON object that looks like one block kind. A reply with
 * no fences at all may still carry a bare object with "v": 1, which is read the same way.
 */
function findBlocks(text: string): Found[] {
  const out: Found[] = [];
  let fences = 0;
  for (const m of text.matchAll(ANY_FENCE)) {
    fences++;
    const [raw, , info, body] = m;
    const named = tagFromInfo(info);
    if (named) {
      out.push({ tag: named, raw, body });
      continue;
    }
    if (!GENERIC_INFO.has(info.toLowerCase()) && !info.toLowerCase().startsWith("kaffe")) continue;
    const obj = parseObject(body);
    const tag = obj && classify(obj);
    if (tag) out.push({ tag, raw, body });
  }
  if (fences > 0) return out;
  let after = 0;
  for (const m of text.matchAll(/\{\s*"v"\s*:/g)) {
    if (m.index < after) continue;
    const end = objectEnd(text, m.index);
    if (end < 0) continue;
    after = end;
    const raw = text.slice(m.index, end);
    const obj = parseObject(raw);
    const tag = obj && classify(obj);
    if (tag) out.push({ tag, raw, body: raw });
  }
  return out;
}

/**
 * Parsed JSON objects of every `tag` block. A block is dropped when it is not valid JSON,
 * not a plain object, or its `v` is not exactly 1 (a missing version counts as wrong).
 */
export function extractBlocks(text: string, tag: BlockTag, max = MAX_BLOCKS): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const f of findBlocks(text)) {
    if (out.length >= max) break;
    if (f.tag !== tag) continue;
    const raw = parseObject(f.body);
    if (raw && isV1(raw.v)) out.push(raw);
  }
  return out;
}

/**
 * What is wrong with the Kaffe blocks in a reply, in plain English for the reformat request: unreadable JSON or a
 * wrong version. Field-level problems come from the areas' own validators.
 */
export function blockIssues(text: string): string[] {
  const out: string[] = [];
  for (const f of findBlocks(text)) {
    const obj = parseObject(f.body);
    if (!obj) out.push(`The ${f.tag} block is not valid JSON: use double quotes, no comments, no trailing commas, one object.`);
    else if (!isV1(obj.v)) out.push(`The ${f.tag} block needs "v": 1 (the number one).`);
  }
  return out;
}

/** The reply without any of its Kaffe blocks (they are shown as cards). */
export function stripBlocks(text: string, tags: readonly BlockTag[] = BLOCK_TAGS): string {
  let out = text;
  for (const f of findBlocks(text)) if (tags.includes(f.tag)) out = out.replace(f.raw, "");
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

/** How many `tag` blocks the reply carries, readable or not. */
export function countBlockFences(text: string, tag: BlockTag): number {
  return findBlocks(text).filter((f) => f.tag === tag).length;
}

export function hasBlockFence(text: string, tag: BlockTag): boolean {
  return countBlockFences(text, tag) > 0;
}

/** Trimmed to `max` characters, cut back to the last whole word ("…chocolate y cuer" → "…chocolate y"). */
export function capWords(text: string, max: number): string {
  const s = text.trim().replace(/\s+/g, " ");
  if (s.length <= max) return s;
  const cut = s.slice(0, max + 1);
  const space = cut.lastIndexOf(" ");
  let out = (space > max * 0.5 ? cut.slice(0, space) : s.slice(0, max)).replace(/[\s,;:.\-–—]+$/, "");
  // A name that ends on "y con" / "and with" reads broken: drop trailing connector words (EN + ES).
  const words = out.split(" ");
  while (words.length > 1 && CONNECTORS.has(words[words.length - 1].toLowerCase())) words.pop();
  out = words.join(" ").replace(/[\s,;:.\-–—]+$/, "");
  return out;
}

const CONNECTORS = new Set(["y", "e", "o", "u", "con", "de", "del", "para", "por", "en", "el", "la", "los", "las", "un", "una", "sin", "a", "and", "or", "with", "of", "for", "the", "to", "in", "without"]);
