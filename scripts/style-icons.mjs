// Renders the installed icons of the two other colour styles into public/icons/ from design/icons/*.svg.
// Honey latte's files are the approved originals and are not rewritten. Run: node scripts/style-icons.mjs
import { Resvg } from "@resvg/resvg-js";
import { copyFileSync, readFileSync, writeFileSync } from "node:fs";

for (const style of ["cherry", "green"]) {
  for (const [source, name, width] of [
    ["icon", `icon-${style}-192`, 192],
    ["icon", `icon-${style}-512`, 512],
    ["maskable", `maskable-${style}-512`, 512],
    ["maskable", `apple-touch-icon-${style}`, 180],
  ]) {
    const svg = readFileSync(`design/icons/${source}-${style}.svg`, "utf8");
    writeFileSync(`public/icons/${name}.png`, new Resvg(svg, { fitTo: { mode: "width", value: width } }).render().asPng());
  }
  copyFileSync(`design/icons/icon-${style}.svg`, `public/icons/icon-${style}.svg`);
}
