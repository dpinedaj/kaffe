#!/usr/bin/env node
// Records which files Kaffelogic Studio creates or grows during a roast, to find out
// whether a live log is written to disk while the roast runs. Read-only: never writes there.
// Usage: make roast-watch   (Ctrl+C to stop). Output: .tools/studio-watch.log
import { watch, statSync, readFileSync, appendFileSync, mkdirSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

const dirs = [
  resolve("local/roast-profiles"),
  join(homedir(), "Library/Application Support/com.kaffelogic"),
  ...process.argv.slice(2).map((d) => resolve(d)),
].filter((d) => existsSync(d));

mkdirSync(".tools", { recursive: true });
const out = ".tools/studio-watch.log";
const log = (line) => {
  const msg = `[${new Date().toISOString()}] ${line}`;
  console.log(msg);
  appendFileSync(out, msg + "\n");
};

const sizes = new Map();
log(`watching: ${dirs.join(" | ")}`);
for (const dir of dirs) {
  watch(dir, { recursive: true }, (event, file) => {
    if (!file) return;
    const full = join(dir, file);
    let size = -1;
    try { size = statSync(full).size; } catch { /* removed */ }
    const prev = sizes.get(full);
    sizes.set(full, size);
    let tail = "";
    if (size > 0 && /\.(klog|log|csv|txt)$/i.test(file) && !/studio_debug/.test(file)) {
      const text = readFileSync(full, "utf8");
      tail = " | last line: " + text.trimEnd().split("\n").pop().slice(0, 120);
    }
    log(`${event} ${full} size=${size}${prev !== undefined ? ` (Δ${size - prev})` : ""}${tail}`);
  });
}
process.on("SIGINT", () => { log("stopped"); process.exit(0); });
