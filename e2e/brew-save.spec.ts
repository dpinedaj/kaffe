import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";

/** A bag with something filled in can be saved to My coffees from the Coffee phase; roast-made coffees carry a tag. */

const SIZES = [
  { name: "phone", width: 375, height: 800 },
  { name: "desktop", width: 1440, height: 900 },
];

async function seed(page: Page, coffees?: unknown[]) {
  await page.addInitScript(
    ([c]) => {
      localStorage.setItem("kaffe.mode", "brew");
      localStorage.setItem("kaffe.locale", "en");
      if (c) localStorage.setItem("kaffe.coffees.v1", JSON.stringify(c));
    },
    [coffees ?? null],
  );
}

for (const size of SIZES) {
  test.describe(size.name, () => {
    test.use({ viewport: { width: size.width, height: size.height } });

    test("fills a bag, saves it, and it shows in My coffees and the summary", async ({ page }) => {
      await seed(page);
      await page.goto("/");
      const head = page.getByRole("button", { name: new RegExp(`^${en["brew.yourCoffee"]}`) });
      if (size.width < 1024 && (await head.getAttribute("aria-expanded")) !== "true") await head.click();
      await page.getByRole("button", { name: en["brew.thisBag"], exact: true }).click();
      await expect(page.getByRole("button", { name: en["coffees.saveTo"] })).toHaveCount(0);
      await page.getByRole("combobox").filter({ has: page.locator('option[value="ethiopia"]') }).first().selectOption("ethiopia");
      await page.getByRole("combobox").filter({ has: page.locator('option[value="natural"]') }).first().selectOption("natural");
      await expect(page.getByRole("button", { name: en["coffees.saveTo"] })).toBeVisible();
      await expect(page.getByRole("button", { name: en["coffees.saveChip"], exact: true })).toBeVisible();
      await page.getByRole("button", { name: en["coffees.saveTo"] }).click();
      await expect(page.getByText(en["coffees.saved"]).first()).toBeVisible();
      await page.getByRole("button", { name: en["coffees.tab"], exact: true }).click();
      await expect(page.getByText("Ethiopia").first()).toBeVisible();
      await expect(page.getByText(en["coffees.inUse"])).toBeVisible();
      if (size.width < 1024) await expect(head).toContainText("Ethiopia");
    });

    test("a coffee made from a roast shows the tag", async ({ page }) => {
      await seed(page, [
        {
          id: "c1",
          name: "My roast",
          bag: { roastStyle: "light", process: "natural", flavors: [], roastedOn: "2026-03-05" },
          createdAt: "2026-03-06T00:00:00.000Z",
          fromRoast: "r1",
        },
      ]);
      await page.goto("/");
      const head = page.getByRole("button", { name: new RegExp(`^${en["brew.yourCoffee"]}`) });
      if (size.width < 1024 && (await head.getAttribute("aria-expanded")) !== "true") await head.click();
      await page.getByRole("button", { name: en["coffees.tab"], exact: true }).click();
      await expect(page.getByText(en["coffees.fromRoast"])).toBeVisible();
    });

    test("This bag edits the selected coffee; + New coffee starts blank and Save returns", async ({ page }) => {
      await seed(page, [
        { id: "c1", name: "Guji", bag: { roastStyle: "light", process: "natural", flavors: [], originId: "ethiopia" }, createdAt: "2026-03-06T00:00:00.000Z" },
      ]);
      await page.goto("/");
      const head = page.getByRole("button", { name: new RegExp(`^${en["brew.yourCoffee"]}`) });
      if (size.width < 1024 && (await head.getAttribute("aria-expanded")) !== "true") await head.click();
      await page.getByRole("button", { name: en["coffees.tab"], exact: true }).click();
      await page.getByRole("button", { name: en["coffees.use"], exact: true }).click();
      await page.getByRole("button", { name: en["brew.thisBag"], exact: true }).click();
      await expect(page.getByRole("button", { name: en["coffees.saveChip"], exact: true })).toHaveCount(0);
      await expect(page.getByRole("button", { name: en["coffees.saveTo"] })).toHaveCount(0);
      if (size.width < 1024) await expect(head).toContainText("Guji");
      await page.getByRole("button", { name: en["coffees.tab"], exact: true }).click();
      await page.getByRole("button", { name: en["coffees.new"] }).click();
      await expect(page.getByRole("button", { name: en["coffees.saveTo"] })).toHaveCount(0);
      await page.getByRole("combobox").filter({ has: page.locator('option[value="kenya"]') }).first().selectOption("kenya");
      await expect(page.getByRole("button", { name: en["coffees.saveTo"] })).toBeVisible();
    });
  });
}
