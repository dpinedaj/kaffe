import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { KOFI_URL } from "../src/shared/lib/sponsor";
import { pickBrewer } from "./brewNav";

/** localStorage keys read by src/shared/lib/appMode.ts and src/i18n/LocaleContext.tsx. */
async function seedMode(page: Page, mode: "brew" | "roast") {
  await page.addInitScript((m) => localStorage.setItem("kaffe.mode", m), mode);
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

test("loads, shows the Brew | Roast switch and dismisses the welcome screen", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/Kaffe/);
  await expect(page.getByRole("heading", { name: en["welcome.title"] })).toBeVisible();
  await expect(page.getByRole("link", { name: new RegExp(en["sponsor.cta"]) })).toHaveAttribute("href", KOFI_URL);
  await page.getByRole("button", { name: new RegExp(en["welcome.brew.title"]) }).click();
  // New brewers then pick a recipe style; the sponsor link moves to the top bar once the welcome is done.
  await expect(page.getByRole("heading", { name: en["welcome.style.title"] })).toBeVisible();
  await page.getByRole("button", { name: new RegExp(en["welcome.style.tuned.title"]) }).click();
  await expect(page.getByRole("link", { name: en["sponsor.aria"] }).first()).toHaveAttribute("href", KOFI_URL);
  await expect(page.getByRole("heading", { name: en["welcome.title"] })).toHaveCount(0);
  const switcher = page.getByRole("tablist", { name: en["mode.label"] }).filter({ visible: true });
  await expect(switcher.getByRole("tab", { name: en["mode.brew"] })).toHaveAttribute("aria-selected", "true");
  await expect(switcher.getByRole("tab", { name: en["mode.roast"] })).toBeVisible();
});

test("Brew: V60 recipe timer shows a pour phase, then the wait phase", async ({ page }) => {
  await seedMode(page, "brew");
  await page.clock.install();
  await page.goto("/");
  await pickBrewer(page, "V60");
  // Open the timer for the suggested V60 recipe.
  await page.getByRole("button", { name: /Start/ }).first().click();
  await page.getByRole("button", { name: en["timer.start"], exact: true }).click();
  // The live region speaks "Pour to 45 grams"; the step card shows the pour window.
  const pour = page.getByText(/Pour to \d+ g — finish by/).first();
  await expect(pour).toBeVisible();
  // Past the first pour window but before the next step: the wait phase.
  await page.clock.fastForward(25_000);
  await expect(page.getByText(en["timer.wait"])).toBeVisible();
});

test("Roast: change style and download a .kpro profile", async ({ page }) => {
  await seedMode(page, "roast");
  await page.goto("/");
  // Wide screens: the Roast target card's style switch; phones: the select in the target sheet.
  if ((page.viewportSize()?.width ?? 0) >= 1024) await page.getByRole("button", { name: "Dark", exact: true }).click();
  else {
    await page.getByTestId("roast-tile-target").click();
    await page.getByRole("dialog").locator('select:has(option[value="dark"])').first().selectOption("dark");
    await page.keyboard.press("Escape");
  }
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download .kpro" }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.kpro$/);
  const path = await download.path();
  const text = await readFile(path, "utf8");
  expect(text).toContain("roast_profile:");
  expect(text).toContain("recommended_level:");
});

test("Language switch to Español changes visible copy", async ({ page }) => {
  await seedMode(page, "brew");
  await page.goto("/");
  await page.getByRole("button", { name: en["menu.label"] }).click();
  await page.getByRole("menu").getByRole("button", { name: "ES", exact: true }).click();
  await expect(page.getByRole("button", { name: es["menu.label"] })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: es["menu.welcome"] })).toBeVisible();
});

test("Review: load an example profile and roast log", async ({ page }) => {
  await seedMode(page, "roast");
  await page.goto("/");
  await page.getByRole("tab", { name: en["nav.review"], exact: true }).filter({ visible: true }).click();
  const input = page.locator('input[type="file"][accept=".kpro,.klog,.alog"]');
  await input.setInputFiles(["public/examples/example-profile-a.kpro", "public/examples/example-align-a.klog"]);
  await expect(page.getByRole("button", { name: en["common.clear"] })).toBeVisible();
  await expect(page.locator("svg").filter({ has: page.locator("path") }).first()).toBeVisible();
});

test("No console errors while navigating Brew, Roast and Review", async ({ page }) => {
  const errors = collectErrors(page);
  await seedMode(page, "brew");
  await page.goto("/");
  await pickBrewer(page, "V60");
  await page.getByRole("tab", { name: en["mode.roast"] }).filter({ visible: true }).click();
  await page.getByRole("tab", { name: en["nav.review"], exact: true }).filter({ visible: true }).click();
  await page.getByRole("button", { name: en["nav.library"], exact: true }).first().click();
  await page.getByRole("tab", { name: en["mode.brew"] }).filter({ visible: true }).click();
  await page.waitForLoadState("networkidle");
  expect(errors).toEqual([]);
});

test("Brew: simulated scale shows live grams and a pour hint in the timer", async ({ page }) => {
  await seedMode(page, "brew");
  await page.goto("/?scale=sim");
  await pickBrewer(page, "V60");
  await page.getByRole("button", { name: /Start/ }).first().click();
  await page.getByRole("button", { name: en["scale.connect"] }).last().click();
  await expect(page.getByRole("button", { name: en["scale.disconnect"] }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: en["scale.tare"], exact: true })).toBeVisible();
  await page.getByRole("button", { name: en["timer.start"], exact: true }).click();
  await expect(page.getByTestId("scale-grams")).toContainText(/\d+\.\d g/);
  await expect(page.getByTestId("pour-hint")).toHaveText(
    new RegExp(`${en["scale.hint.faster"]}|${en["scale.hint.onTrack"]}|${en["scale.hint.slower"]}`),
  );
});
