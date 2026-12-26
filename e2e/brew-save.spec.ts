import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { en } from "../src/i18n/en";
import { openCoffeeSheet } from "./brewNav";

// A real curve: Brew does not offer a roast that has none.
const KPRO = readFileSync("public/examples/example-profile-a.kpro", "utf8");

const ITEM = {
  id: "lib-1",
  name: "Guji natural",
  favorite: false,
  createdAt: "2026-03-01T10:00:00.000Z",
  kproText: KPRO,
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
      let sheet = await openCoffeeSheet(page);
      await sheet.getByRole("button", { name: en["brew.profile"], exact: true }).click();
      await sheet.locator("select:has(option[value='lib-1'])").selectOption("lib-1");
      await sheet.getByRole("button", { name: en["coffees.saveTo"] }).click();

      // Saving opens My coffees with the coffee in use, tagged as roasted by you.
      const mine = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: en["coffees.tab"], exact: true }) });
      await expect(mine.getByText(en["coffees.fromRoast"]).first()).toBeVisible();
      await expect(mine.getByText("Guji natural").first()).toBeVisible();
      await mine.getByRole("button", { name: en["common.close"] }).click();
      await expect(mine).toHaveCount(0);

      // Attaching the same roast again offers Open instead of a second Save.
      sheet = await openCoffeeSheet(page);
      await sheet.getByRole("button", { name: en["brew.profile"], exact: true }).click();
      await expect(sheet.getByText(en["coffees.inMine"])).toBeVisible();
      await expect(sheet.getByRole("button", { name: en["coffees.saveTo"] })).toHaveCount(0);
    });
  });
}
