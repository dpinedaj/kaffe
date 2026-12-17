import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { countPattern, openMyCoffees, openRecipes, pickBrewer } from "./brewNav";

/** The Brew page: one screen on a big desktop, page scroll on a short one, and the phone's Cup sheet. */

async function seed(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("kaffe.mode", "brew");
    localStorage.setItem("kaffe.locale", "en");
    localStorage.setItem("kaffe.welcomed", "1");
    localStorage.setItem("kaffe.brew.bag.v1", JSON.stringify({ roastStyle: "light", process: "washed", flavors: [], originId: "ethiopia" }));
  });
  await page.goto("/");
}

test.describe("desktop 1440 x 900", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("one screen: no page scroll, and every V60 step is in view", async ({ page }) => {
    await seed(page);
    await expect(page.getByTestId("brew-banner")).toBeVisible();
    await expect(page.getByTestId("brewer-card")).toHaveAttribute("data-brewer", "V60");
    expect(await page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1)).toBe(true);
    const steps = page.locator("#recipe-panel > div");
    expect(await steps.count()).toBeGreaterThan(3);
    for (const step of await steps.all()) {
      const b = (await step.boundingBox())!;
      expect(b.y + b.height, await step.innerText()).toBeLessThanOrEqual(900);
    }
  });

  test("every brewer has a Brewer size row, and the page still fits", async ({ page }) => {
    await seed(page);
    const fits = () => page.evaluate(() => document.documentElement.scrollHeight <= window.innerHeight + 1);
    await expect(page.getByText(en["brew.brewerSize"], { exact: true })).toBeVisible();
    // A pour-over has no size limit: a dash and an (i), the card keeps its height.
    await expect(page.getByRole("button", { name: en["info.more"] }).filter({ visible: true }).first()).toBeVisible();
    await pickBrewer(page, "AeroPress");
    await expect(page.getByText(en["brew.brewerSize"], { exact: true })).toBeVisible();
    await expect(page.getByRole("combobox", { name: en["brew.brewerSize"] })).toBeVisible();
    expect(await fits(), "AeroPress").toBe(true);
  });

  test("a brewer picked from All moves into the recent chips and is remembered", async ({ page }) => {
    await seed(page);
    const card = page.getByTestId("brewer-card");
    const more = card.getByRole("button", { name: countPattern(en["brew.allN"]) });
    await more.click();
    await expect(more).toHaveAttribute("aria-expanded", "true");
    const all = page.getByRole("dialog", { name: en["brew.allBrewers"] });
    await all.getByRole("button", { name: "Siphon", exact: true }).click();
    await expect(all).toHaveCount(0);
    await expect(card).toHaveAttribute("data-brewer", "Siphon");
    // Back to V60 from its chip: Siphon stays as a recent chip, also after a reload.
    await card.getByRole("button", { name: "V60", exact: true }).click();
    await expect(card.getByRole("button", { name: "Siphon", exact: true })).toBeVisible();
    await page.reload();
    await expect(card.getByRole("button", { name: "Siphon", exact: true })).toBeVisible();
  });

  test("the Grind card shows this coffee's last cups and Use applies the next-brew suggestion", async ({ page }) => {
    await page.addInitScript(() => {
      const day = (n: number) => new Date(Date.now() - n * 864e5).toISOString();
      const cup = (n: number, setting: number, balance: string, strength = "right") => ({
        at: day(n), lot: "coffee:c1", method: "v60", recipe: "V60", doseG: 15, waterG: 250, ratio: 16.7, grind: "medium",
        setting, grinderId: "comandante-c40", taste: { balance, strength },
      });
      localStorage.setItem("kaffe.coffees.v1", JSON.stringify([{ id: "c1", name: "Huila washed", createdAt: day(9), bag: { roastStyle: "light", process: "washed", flavors: [], originId: "colombia" } }]));
      localStorage.setItem("kaffe.journal.v1", JSON.stringify([cup(1, 24, "sour", "weak"), cup(2, 26, "balanced"), cup(3, 28, "bitter")]));
    });
    await seed(page);
    const grind = page.getByTestId("dial-in");
    // No coffee in use yet: the card asks to save one.
    await expect(grind).toHaveText(new RegExp(en["dial.saveFirst"]));
    const mine = await openMyCoffees(page);
    await mine.getByRole("button", { name: en["coffees.use"], exact: true }).click();
    await mine.getByRole("button", { name: en["common.close"] }).click();
    // Three cups, oldest first, coloured by taste and named for screen readers.
    const dots = grind.getByRole("img");
    await expect(dots).toHaveAttribute("aria-label", "Last 3 cups: Bitter, Balanced, Sour");
    await expect(dots.locator("[data-taste]")).toHaveCount(3);
    await expect(dots.locator("[data-taste]").last()).toHaveAttribute("data-taste", "sour");
    // Sour and weak: grind finer and a stronger ratio.
    const next = grind.getByText(/^Next: /);
    await expect(next).toContainText(/finer/);
    const ratio = Number(((await next.innerText()).match(/1:([\d.]+)/) ?? [])[1]);
    expect(ratio).toBeLessThan(16.7);
    await grind.getByRole("button", { name: /^Use the suggestion/ }).click();
    await expect(page.getByRole("spinbutton", { name: en["brew.ratio"] })).toHaveValue(new RegExp(`^${String(ratio).replace(".", "[.,]")}$`));
    // The grinder of that cup is set: the card leads with its clicks and names the grinder under them.
    await expect(page.getByTestId("brew-cards").getByText(/^\d+ clicks$/)).toBeVisible();
    await expect(page.getByTestId("brew-cards").getByText(/^C40 MK4 · /)).toBeVisible();
    // All cups opens the dial-in sheet for this coffee.
    await grind.getByRole("button", { name: new RegExp(`^${en["dial.allCups"]}`) }).click();
    const sheet = page.getByRole("dialog", { name: en["dial.sheetTitle"].replace("{n}", "3") });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByText("Huila washed")).toBeVisible();
  });

  test("a saved recipe locks Dose, Ratio and In the cup but not Brewer size", async ({ page }) => {
    await page.addInitScript(() => {
      const now = new Date().toISOString();
      localStorage.setItem(
        "kaffe.brew.mine.v1",
        JSON.stringify([
          { id: "u1", name: "Zeta Test Brew", method: "v60", flavor: "Sweet", mechanic: "Two pours", origin: "Me", coffeeG: 15, ratioN: 16, wantedC: 96, timeS: 180, grind: "medium", steps: [{ at: "0:00", title: "Zeta bloom", detail: "Pour 45 g" }], createdAt: now, updatedAt: now },
        ]),
      );
    });
    await seed(page);
    const recipes = await openRecipes(page);
    await recipes.getByRole("button", { name: /Zeta Test Brew/ }).click();
    await expect(recipes).toHaveCount(0);
    await expect(page.getByRole("spinbutton", { name: en["brew.dose"] })).toBeDisabled();
    await expect(page.getByRole("spinbutton", { name: en["brew.ratio"] })).toBeDisabled();
    await expect(page.getByRole("spinbutton", { name: en["brew.inCup"] })).toBeDisabled();
  });

  test("Kitchen setup opens from the menu", async ({ page }) => {
    await seed(page);
    await page.getByRole("button", { name: en["menu.label"] }).click();
    await page.getByRole("menuitem", { name: new RegExp(en["brew.kitchenSetup"]) }).click();
    const sheet = page.getByRole("dialog", { name: en["brew.kitchenSetup"] });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole("spinbutton", { name: en["studio.altitude"] })).toBeVisible();
    await expect(sheet.getByRole("switch", { name: en["scale.autoStart"] })).toBeVisible();
  });
});

test.describe("desktop 1440 x 700", () => {
  test.use({ viewport: { width: 1440, height: 700 } });
  test("a short window scrolls the page", async ({ page }) => {
    await seed(page);
    await expect(page.getByTestId("brew-banner")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollHeight > window.innerHeight + 1)).toBe(true);
  });
});

test.describe("phone 375", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });
  test("the Cup tile opens the Cup sheet; changing In the cup updates the tile", async ({ page }) => {
    await seed(page);
    const tile = page.getByTestId("tile-cup");
    const before = await tile.innerText();
    await tile.click();
    const sheet = page.getByRole("dialog", { name: en["brew.cup"] });
    await expect(sheet).toBeVisible();
    const cup = sheet.getByRole("spinbutton", { name: en["brew.inCup"] });
    await cup.fill("400");
    await cup.blur();
    await sheet.getByRole("button", { name: en["brew.phase.done"] }).click();
    await expect(sheet).toHaveCount(0);
    await expect(tile).not.toHaveText(before);
    await expect(page.getByTestId("brew-start-bar")).toBeHidden();
  });
});
