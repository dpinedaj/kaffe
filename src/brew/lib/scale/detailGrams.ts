import type { BrewStep } from "../brewCatalogue";

/** Grams or ml in step text: "120 g", "45g", "62,5 ml". */
const GRAMS = /(\d+(?:[.,]\d+)?)(\s?)(g|ml)\b/g;

const num = (s: string) => Number(s.replace(",", "."));

/**
 * The step text with its gram amounts rewritten to the live targets. After a dose rescale or a shift of the remaining
 * pours the heading and the voice read the new numbers; the written detail still carried the recipe's, so the two
 * disagreed. Amounts that match this step's own pour amount, start or target (then any other pour's target) in `base`
 * are swapped for what `live` now says; anything else is left as written.
 */
export function retargetDetail(detail: string, base: readonly BrewStep[], live: readonly BrewStep[], idx: number): string {
  if (base.length !== live.length || idx < 0 || idx >= live.length) return detail;
  const map = new Map<number, number>();
  const put = (from: number | undefined, to: number | undefined) => {
    if (from == null || to == null || from === to || map.has(from)) return;
    map.set(from, to);
  };
  const own = (i: number) => {
    const b = base[i];
    const l = live[i];
    if (b.toG == null || l.toG == null) return;
    put(b.toG, l.toG);
    put(b.toG - (b.fromG ?? 0), l.toG - (l.fromG ?? 0));
    if (b.fromG) put(b.fromG, l.fromG);
  };
  own(idx);
  for (let i = 0; i < live.length; i++) {
    if (i === idx) continue;
    const b = base[i];
    const l = live[i];
    if (b.toG != null && l.toG != null) put(b.toG, l.toG);
  }
  if (!map.size) return detail;
  return detail.replace(GRAMS, (m, n: string, sp: string, unit: string) => {
    const to = map.get(num(n));
    if (to == null) return m;
    const shown = Math.round(to * 10) / 10;
    return `${n.includes(",") ? String(shown).replace(".", ",") : shown}${sp}${unit}`;
  });
}
