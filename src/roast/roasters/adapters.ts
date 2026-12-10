import { kaffelogicNano7 } from "./kaffelogic";
import type { RoasterAdapter } from "./types";

const ADAPTERS: Record<string, RoasterAdapter> = {
  [kaffelogicNano7.info.id]: kaffelogicNano7,
};

export function adapterFor(id: string | undefined): RoasterAdapter {
  return (id && ADAPTERS[id]) || kaffelogicNano7;
}
