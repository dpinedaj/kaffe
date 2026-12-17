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

test("the switch and the banner keep their place in every mode, and a closing Library stays off the rail", async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem("kaffe.mode", "roast");
    localStorage.setItem("kaffe.locale", "en");
    localStorage.setItem("kaffe.welcomed", "1");
  });
  await page.goto("/");
  const banner = page.getByTestId("roast-banner");
  const bar = banner.getByRole("tablist");
  const where = async () => {
    const b = await bar.boundingBox();
    const s = await banner.boundingBox();
    if (!b || !s) return "not drawn"; // mid re-render: the poll tries again
    return [Math.round(b.x), Math.round(b.y), Math.round(s.y), Math.round(s.height)].join(",");
  };
  // Measure the start only once the banner is drawn in its final font: an earlier reading (fallback font, or no box
  // yet) made this flaky under load.
  await expect(bar).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  const start = await where();
  for (const key of ["nav.library", "nav.plan", "nav.roastMode", "nav.review", "nav.plan"] as const) {
    await bar.getByRole("tab", { name: en[key], exact: true }).click();
    await expect.poll(where, { message: en[key] }).toBe(start);
  }
  // Open the Library, then go back to Plan: mid-slide, nothing of it may cover the side rail.
  await bar.getByRole("tab", { name: en["nav.library"], exact: true }).click();
  await expect(page.getByTestId("library-layer").getByRole("heading", { name: en["nav.library"] })).toBeVisible();
  const railRight = await banner.evaluate((el) => el.getBoundingClientRect().left);
  await bar.getByRole("tab", { name: en["nav.plan"], exact: true }).click();
  for (let i = 0; i < 6; i++) {
    const covered = await page.evaluate((x) => {
      const hit = document.elementFromPoint(x - 40, 300);
      return !!hit?.closest("[data-testid='library-layer']");
    }, railRight);
    expect(covered, `frame ${i}: Library over the rail`).toBe(false);
    await page.waitForTimeout(50);
  }
});
