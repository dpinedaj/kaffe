// Kaffe's starting number per mill, printed by the app's own code. Run from the tree you want to measure:
//   npx vite-node scripts/qa/grinder-gap.ts
import * as G from "../../src/brew/lib/grinders";

const ids = [
  "comandante-c40", "timemore-c3s-pro", "timemore-c2", "1zpresso-j", "1zpresso-zp6", "1zpresso-zp6-special",
  "kingrinder-k6", "baratza-encore-esp", "niche-zero", "fellow-ode-brew-grinder-gen-2", "flair-royal",
  "wacaco-exagrind", "cera-cge01",
];
const brews = [["v60", "medium"], ["v60", "medium-coarse"], ["chemex", "medium-coarse"], ["espresso", "medium"]] as const;

console.log(["mill", "V60 medium", "V60 medium-coarse", "Chemex", "Espresso", "burr-safe"].join("\t"));
for (const id of ids) {
  const g = G.grinderById(id);
  const row = brews.map(([method, grind]) => {
    const s = G.resolveGrindSetting(id, method, grind);
    return s ? G.formatSetting(s.at, s.grinder.kind, s.grinder) : "-";
  });
  const safe = g?.minSafe != null ? G.formatSetting(g.minSafe, g.kind, g) : "-";
  console.log([id, ...(g ? row : ["not in catalogue"]), safe].join("\t"));
}
