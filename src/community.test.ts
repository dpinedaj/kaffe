import { describe, expect, it } from "vitest";
import { parseKlog } from "./roast/lib/klog";
import { parseKpro } from "./shared/lib/kpro";
import { ROASTERS } from "./shared/lib/roasters";
import { BREW_METHODS, techniquesFor } from "./brew/lib/brewCatalogue";
import {
  GRINDER_FILES,
  RECIPE_FILES,
  validateCommunityGrinder,
  validateCommunityRecipe,
  type CommunityGrinder,
  type CommunityRecipe,
} from "./brew/lib/communityPacks";
import { GRINDERS } from "./brew/lib/grinders";
import { GRINDER_CATALOG } from "./brew/lib/grinders.catalog";

/**
 * Every file shared under community/ (see community/README.md) must sit in a known roaster's
 * folder, follow the naming rule, and parse.
 */
const files = import.meta.glob<string>("/community/**/*", { query: "?raw", import: "default", eager: true });
const NAME = /^[a-z0-9-]+(_[a-z0-9-]+)+\.(kpro|klog|md)$/;
const MAX_BYTES = 2_000_000;

/** recipes/ and grinders/ hold JSON data packs (checked below); every other folder is a roaster. */
const PACK_DIRS = ["recipes", "grinders"];
const entries = Object.entries(files)
  .map(([path, text]) => ({ path, text, parts: path.replace(/^\/community\//, "").split("/") }))
  .filter((e) => e.parts.length > 1 && !PACK_DIRS.includes(e.parts[0]));

describe("community/ shared profiles and logs", () => {
  it("only holds roaster folders and the README", () => {
    const top = Object.keys(files).map((p) => p.replace(/^\/community\//, "").split("/"));
    for (const parts of top) {
      if (parts.length === 1) expect(parts[0]).toBe("README.md");
      else if (PACK_DIRS.includes(parts[0])) expect(parts[1] === "README.md" || parts[1].endsWith(".json")).toBe(true);
      else expect(ROASTERS.map((r) => r.id)).toContain(parts[0]);
    }
  });

  if (entries.length) it.each(entries.map((e) => [e.path, e] as const))("%s is valid", (_, { text, parts }) => {
    const [roaster, kind, name, ...rest] = parts;
    expect(rest, "files sit directly in profiles/ or logs/").toEqual([]);
    expect(ROASTERS.map((r) => r.id), "roaster folder").toContain(roaster);
    expect(["profiles", "logs"], "sub-folder").toContain(kind);
    expect(name, "name: lowercase, digits, hyphens, parts joined by _").toMatch(NAME);
    expect(text.length, "file size").toBeLessThan(MAX_BYTES);

    if (name.endsWith(".kpro")) {
      expect(kind).toBe("profiles");
      const p = parseKpro(text, name);
      expect(p.roast.anchors.length, "roast curve points").toBeGreaterThan(1);
    } else if (name.endsWith(".klog")) {
      expect(kind).toBe("logs");
      const log = parseKlog(text, name);
      expect(log.rows.length, "log samples").toBeGreaterThan(1);
      expect(log.roastEnd, "roast_end").toBeGreaterThan(0);
    }
  });
});

const FILE = /^[a-z0-9-]+\.json$/;
const base = (path: string) => path.split("/").pop()!;

describe("community/recipes data pack", () => {
  const recipes = RECIPE_FILES.map(([path, raw]) => ({ path, raw: raw as CommunityRecipe }));
  if (recipes.length) it.each(recipes.map((r) => [r.path, r] as const))("%s is valid", (_, { path, raw }) => {
    expect(validateCommunityRecipe(raw)).toEqual([]);
    expect(base(path), "file name").toMatch(FILE);
    expect(base(path), "file is named after its id").toBe(`${raw.id}.json`);
  });

  it("has unique ids that do not clash with built-in recipes", () => {
    const seen = new Set<string>();
    for (const { raw } of recipes) {
      const key = `${raw.method}/${raw.id}`;
      expect(seen.has(key), `duplicate ${key}`).toBe(false);
      seen.add(key);
    }
    // techniquesFor merges the packs into the built-ins, so a repeated id per method means a clash.
    for (const m of BREW_METHODS) {
      const ids = techniquesFor(m.id).map((t) => t.id);
      expect(new Set(ids).size, `${m.id} recipe ids`).toBe(ids.length);
    }
  });
});

describe("community/grinders data pack", () => {
  const grinders = GRINDER_FILES.map(([path, raw]) => ({ path, raw: raw as CommunityGrinder }));
  if (grinders.length) it.each(grinders.map((g) => [g.path, g] as const))("%s is valid", (_, { path, raw }) => {
    expect(validateCommunityGrinder(raw)).toEqual([]);
    expect(base(path), "file name").toMatch(FILE);
    expect(base(path), "file is named after its id").toBe(`${raw.id}.json`);
  });

  it("has unique ids that do not clash with built-in grinders", () => {
    const builtIn = new Set(GRINDER_CATALOG.map((g) => g.id));
    for (const { raw } of grinders) expect(builtIn.has(raw.id), `${raw.id} is already built in`).toBe(false);
    const ids = GRINDERS.map((g) => g.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
