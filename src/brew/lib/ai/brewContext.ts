import type { BrewRecipe } from "../brewCatalogue";
import type { Coffee } from "../coffees";
import type { JournalEntry } from "../journal";

/** What the Brew screen is showing right now. */
export interface BrewScreenSnapshot {
  recipe: BrewRecipe;
  coffee?: Coffee;
  journal: JournalEntry[];
}

let reader: (() => BrewScreenSnapshot) | null = null;

/** The Brew page publishes a reader on every render and clears it on unmount; the coach button reads it when opened. */
export function publishBrewScreen(next: (() => BrewScreenSnapshot) | null): void {
  reader = next;
}

export const readBrewScreen = (): BrewScreenSnapshot | null => reader?.() ?? null;
