import type { CoachSource } from "./types";

export const MAX_SOURCES = 6;

/** Only http(s) links with a parseable URL survive; titles are trimmed and capped. */
export function sanitizeSources(raw: unknown): CoachSource[] {
  if (!Array.isArray(raw)) return [];
  const out: CoachSource[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { title, url } = item as { title?: unknown; url?: unknown };
    if (typeof url !== "string") continue;
    let parsed: URL;
    try {
      parsed = new URL(url.trim());
    } catch {
      continue;
    }
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") continue;
    if (out.some((s) => s.url === parsed.href)) continue;
    const name = typeof title === "string" && title.trim() ? title.trim().slice(0, 120) : parsed.hostname;
    out.push({ title: name, url: parsed.href });
    if (out.length >= MAX_SOURCES) break;
  }
  return out;
}
