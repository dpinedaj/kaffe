import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { dirname, join, normalize, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

/**
 * Import boundary: brew code never imports roast code, and shared code imports neither.
 * Keeps a later split into two builds a mechanical move. The App shell (src/App.tsx),
 * src/i18n and src/science sit above all three and may import anything.
 */
const SRC = dirname(fileURLToPath(import.meta.url));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : /\.(ts|tsx)$/.test(name) ? [p] : [];
  });
}

/** Module specifiers from `from "x"`, `import "x"` and `import("x")`. */
function specifiers(source: string): string[] {
  const out: string[] = [];
  for (const m of source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["']([^"']+)["']/g)) out.push(m[1]);
  return out;
}

function areaOf(abs: string): string | null {
  const first = relative(SRC, abs).split(sep)[0];
  return first === "brew" || first === "roast" || first === "shared" ? first : null;
}

function resolveSpec(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = join(SRC, spec.slice(2));
  else if (spec.startsWith(".")) base = resolve(dirname(from), spec);
  else return null;
  for (const c of [base, `${base}.ts`, `${base}.tsx`, join(base, "index.ts"), join(base, "index.tsx")]) {
    if (existsSync(c) && statSync(c).isFile()) return normalize(c);
  }
  return normalize(base);
}

const FORBIDDEN: Record<string, string[]> = {
  brew: ["roast"],
  shared: ["brew", "roast"],
};

describe("src import boundary", () => {
  for (const [area, banned] of Object.entries(FORBIDDEN)) {
    it(`${area} does not import ${banned.join(" or ")}`, () => {
      const files = walk(join(SRC, area));
      expect(files.length).toBeGreaterThan(0);
      const violations: string[] = [];
      for (const file of files) {
        for (const spec of specifiers(readFileSync(file, "utf8"))) {
          const target = resolveSpec(file, spec);
          const targetArea = target ? areaOf(target) : null;
          if (targetArea && banned.includes(targetArea)) {
            violations.push(`${relative(SRC, file)} -> ${spec}`);
          }
        }
      }
      expect(violations).toEqual([]);
    });
  }
});
