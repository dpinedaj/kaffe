import { expect, test, type Locator, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";

/** Small faults found after the restyle: the colour tick without storage, the "Why?" tap area, the language buttons. */

async function seed(page: Page, mode: "brew" | "roast", locale: "en" | "es" = "en") {
  await page.emulateMedia({ colorScheme: "light" });
  await page.addInitScript(
    ([m, l]) => {
      localStorage.setItem("kaffe.mode", m);
      localStorage.setItem("kaffe.locale", l);
      localStorage.setItem("kaffe.welcomed", "1");
    },
    [mode, locale] as const,
  );
  await page.goto("/");
}

const menuButton = (page: Page, label: string = en["menu.label"]) =>
  page.getByRole("button", { name: label, exact: true }).filter({ visible: true });

/** From here on the browser refuses to save; with `reading`, it refuses to read too. */
const blockStorage = (page: Page, reading: boolean) =>
  page.evaluate((reading) => {
    const refuse = () => {
      throw new DOMException("blocked", "QuotaExceededError");
    };
    Storage.prototype.setItem = refuse;
    if (reading) Storage.prototype.getItem = refuse;
  }, reading);

for (const [name, reading] of [
  ["saving fails", false],
  ["storage is blocked", true],
] as const)
  test(`colour style and theme keep their tick when ${name}`, async ({ page }) => {
    await seed(page, "brew");
    await blockStorage(page, reading);
    await menuButton(page).click();
    const green = page.getByRole("button", { name: en["colours.green"] });
    const dark = page.getByRole("button", { name: en["theme.dark"], exact: true });
    await green.click();
    await expect(page.locator("html")).toHaveAttribute("data-style", "green");
    await expect(green).toHaveAttribute("aria-pressed", "true");
    await expect(green).toContainText("✓");
    await dark.click();
    for (const reopened of [false, true]) {
      if (reopened) {
        await menuButton(page).click();
        await expect(green).toHaveCount(0);
        await menuButton(page).click();
      }
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
      await expect(page.locator("html")).toHaveAttribute("data-style", "green");
      await expect(dark).toHaveAttribute("aria-pressed", "true");
      await expect(green).toHaveAttribute("aria-pressed", "true");
    }
  });

test("a colour style picked in another tab still arrives", async ({ page, context }) => {
  await seed(page, "brew");
  const other = await context.newPage();
  await seed(other, "brew");
  await page.evaluate(() => {
    const save = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
    (window as unknown as { restore: () => void }).restore = () => (Storage.prototype.setItem = save);
  });
  await menuButton(page).click();
  await page.getByRole("button", { name: en["colours.green"] }).click();
  await menuButton(other).click();
  await other.getByRole("button", { name: en["colours.cherry"] }).click();
  await expect(page.locator("html")).toHaveAttribute("data-style", "cherry");
  await expect(page.getByRole("button", { name: en["colours.cherry"] })).toHaveAttribute("aria-pressed", "true");
});

test("the language buttons say which language is chosen", async ({ page }) => {
  await seed(page, "brew");
  await menuButton(page).click();
  const enButton = page.getByRole("button", { name: "EN", exact: true });
  const esButton = page.getByRole("button", { name: "ES", exact: true });
  await expect(enButton).toHaveAttribute("aria-pressed", "true");
  await expect(esButton).toHaveAttribute("aria-pressed", "false");
  await esButton.click();
  await expect(enButton).toHaveAttribute("aria-pressed", "false");
  await expect(esButton).toHaveAttribute("aria-pressed", "true");
});

/** A 24 × 24 px square on the button's centre reaches it, and it takes no tap from a neighbouring control. */
async function expectTapArea(button: Locator) {
  // A sheet slides (phones) or scales (wider) into place, and has not started to for its first frames, which looks
  // still to Playwright. Wait until it has arrived: no offset, full size and nothing animating.
  await button.page().waitForFunction((el) => {
    const sheet = el!.closest(".sheet-glass");
    if (!sheet) return true;
    const { translate, scale } = getComputedStyle(sheet);
    return /^(none|0px( 0px)?)$/.test(translate) && /^(none|1( 1)?)$/.test(scale) && sheet.getAnimations().length === 0;
  }, await button.elementHandle());
  await button.scrollIntoViewIfNeeded();
  const result = await button.evaluate((el) => {
    const r = el.getBoundingClientRect();
    const [x, y] = [r.left + r.width / 2, r.top + r.height / 2];
    const missed = [-11.5, 0, 11.5].flatMap((dx) => [-11.5, 0, 11.5].filter((dy) => document.elementFromPoint(x + dx, y + dy) !== el).map((dy) => `${dx},${dy}`));
    const stolen = Array.from(document.querySelectorAll("button, a[href], input, select, [role=button], [role=tab]")).filter((other) => {
      if (other === el || other.contains(el)) return false;
      const o = other.getBoundingClientRect();
      if (!o.width || !o.height) return false;
      return document.elementFromPoint(o.left + o.width / 2, o.top + o.height / 2) === el;
    });
    return { missed, stolen: stolen.map((o) => o.outerHTML.slice(0, 80)), height: r.height };
  });
  expect(result.missed, `points of the 24 px square that miss "Why?" (box ${result.height}px high)`).toEqual([]);
  expect(result.stolen).toEqual([]);
}

for (const width of [412, 834, 1280])
  for (const locale of ["en", "es"] as const) {
    const d = locale === "en" ? en : es;
    test(`"Why?" is at least 24 px to tap, ${width} ${locale}`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      const why = page.getByRole("button", { name: d["science.why"], exact: true }).filter({ visible: true });

      await seed(page, "roast", locale);
      if (width < 1024) await page.getByTestId("roast-tile-result").click();
      else await page.getByRole("button", { name: d["plan.fullResult"], exact: true }).filter({ visible: true }).click();
      await expectTapArea(why);


      // Brew, altitude: inside the (i) beside the field, in Kitchen setup.
      const brew = await page.context().newPage();
      await brew.setViewportSize({ width, height: 900 });
      await seed(brew, "brew", locale);
      await menuButton(brew, d["menu.label"]).click();
      await brew.getByRole("menuitem", { name: new RegExp(`^${d["brew.kitchenSetup"]}`) }).click();
      const sheet = brew.getByRole("dialog", { name: d["brew.kitchenSetup"] });
      // The first (i) in the sheet is the altitude's.
      await sheet.getByRole("button", { name: d["info.more"] }).first().click();
      await expectTapArea(brew.getByRole("button", { name: d["science.why"], exact: true }).filter({ visible: true }));

      // Brew, recipe sources: shown inline with Learning mode on.
      const recipe = await page.context().newPage();
      await recipe.setViewportSize({ width, height: 900 });
      await recipe.addInitScript(() => localStorage.setItem("kaffe.learning", "1"));
      await seed(recipe, "brew", locale);
      await expectTapArea(recipe.getByRole("button", { name: d["science.why"], exact: true }).filter({ visible: true }));
    });
  }
