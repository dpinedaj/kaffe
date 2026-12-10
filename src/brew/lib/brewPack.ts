import { loadCoffees, mergeCoffees, saveCoffees } from "./coffees";
import { loadJournal, mergeJournal, saveJournal } from "./journal";
import { USER_RECIPE_PACK } from "./brewRecipes";

/** My coffees and the brew journal, for the JSON export (they ride in the recipe pack file). */
export function packExtras(): { coffees: unknown[]; journal: unknown[] } {
  return { coffees: loadCoffees(), journal: loadJournal() };
}

/** Merge coffees and journal entries found in an imported pack. Not a pack, or no extras: nothing happens. */
export function importPackExtras(text: string): { coffees: number; journal: number } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { coffees: 0, journal: 0 };
  }
  const obj = raw as Record<string, unknown> | null;
  if (!obj || typeof obj !== "object" || obj.kind !== USER_RECIPE_PACK) return { coffees: 0, journal: 0 };
  const c = mergeCoffees(loadCoffees(), obj.coffees);
  if (c.added) saveCoffees(c.items);
  const j = mergeJournal(loadJournal(), obj.journal);
  if (j.added) saveJournal(j.items);
  return { coffees: c.added, journal: j.added };
}
