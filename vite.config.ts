import { defineConfig } from "vitest/config";
import { loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { fileURLToPath, URL } from "node:url";
import { overlayCoachPlugin } from "./vite/overlay-coach";
import { pwaPlugin } from "./vite/pwa";
import { recipePagesPlugin } from "./vite/recipe-pages";
import { roasterSyncPlugin } from "./vite/roaster-sync";
import { readFileSync } from "node:fs";

const pkg = JSON.parse(readFileSync(new URL("./package.json", import.meta.url), "utf8")) as { version: string };

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  return {
    base: "./",
    plugins: [react(), tailwindcss(), overlayCoachPlugin(env), roasterSyncPlugin(), pwaPlugin(), recipePagesPlugin()],
    define: {
      __APP_VERSION__: JSON.stringify(pkg.version),
    },
    resolve: {
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },
    server: {
      host: '127.0.0.1',
      // Tunnels to the dev server: Cloudflare quick tunnels and Tailscale (`tailscale serve`, MagicDNS *.ts.net).
      // `host: '127.0.0.1'` means the dev server listens on loopback only;
      // Cloudflare/Tailscale tunnels terminate at localhost so they still work.
      allowedHosts: [".trycloudflare.com", ".ts.net", "localhost"],
    },
    test: {
      environment: "node",
      include: ["src/**/*.test.ts", "services/**/*.test.ts"],
      // Variety/flavor sweeps take ~5 s locally; CI runners are slower.
      testTimeout: 60_000,
    },
  };
});
