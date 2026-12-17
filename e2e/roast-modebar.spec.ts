import { expect, test } from "@playwright/test";
import { en } from "../src/i18n/en";

/** The banner's Plan / Live / Review / Library switch: the white pill sits on the selected tab, whatever its word length. */
test.use({ viewport: { width: 1440, height: 900 } });

test("the selected pill lines up with each tab", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kaffe.mode", "roast");
    localStorage.setItem("kaffe.locale", "en");
    localStorage.setItem("kaffe.welcomed", "1");
  });
  await page.goto("/");
  const bar = page.getByTestId("mode-bar").filter({ visible: true }).first();
  for (const key of ["nav.plan", "nav.roastMode", "nav.review", "nav.library"] as const) {
    const tab = bar.getByRole("tab", { name: en[key], exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
    // Wait for the slide to settle, then compare the pill's box with the tab's.
    await expect
      .poll(async () => {
        const pill = await bar.locator('[role="tablist"] > span[aria-hidden="true"]').boundingBox();
        const box = await tab.boundingBox();
        if (!pill || !box) return Infinity;
        return Math.max(Math.abs(pill.x - box.x), Math.abs(pill.width - box.width));
      }, { message: en[key] })
      .toBeLessThan(2);
  }
});
