import { BLOCK_TAGS, type BlockTag } from "./types";

export const MAX_BLOCKS = 3;

const fence = (tag: string) => new RegExp("```" + tag + "[^\\S\\n]*\\n?([\\s\\S]*?)```", "g");

/**
 * Parsed JSON objects of every fenced `tag` block. A block is dropped when it is not valid JSON,
 * not a plain object, or its `v` is not exactly 1 (a missing version counts as wrong).
 */
export function extractBlocks(text: string, tag: BlockTag, max = MAX_BLOCKS): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const m of text.matchAll(fence(tag))) {
    if (out.length >= max) break;
    try {
      const raw = JSON.parse(m[1].trim()) as unknown;
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) continue;
      if ((raw as { v?: unknown }).v !== 1) continue;
      out.push(raw as Record<string, unknown>);
    } catch {
      /* not JSON: ignore the block */
    }
  }
  return out;
}

/** The reply without any of its Kaffe blocks (they are shown as cards). */
export function stripBlocks(text: string, tags: readonly BlockTag[] = BLOCK_TAGS): string {
  let out = text;
  for (const tag of tags) out = out.replace(fence(tag), "");
  return out.replace(/\n{3,}/g, "\n\n").trim();
}

export function hasBlockFence(text: string, tag: BlockTag): boolean {
  return fence(tag).test(text);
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
