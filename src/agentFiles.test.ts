import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const agents = read("AGENTS.md");
const mirrors = [".cursor/rules/kaffe.mdc", ".claude/skills/kaffe/SKILL.md"];

/** Body after the optional `---` front matter. */
function body(text: string): string {
  const m = /^---\n[\s\S]*?\n---\n/.exec(text);
  return m ? text.slice(m[0].length) : text;
}

describe("agent instruction files", () => {
  it("keep the same body as AGENTS.md", () => {
    for (const p of mirrors) expect(body(read(p)), p).toBe(agents);
  });

  it("list only commands that exist in package.json or the Makefile", () => {
    const scripts = Object.keys((JSON.parse(read("package.json")) as { scripts: Record<string, string> }).scripts);
    const makefile = read("Makefile");
    const targets = new Set([...makefile.matchAll(/^([a-zA-Z_-]+):/gm)].map((m) => m[1]));
    const commands = [...agents.matchAll(/`((?:npm|npx|make)[^`]*)`/g)].map((m) => m[1]);
    expect(commands.length).toBeGreaterThan(3);
    for (const c of commands) {
      const parts = c.split(" ");
      if (parts[0] === "make") expect(targets.has(parts[1]), c).toBe(true);
      else if (parts[0] === "npm") {
        const name = parts[1] === "run" ? parts[2] : parts[1];
        // `npm test` / `npm ci` are built-ins or scripts; accept scripts or npm built-ins.
        expect(scripts.includes(name) || ["ci", "install"].includes(name), c).toBe(true);
      }
    }
  });

  it("contains no private identifiers", () => {
    for (const text of [agents, ...mirrors.map(read)]) {
      expect(text).not.toMatch(/atlassian|cloudId|\bKAF-\d+/i);
    }
  });
});
