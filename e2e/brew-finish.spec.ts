import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { pickBrewer } from "./brewNav";

/** The timer ends like the recipe card: a Finish step, then the Rate / Measure pair (no "How did it taste?"). */
async function runToEnd(page: Page) {
  await page.addInitScript(() => localStorage.setItem("kaffe.mode", "brew"));
  await page.clock.install();
  await page.goto("/");
  await pickBrewer(page, "V60");
  await page.getByRole("button", { name: /Start/ }).first().click();
  await page.getByRole("button", { name: en["timer.start"], exact: true }).click();
  await page.clock.fastForward(300_000);
}

for (const viewport of [{ width: 375, height: 720 }, { width: 1440, height: 900 }]) {
  test.describe(`${viewport.width}px`, () => {
    test.use({ viewport });

    test("timer end offers Rate and Measure, not the old taste prompt", async ({ page }) => {
      await runToEnd(page);
      const timer = page.getByRole("dialog");
      await expect(timer.getByRole("button", { name: `★ ${en["after.rate"]}` })).toBeVisible();
      await expect(timer.getByRole("button", { name: `◎ ${en["after.measure"]}` })).toBeVisible();
      await expect(page.getByText("How did it taste?")).toHaveCount(0);
      // The recipe's closing step is the end card itself: one Finish, no separate "Done" card.
      await expect(timer.getByText(/At \d+:\d\d — Finish/)).toHaveCount(0);
      await expect(timer.getByText(en["timer.done"])).toHaveCount(0);
      await expect(timer.getByText("Finish", { exact: true })).toHaveCount(1);
    });

    test("Rate opens the Taste tab", async ({ page }) => {
      await runToEnd(page);
      await page.getByRole("dialog").getByRole("button", { name: `★ ${en["after.rate"]}` }).click();
      await expect(page.getByRole("tab", { name: en["after.taste"] })).toHaveAttribute("aria-selected", "true");
    });

    test("Measure opens the Refractometer tab", async ({ page }) => {
      await runToEnd(page);
      await page.getByRole("dialog").getByRole("button", { name: `◎ ${en["after.measure"]}` }).click();
      await expect(page.getByRole("tab", { name: en["after.extract"] })).toHaveAttribute("aria-selected", "true");
    });
  });
}
