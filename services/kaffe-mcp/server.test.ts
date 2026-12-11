import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { beforeAll, describe, expect, it } from "vitest";
import { generateProfile } from "../../src/roast/lib/generate";
import { defaultIntent } from "../../src/shared/lib/roastIntent";
import { MAX_FILE_BYTES, readInside, resolveInside, resolveRoot } from "./pathGuard";
import { createKaffeServer } from "./server";

let root: string;
let client: Client;

async function call(name: string, args: Record<string, unknown>) {
  const res = (await client.callTool({ name, arguments: args })) as { content: { text: string }[]; isError?: boolean };
  return { isError: !!res.isError, text: res.content[0].text };
}

beforeAll(async () => {
  root = mkdtempSync(join(tmpdir(), "kaffe-mcp-"));
  const a = generateProfile(defaultIntent());
  const b = generateProfile({ ...defaultIntent(), roastStyle: "medium" });
  writeFileSync(join(root, "a.kpro"), a.kproText);
  writeFileSync(join(root, "b.kpro"), b.kproText);
  writeFileSync(join(root, "notes.txt"), "hi");
  mkdirSync(join(root, "sub"));
  const outside = mkdtempSync(join(tmpdir(), "kaffe-mcp-out-"));
  writeFileSync(join(outside, "secret.kpro"), a.kproText);
  symlinkSync(join(outside, "secret.kpro"), join(root, "link.kpro"));
  const [ct, st] = InMemoryTransport.createLinkedPair();
  await createKaffeServer(root).connect(st);
  client = new Client({ name: "test", version: "0" });
  await client.connect(ct);
});

describe("kaffe-mcp", () => {
  it("lists the five read-only tools", async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      "compare_tracks",
      "generate_profile",
      "parse_klog",
      "parse_kpro",
      "recommend_brew",
    ]);
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
  });

  it("parses a .kpro under the root", async () => {
    const r = await call("parse_kpro", { path: "a.kpro" });
    expect(r.isError).toBe(false);
    expect(JSON.parse(r.text).anchors).toBeGreaterThan(2);
  });

  it("compares two profiles and reports differing fields", async () => {
    const r = await call("compare_tracks", { paths: ["a.kpro", "b.kpro"] });
    expect(r.isError).toBe(false);
    const out = JSON.parse(r.text);
    expect(out.tracks).toHaveLength(2);
    expect(Array.isArray(out.differences)).toBe(true);
  });

  it("generates a profile and a brew recipe", async () => {
    const g = JSON.parse((await call("generate_profile", { roastStyle: "light", includeKpro: true })).text);
    expect(g.kproText).toContain("profile_short_name");
    const b = await call("recommend_brew", { method: "v60", roastStyle: "light" });
    expect(b.isError).toBe(false);
    expect(JSON.parse(b.text).coffeeG).toBeGreaterThan(0);
  });

  it("rejects traversal, absolute paths elsewhere, symlink escapes and bad files", async () => {
    for (const path of ["../etc/passwd", "/etc/passwd", "link.kpro", "sub", "missing.kpro"]) {
      expect((await call("parse_kpro", { path })).isError, path).toBe(true);
    }
    expect((await call("parse_klog", { path: "notes.txt" })).isError).toBe(true);
    expect((await call("compare_tracks", { paths: ["a.kpro", "notes.txt"] })).isError).toBe(true);
  });
});

describe("path guard", () => {
  it("resolves inside the root only", () => {
    const r = resolveRoot(root);
    expect(resolveInside(r, "a.kpro")).toBe(join(r, "a.kpro"));
    expect(() => resolveInside(r, "sub/../../x")).toThrow(/outside/);
    expect(() => resolveInside(r, "")).toThrow();
  });
  it("allows names that merely start with two dots, still rejects ..", () => {
    const r = resolveRoot(root);
    writeFileSync(join(root, "..notes.txt"), "dots");
    expect(resolveInside(r, "..notes.txt")).toBe(join(r, "..notes.txt"));
    expect(() => resolveInside(r, "..")).toThrow(/outside/);
    expect(() => resolveInside(r, "../x")).toThrow(/outside/);
  });
  it("reads through an open handle and enforces the size cap", () => {
    const r = resolveRoot(root);
    expect(readInside(r, "notes.txt").text).toBe("hi");
    writeFileSync(join(root, "big.klog"), Buffer.alloc(MAX_FILE_BYTES + 1));
    expect(() => readInside(r, "big.klog")).toThrow(/too large/);
  });
});
