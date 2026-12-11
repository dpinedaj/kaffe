import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.KAFFE_SHOTS ?? "test-results/shots";

async function openStudio(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("kaffe.mode", "roast");
    localStorage.setItem("kaffe.locale", "en");
  });
  await page.goto("/");
  await expect(page.getByTestId("studio-stats")).toBeVisible();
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
      if (width === 375) await page.screenshot({ path: `${SHOTS}/studio-phone-top.png` });

      const bean = page.getByRole("button", { name: /^Bean info/ });
      const roast = page.getByRole("button", { name: /^Roast/ }).first();
      await expect(bean).toHaveAttribute("aria-expanded", "true");
      await roast.click();
      await expect(roast).toHaveAttribute("aria-expanded", "true");
      await expect(bean).toHaveAttribute("aria-expanded", "false");
      await bean.click();
      await expect(bean).toHaveAttribute("aria-expanded", "true");
      await expect(roast).toHaveAttribute("aria-expanded", "false");

      // Change the roast level: the hero line follows.
      await roast.click();
      const hero = page.getByTestId("studio-stats").locator("xpath=following-sibling::div[1]");
      const before = await hero.textContent();
      await page.getByRole("switch").first().click();
      await page.locator("input[type=range][max='6']").fill("4");
      await expect(hero).not.toHaveText(before!);

      await page.evaluate(() => window.scrollTo(0, 800));
      await page.waitForTimeout(400);
      const mini = page.getByTestId("studio-mini");
      await expect(mini).toHaveCSS("opacity", "1");
      const mb = (await mini.boundingBox())!;
      expect(mb.y).toBeGreaterThanOrEqual(0);
      expect(mb.y).toBeLessThan(130);
      if (width === 375) await page.screenshot({ path: `${SHOTS}/studio-phone-scrolled.png` });

      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over).toBeLessThanOrEqual(0);
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(400);
      await expect(mini).toHaveCSS("opacity", "0");
    });
  });
}
