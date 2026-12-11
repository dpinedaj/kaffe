// Bundles the MCP server and the Kaffe functions it calls into one file for the npm package.
// Run from the repo root: `npm run build:mcp`. The SDK and zod stay external (they are the package's dependencies).
import { build } from "esbuild";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "../..");

/**
 * Vite's `import.meta.glob` (eager, default import) has no esbuild equivalent: inline it as an object of the matching
 * files' parsed JSON, read at build time. Only the simple "/dir/*.json" form the app uses is supported.
 */
const viteGlob = {
  name: "vite-import-meta-glob",
  setup(b) {
    b.onLoad({ filter: /\.tsx?$/ }, (args) => {
      const src = readFileSync(args.path, "utf8");
      if (!src.includes("import.meta.glob")) return undefined;
      const contents = src.replace(/import\.meta\.glob(?:<[^>]*>)?\(\s*"\/([^"*]+)\/\*\.json"[^)]*\)/g, (_, dir) => {
        let files = [];
        try {
          files = readdirSync(join(repo, dir)).filter((f) => f.endsWith(".json"));
        } catch {
          /* no such folder: an empty glob, as in Vite */
        }
        const entries = files.map((f) => `${JSON.stringify(`/${dir}/${f}`)}: ${readFileSync(join(repo, dir, f), "utf8")}`);
        return `({${entries.join(",")}})`;
      });
      if (contents.includes("import.meta.glob")) throw new Error(`Unsupported import.meta.glob in ${args.path}`);
      return { contents, loader: args.path.endsWith(".tsx") ? "tsx" : "ts" };
    });
  },
};
const { version } = JSON.parse(readFileSync(join(here, "package.json"), "utf8"));

await build({
  entryPoints: [join(here, "index.ts")],
  outfile: join(here, "dist/index.js"),
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  external: ["@modelcontextprotocol/sdk", "@modelcontextprotocol/sdk/*", "zod"],
  banner: { js: "#!/usr/bin/env node" },
  define: { __KAFFE_MCP_VERSION__: JSON.stringify(version) },
  plugins: [viteGlob],
  legalComments: "none",
  logLevel: "info",
});
