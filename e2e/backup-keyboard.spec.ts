import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";

const dialogOf = (page: Page) => page.getByRole("dialog", { name: en["backup.title"] });
const menuButton = (page: Page) => page.getByRole("button", { name: en["menu.label"] }).filter({ visible: true });

/** Open the dialog with the keyboard only. */
async function openBackup(page: Page) {
  await menuButton(page).focus();
  await page.keyboard.press("Enter");
  await page.getByRole("menuitem", { name: en["backup.title"] }).focus();
  await page.keyboard.press("Enter");
  await expect(dialogOf(page)).toBeVisible();
}

const focusIn = (page: Page, selector: string) => page.evaluate((s) => !!document.activeElement?.closest(s), selector);

/** Tab and Shift+Tab, more times than there are buttons: focus never leaves. */
async function tabStays(page: Page, selector: string) {
  for (const key of ["Tab", "Shift+Tab"]) {
    for (let i = 0; i < 9; i++) {
      await page.keyboard.press(key);
      expect(await focusIn(page, selector), `${key} #${i + 1}`).toBe(true);
    }
  }
}

const DIALOG = `[role="dialog"][aria-label="${en["backup.title"]}"]`;
const FILE = JSON.stringify({ kind: "kaffe.backup", version: 1, data: { "kaffe.coffees.v1": [{ id: "c1", name: "Test coffee" }] } });
const pick = (page: Page, text: string) => page.locator('input[type="file"][accept*=".txt"]').setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(text) });

for (const viewport of [{ width: 412, height: 915 }, { width: 1280, height: 720 }]) {
  test.describe(`backup dialog keyboard, ${viewport.width}px`, () => {
    test.use({ viewport });

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => localStorage.setItem("kaffe.mode", "brew"));
      await page.goto("/");
    });

    test("focus goes in, stays in through every view, and returns to the menu button", async ({ page }) => {
      await openBackup(page);
      expect(await focusIn(page, DIALOG)).toBe(true);
      await tabStays(page, DIALOG);

      // The download button goes away with its view: focus stays in the dialog.
      await dialogOf(page).getByRole("button", { name: en["backup.export"] }).or(dialogOf(page).getByRole("button", { name: en["backup.downloadToSend"] })).first().focus();
      await page.keyboard.press("Enter");
      await expect(dialogOf(page).getByText(en["backup.downloadedTitle"])).toBeVisible();
      expect(await focusIn(page, DIALOG)).toBe(true);
      await tabStays(page, DIALOG);

      await page.keyboard.press("Escape");
      await expect(dialogOf(page)).toBeHidden();
      await expect(menuButton(page)).toBeFocused();

      for (const text of ["not a backup", FILE]) {
        await openBackup(page);
        await pick(page, text);
        await expect(dialogOf(page).getByRole("button", { name: text === FILE ? en["backup.merge"] : en["backup.chooseAnother"], exact: true })).toBeVisible();
        expect(await focusIn(page, DIALOG)).toBe(true);
        await tabStays(page, DIALOG);
        await dialogOf(page).getByRole("button", { name: en["backup.close"] }).focus();
        await page.keyboard.press("Enter");
        await expect(menuButton(page)).toBeFocused();
      }

      // After a merge, leaving still reloads.
      await openBackup(page);
      await pick(page, FILE);
      await dialogOf(page).getByRole("button", { name: en["backup.merge"], exact: true }).focus();
      await page.keyboard.press("Enter");
      await expect(dialogOf(page).getByText(en["backup.merged"])).toBeVisible();
      expect(await focusIn(page, DIALOG)).toBe(true);
      await tabStays(page, DIALOG);
      await Promise.all([page.waitForEvent("load"), page.keyboard.press("Escape")]);
      await expect(dialogOf(page)).toBeHidden();
    });

    test("with the info open, Tab stays in it and Escape closes only it", async ({ page }) => {
      await openBackup(page);
      const more = dialogOf(page).getByRole("button", { name: en["info.more"] });
      await more.focus();
      await page.keyboard.press("Enter");
      const info = page.getByRole("dialog", { name: en["backup.about"] });
      await expect(info).toBeVisible();
      for (const key of ["Tab", "Tab", "Shift+Tab", "Shift+Tab"]) {
        await page.keyboard.press(key);
        expect(await info.evaluate((el) => el.contains(document.activeElement)), key).toBe(true);
      }
      await page.keyboard.press("Escape");
      await expect(info).toBeHidden();
      await expect(dialogOf(page)).toBeVisible();
      await expect(more).toBeFocused();
      await tabStays(page, DIALOG);
    });
  });
}

for (const viewport of [{ width: 1280, height: 720 }, { width: 834, height: 1194 }]) {
  for (const [locale, msg] of [["en", en], ["es", es]] as const) {
    test(`the whole info is inside the dialog, ${viewport.width}px ${locale}`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.addInitScript((l) => {
        localStorage.setItem("kaffe.mode", "brew");
        localStorage.setItem("kaffe.welcomed", "1");
        localStorage.setItem("kaffe.locale", l);
      }, locale);
      await page.goto("/");
      await page.getByRole("button", { name: msg["menu.label"] }).filter({ visible: true }).click();
      await page.getByRole("menuitem", { name: msg["backup.title"] }).click();
      const dialog = page.getByRole("dialog", { name: msg["backup.title"] });
      await dialog.getByRole("button", { name: msg["info.more"] }).click();
      const info = page.getByRole("dialog", { name: msg["backup.about"] });
      await expect(info).toBeVisible();

      const seen = await info.evaluate((el) => {
        let box = el.parentElement!;
        while (getComputedStyle(box).overflowX === "visible") box = box.parentElement!;
        const r = el.getBoundingClientRect();
        const b = box.getBoundingClientRect();
        const inside = r.left >= b.left && r.right <= b.right && r.top >= b.top && r.bottom <= b.bottom;
        return { inside, sideways: box.scrollWidth - box.clientWidth };
      });
      expect(seen).toEqual({ inside: true, sideways: 0 });
    });
  }
}
