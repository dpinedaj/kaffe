// How a correction saved by 1.9.0 reads now, printed from both versions' own code, for every mill and offset -3..+3.
// Pass the path of a 1.9.0 checkout:
//   npx vite-node scripts/qa/grinder-carryover.ts -- <1.9.0 folder>
import * as now from "../../src/brew/lib/grinders";

const dir = process.argv.filter((a) => a !== "--").at(-1)!;
const old = await import(`${dir}/src/brew/lib/grinders.ts`);
const brews = [["v60", "medium"], ["v60", "medium-coarse"], ["chemex", "medium-coarse"], ["aeropress", "medium"], ["frenchpress", "coarse"], ["espresso", "fine"]] as const;
const UNIT_FIXED = ["1zpresso-zp6", "1zpresso-zp6-special"];

console.log("brew\tcases\tsame number\t1 notch apart\t2 or more notches apart\tlargest (notches)");
for (const [method, grind] of brews) {
  let cases = 0, same = 0, one = 0, more = 0, worst = 0;
  let where = "";
  for (const g of now.GRINDERS) {
    if (UNIT_FIXED.includes(g.id)) continue; // their old number was in the wrong unit
    for (const n of [-3, -2, -1, 1, 2, 3]) {
      const a = old.resolveGrindSetting(g.id, method, grind, { offsetSteps: n });
      const b = now.resolveGrindSetting(g.id, method, grind, { correction: now.correctionFromOffset(g.id, n) });
      if (!a || !b) continue;
      cases++;
      const notch = now.notchFor(g.kind);
      const d = Math.abs(now.snapSetting(a.at, g.kind) - now.snapSetting(b.at, g.kind)) / notch;
      if (d < 0.5) same++;
      else if (d < 1.5) one++;
      else more++;
      if (d > worst) { worst = d; where = `${g.id} ${n > 0 ? "+" : ""}${n}: ${old.formatSetting(a.at, g.kind, g)} -> ${now.formatSetting(b.at, g.kind, g)}`; }
    }
  }
  console.log(`${method} ${grind}\t${cases}\t${same}\t${one}\t${more}\t${Math.round(worst)}${where ? ` (${where})` : ""}`);
}

console.log("\nthe fixtures' mills\tbrew\t1.9.0\tnow");
for (const [id, n] of [["comandante-c40", 3], ["timemore-c2", 1], ["baratza-encore-esp", -2]] as const) {
  for (const [method, grind] of brews.slice(0, 3)) {
    const a = old.resolveGrindSetting(id, method, grind, { offsetSteps: n });
    const b = now.resolveGrindSetting(id, method, grind, { correction: now.correctionFromOffset(id, n) });
    const f = (s: typeof b) => (s ? now.formatSetting(s.at, s.grinder.kind, s.grinder) : "-");
    console.log(`${id} ${n > 0 ? "+" : ""}${n}\t${method} ${grind}\t${f(a)}\t${f(b)}`);
  }
}
