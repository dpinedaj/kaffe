import { defineConfig, devices } from "@playwright/test";

const CI = !!process.env.CI;

export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.spec.ts",
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  reporter: CI ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: "http://localhost:4173",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm run build && npx vite preview --port 4173 --strictPort",
    url: "http://localhost:4173",
    reuseExistingServer: !CI,
    timeout: 180_000,
  },
  // The UX crawl is most of the run time, so it is its own project: deploys skip it, pull requests
  // and the nightly run split it (.github/workflows/checks.yml). `npm run e2e` still runs both.
  projects: [
    { name: "chromium", testIgnore: "**/ux-crawl.spec.ts", use: { ...devices["Desktop Chrome"] } },
    { name: "crawl", testMatch: "**/ux-crawl.spec.ts", use: { ...devices["Desktop Chrome"] } },
  ],
});
