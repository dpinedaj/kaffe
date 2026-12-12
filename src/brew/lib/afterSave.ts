import { lotOf } from "./coffees";

/**
 * Saving a cup must never hide it. A bag in use that is not yet a saved coffee has only a loose `bag:` lot, which no
 * journal lists, so the after-brew sheet offers to save the coffee with the cup. A bag always carries defaults
 * (roast, process), so a name alone is enough to make a coffee. The Profile tab (library / kpro / generate lots) keeps its lot.
 */
export function offerSaveCoffee(o: { usingBag: boolean; hasActiveCoffee: boolean }): boolean {
  return o.usingBag && !o.hasActiveCoffee;
}

/** The lot a cup is saved under: the coffee just saved from the sheet, else the lot of the page. */
export function cupLot(o: { savedCoffeeId?: string; lotKey: string }): string {
  return o.savedCoffeeId ? lotOf(o.savedCoffeeId) : o.lotKey;
}
