import type { ProcessId, RoastStyleId } from "./knowledge";

/**
 * A finished roast handed to Brew as a bag for "My coffees". Imports nothing from brew or roast, so both can use it.
 * Each field maps 1:1 onto Brew's `Coffee` / `BrewBag`:
 *   roastId    -> Coffee.fromRoast (idempotency key)
 *   name       -> Coffee.name
 *   roastedAt  -> BrewBag.roastedOn (local calendar day, YYYY-MM-DD, so the rest-day counter works)
 *   originId   -> BrewBag.originId        (an id from ORIGINS)
 *   varietyId  -> BrewBag.varietyId       (an id from VARIETIES)
 *   process    -> BrewBag.process
 *   altitudeM  -> BrewBag.farmAltitudeM
 *   roastStyle -> BrewBag.roastStyle
 */
export interface RoastToBag {
  roastId: string;
  name: string;
  /** ISO timestamp of the roast. */
  roastedAt: string;
  originId?: string;
  varietyId?: string;
  process?: ProcessId;
  altitudeM?: number;
  roastStyle?: RoastStyleId;
}
