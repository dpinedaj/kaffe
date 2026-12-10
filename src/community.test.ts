import { describe, expect, it } from "vitest";
import { parseKlog } from "./roast/lib/klog";
import { parseKpro } from "./shared/lib/kpro";
import { ROASTERS } from "./shared/lib/roasters";

/**
 * Every file shared under community/ (see community/README.md) must sit in a known roaster's
 * folder, follow the naming rule, and parse.
 */
const files = import.meta.glob<string>("/community/**/*", { query: "?raw", import: "default", eager: true });
const NAME = /^[a-z0-9-]+(_[a-z0-9-]+)+\.(kpro|klog|md)$/;
const MAX_BYTES = 2_000_000;

const entries = Object.entries(files)
  .map(([path, text]) => ({ path, text, parts: path.replace(/^\/community\//, "").split("/") }))
  .filter((e) => e.parts.length > 1);

describe("community/ shared profiles and logs", () => {
  it("only holds roaster folders and the README", () => {
    const top = Object.keys(files).map((p) => p.replace(/^\/community\//, "").split("/"));
    for (const parts of top) {
      if (parts.length === 1) expect(parts[0]).toBe("README.md");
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
