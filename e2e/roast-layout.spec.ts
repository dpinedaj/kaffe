import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { defaultIntent } from "../src/roast/lib/generate";

/** The Roast Plan page as six cards beside the curve (lg+), and as six tiles with sheets on phones. */

const intent = defaultIntent();
const item = (n: number, level: number) => ({
  id: `lot-roast-${n}`,
  name: `Roast ${n}`,
  favorite: false,
  createdAt: `2026-12-0${n}T10:00:00.000Z`,
  kproText: `profile_short_name:R${n}\nrecommended_level:${level}\n`,
  intent,
  curveName: `Roast ${n}`,
});

async function open(page: Page, library: unknown[] = []) {
  await page.addInitScript((items) => {
    localStorage.setItem("kaffe.mode", "roast");
    localStorage.setItem("kaffe.locale", "en");
    localStorage.setItem("kaffe.welcomed", "1");
    if (items.length) localStorage.setItem("kaffe.library.v1", JSON.stringify(items));
  }, library);
  await page.goto("/");
}

test.describe("desktop", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("Plan: six cards and the curve, no page scroll", async ({ page }) => {
    await open(page);
    const cards = page.getByTestId("plan-cards");
    await expect(cards).toBeVisible();
    for (const name of [en["green.title"], en["plan.target"], en["studio.flavor"], en["boost.title"], en["rlog.title"], en["studio.result"]])
      await expect(cards.getByRole("heading", { name, exact: true })).toBeVisible();
    await expect(page.getByTestId("chart-stage")).toBeVisible();
    await expect(page.getByTestId("roast-summary")).toContainText("first crack");
    const over = await page.evaluate(() => document.scrollingElement!.scrollHeight - window.innerHeight);
    expect(over).toBeLessThanOrEqual(1);
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(wide).toBeLessThanOrEqual(0);
  });

  test("Roast log: mark a roast Under, see the next level, Use it", async ({ page }) => {
    await open(page, [item(1, 1.6), item(2, 1.6)]);
    const log = page.getByTestId("plan-cards");
    await expect(log.getByTestId("roast-log-count")).toHaveText("2 roasts");
    await expect(log.getByText(en["rlog.prompt"])).toBeVisible();
    await log.getByRole("button", { name: new RegExp(`^${en["rlog.all"]}`) }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toBeVisible();
    await sheet.getByRole("group", { name: "How did Roast 2 develop?" }).getByRole("button", { name: en["rlog.under"], exact: true }).click();
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheet).toHaveCount(0);
    await expect(log.getByText("Next: level 1.9 (from 1.6)")).toBeVisible();
    await expect(log.locator('[data-testid="roast-dots"] [data-development="under"]')).toHaveCount(1);
    await log.getByRole("button", { name: "Use level 1.9 for the next roast" }).click();
    await expect(log.getByTestId("plan-level")).toHaveText("L1.9");
    // The verdict is saved on the roast (the Library and a reload see it).
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("kaffe.library.v1") ?? "[]"));
    expect(saved.find((p: { id: string }) => p.id === "lot-roast-2").development).toBe("under");
  });
});

test.describe("phone", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("Plan: six tiles, each opens a dialog and Escape closes it", async ({ page }) => {
    await open(page);
    for (const id of ["coffee", "target", "flavor", "zones", "log", "result"]) {
      const tile = page.getByTestId(`roast-tile-${id}`);
      await tile.scrollIntoViewIfNeeded();
      await tile.click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(wide).toBeLessThanOrEqual(0);
  });
});
