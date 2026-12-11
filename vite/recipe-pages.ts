import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { createServer, type Plugin } from "vite";

/** The slice of src/brew/lib/recipePages.ts used here (not imported as a type: that would pull src/ into the node project). */
interface RecipePages {
  DEFAULT_SITE_URL: string;
  renderSite(siteUrl: string): {
    files: { path: string; content: string }[];
    svgs: { path: string; content: string }[];
    pages: number;
  };
}

/**
 * Pre-renders a static page and a share image for every recipe (src/brew/lib/recipePages.ts has the
 * pure render functions), plus the /recipes/ index, sitemap.xml and robots.txt, into dist/ after the
 * bundle is written. The pages are not in the service worker's precache (they are written after it).
 *
 * The site URL for canonical links and og:image defaults to the GitHub Pages address; set
 * KAFFE_SITE_URL to build for another host. Set KAFFE_SKIP_RECIPE_PAGES=1 to skip (fast local builds).
 */
export function recipePagesPlugin(): Plugin {
  let outDir = "";
  return {
    name: "kaffe-recipe-pages",
    apply: "build",
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    async closeBundle() {
      if (process.env.KAFFE_SKIP_RECIPE_PAGES) return;
      const started = Date.now();
      // A throwaway dev server so the TypeScript sources (and import.meta.glob of community/) load as in the app.
      const server = await createServer({
        configFile: false,
        logLevel: "silent",
        appType: "custom",
        server: { middlewareMode: true, hmr: false, watch: null },
        optimizeDeps: { noDiscovery: true },
      });
      try {
        const mod = (await server.ssrLoadModule("/src/brew/lib/recipePages.ts")) as RecipePages;
        const siteUrl = process.env.KAFFE_SITE_URL || mod.DEFAULT_SITE_URL;
        const { files, svgs, pages } = mod.renderSite(siteUrl);
        const write = (path: string, data: string | Uint8Array) => {
          const full = join(outDir, path);
          mkdirSync(dirname(full), { recursive: true });
          writeFileSync(full, data);
        };
        for (const f of files) write(f.path, f.content);
        // Open Graph needs a raster image: most platforms ignore SVG. resvg-js is a dev-only dependency.
        const { Resvg } = await import("@resvg/resvg-js");
        for (const s of svgs) {
          const png = new Resvg(s.content, {
            fitTo: { mode: "width", value: 1200 },
            font: { loadSystemFonts: true, defaultFontFamily: "Helvetica" },
          })
            .render()
            .asPng();
          write(s.path.replace(/\.svg$/, ".png"), png);
        }
        console.log(`recipe pages: ${pages} pages, ${svgs.length} share images in ${((Date.now() - started) / 1000).toFixed(1)}s`);
      } finally {
        await server.close();
      }
    },
  };
}
