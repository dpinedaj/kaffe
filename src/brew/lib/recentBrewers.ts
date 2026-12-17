import { BREW_METHODS, type BrewMethod } from "./brewCatalogue";

/** The brewers a person picked from the full list, newest first, kept on this device (a comma-separated list of ids). */
export const RECENT_KEY = "kaffe.brew.recentBrewers";
/** How many chips the wide-screen brewer strip shows. */
export const STRIP_SIZE = 8;
const DEFAULTS: BrewMethod[] = ["v60", "kalita", "chemex", "aeropress", "frenchpress", "switch", "clever", "moka"];

const known = (id: string): id is BrewMethod => BREW_METHODS.some((m) => m.id === id);

export function loadRecentBrewers(): BrewMethod[] {
  try {
    const raw = typeof localStorage === "undefined" ? null : localStorage.getItem(RECENT_KEY);
    return raw ? raw.split(",").filter(known).slice(0, STRIP_SIZE) : [];
  } catch {
    return [];
  }
}

export function saveRecentBrewers(list: BrewMethod[]): void {
  try {
    localStorage.setItem(RECENT_KEY, list.slice(0, STRIP_SIZE).join(","));
  } catch {
    /* quota / private mode */
  }
}

/** The chips to show: recent brewers first, then the everyday ones; the selected brewer is always there. */
export function stripBrewers(recent: BrewMethod[], selected: BrewMethod): BrewMethod[] {
  const out: BrewMethod[] = [];
  for (const id of [...recent, ...DEFAULTS]) if (!out.includes(id)) out.push(id);
  const strip = out.slice(0, STRIP_SIZE);
  return strip.includes(selected) ? strip : [selected, ...strip.slice(0, STRIP_SIZE - 1)];
}

/** A brewer picked from the full list moves into the strip's front; one already in the strip keeps its place. */
export function withRecentBrewer(recent: BrewMethod[], id: BrewMethod, selected: BrewMethod): BrewMethod[] {
  if (stripBrewers(recent, selected).includes(id)) return recent;
  return [id, ...recent.filter((x) => x !== id)].slice(0, STRIP_SIZE);
}
