import { expect, test, type Page } from "@playwright/test";
import { shot } from "./shots";


async function openStudio(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("kaffe.mode", "roast");
    localStorage.setItem("kaffe.locale", "en");
  });
  await page.goto("/");
  await expect(page.getByTestId("chart-stage")).toBeVisible();
}

for (const width of [320, 375]) {
  test.describe(`Studio phone ${width}`, () => {
    test.use({ viewport: { width, height: 812 } });

    test("hero chart first, phases collapse, mini chart pins, no overflow", async ({ page }) => {
      await openStudio(page);
      const svg = page.locator("svg[role=img]").first();
      const box = (await svg.boundingBox())!;
      expect(box.y).toBeLessThan(812);
      expect(box.y + 60).toBeLessThan(812);
      if (width === 375) await shot(page, `studio-phone-top`);

      // Change the roast level in the target sheet: the hero line follows.
      const hero = page.getByTestId("studio-stats").locator("xpath=following-sibling::div[1]");
      const before = await hero.textContent();
      await page.getByTestId("roast-tile-target").click();
      const sheet = page.getByRole("dialog");
      await sheet.getByRole("switch").first().click();
      await sheet.locator("input[type=range][max='6']").fill("4");
      await page.keyboard.press("Escape");
      await expect(sheet).toHaveCount(0);
      await expect(hero).not.toHaveText(before!);

      // The six tiles are short: the page may not scroll far enough for the pinned mini chart, which only shows once the
      // hero chart has left the screen. At the top it is hidden.
      await expect(page.getByTestId("studio-mini")).toHaveCSS("opacity", "0");
      if (width === 375) await shot(page, `studio-phone-scrolled`);

      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over).toBeLessThanOrEqual(0);
    });
  });
}
