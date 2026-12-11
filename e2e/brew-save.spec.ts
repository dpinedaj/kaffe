import { expect, test } from "@playwright/test";
import { en } from "../src/i18n/en";

const ITEM = {
  id: "lib-1",
  name: "Guji natural",
  favorite: false,
  createdAt: "2026-03-01T10:00:00.000Z",
  kproText: "",
  curveName: "Guji natural",
  roastedOn: "2026-03-05",
  intent: {
    originId: "ethiopia",
    varietyId: "heirloom",
    process: "natural",
    altitudeM: 2000,
    brew: "filter",
    roastStyle: "light",
    autoLevel: true,
    autoDensity: true,
    autoZones: true,
    drinkPlan: "rest",
    level: 1.6,
    flavors: [],
  },
};

for (const viewport of [{ width: 375, height: 800 }, { width: 1440, height: 900 }]) {
  test.describe(`${viewport.width}px`, () => {
    test.use({ viewport });

    test("a library roast attached in Profile saves to My coffees once, linked to the roast", async ({ page }) => {
      await page.addInitScript((item) => {
        localStorage.setItem("kaffe.mode", "brew");
        localStorage.setItem("kaffe.library.v1", JSON.stringify([item]));
      }, ITEM);
      await page.goto("/");
      await page.getByRole("button", { name: en["brew.profile"], exact: true }).click();
      await page.locator("select:has(option[value='lib-1'])").selectOption("lib-1");
      await page.getByRole("button", { name: en["coffees.saveTo"] }).click();

      // The coffee is selected in My coffees, tagged as roasted by you.
      await expect(page.getByText(en["coffees.fromRoast"]).first()).toBeVisible();
      await expect(page.getByText("Guji natural").first()).toBeVisible();

      // Attaching the same roast again offers Open instead of a second Save.
      await page.getByRole("button", { name: en["brew.profile"], exact: true }).click();
      await expect(page.getByText(en["coffees.inMine"])).toBeVisible();
      await expect(page.getByRole("button", { name: en["coffees.saveTo"] })).toHaveCount(0);
    });
  });
}
