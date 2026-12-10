import type { Locale } from "../../i18n/translate";

/**
 * Brewing words a beginner may not know. The first mention in a recipe becomes a tappable term that shows a one-line
 * explanation (`glossary.<id>` in en.ts / es.ts). Patterns are per language because Spanish copy says "cama", "costra" …
 */
const word = (src: string) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${src})(?![\\p{L}\\p{N}])`, "iu");

export const GLOSSARY = [
  { id: "bloom", en: word("bloom(?:ing)?"), es: word("bloom") },
  { id: "bed", en: word("bed"), es: word("cama") },
  { id: "tare", en: word("tare"), es: word("tara|tarar|tare") },
  { id: "drawdown", en: word("drawdown"), es: word("drenaje") },
  { id: "crust", en: word("crust"), es: word("costra") },
  { id: "bypass", en: word("bypass"), es: word("bypass|agua de dilución") },
  { id: "fines", en: word("fines"), es: word("finos") },
  { id: "puck", en: word("puck"), es: word("pastilla de café") },
  { id: "wdt", en: word("WDT"), es: word("WDT") },
  { id: "channeling", en: word("channel(?:l?ing|s)?"), es: word("canaliz\\p{L}*") },
  { id: "agitation", en: word("agitation"), es: word("agitaci[oó]n") },
  { id: "melodrip", en: word("Melodrip"), es: word("Melodrip") },
] as const;

export type GlossaryId = (typeof GLOSSARY)[number]["id"];
export type GlossPart = string | { id: GlossaryId; text: string };

/** For each text, the glossary ids whose first mention (reading the texts in order) is in that text. */
export function firstMentions(texts: string[], locale: Locale): Set<GlossaryId>[] {
  const seen = new Set<GlossaryId>();
  return texts.map((text) => {
    const here = new Set<GlossaryId>();
    for (const g of GLOSSARY) {
      if (seen.has(g.id)) continue;
      if (g[locale].test(text)) {
        seen.add(g.id);
        here.add(g.id);
      }
    }
    return here;
  });
}

/** Split a text into plain strings and the first match of each allowed term. */
export function splitGlossary(text: string, locale: Locale, allowed: ReadonlySet<GlossaryId>): GlossPart[] {
  const hits: { id: GlossaryId; start: number; end: number }[] = [];
  for (const g of GLOSSARY) {
    if (!allowed.has(g.id)) continue;
    const m = g[locale].exec(text);
    if (m) hits.push({ id: g.id, start: m.index, end: m.index + m[0].length });
  }
  hits.sort((a, b) => a.start - b.start);
  const parts: GlossPart[] = [];
  let at = 0;
  for (const h of hits) {
    if (h.start < at) continue; // overlapping match: leave the later one plain
    if (h.start > at) parts.push(text.slice(at, h.start));
    parts.push({ id: h.id, text: text.slice(h.start, h.end) });
    at = h.end;
  }
  if (at < text.length) parts.push(text.slice(at));
  return parts;
}
