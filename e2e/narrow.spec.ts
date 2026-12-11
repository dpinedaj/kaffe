import { expect, test, type Locator, type Page } from "@playwright/test";
import { es } from "../src/i18n/es";

/** Phone widths in CSS pixels: small Android / iPhone SE (1st gen), common Android, iPhone SE / mini. */
const WIDTHS = [320, 360, 375];

async function seed(page: Page, mode: "brew" | "roast") {
  await page.addInitScript((m) => {
    localStorage.setItem("kaffe.mode", m);
    // Spanish: the longer labels are the ones that overflow first.
    localStorage.setItem("kaffe.locale", "es");
  }, mode);
}

async function box(l: Locator) {
  const b = await l.boundingBox();
  expect(b, "element has a box").not.toBeNull();
  return b!;
}

async function openV60Timer(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "V60", exact: true }).click();
  await page.getByRole("button", { name: new RegExp(es["timer.start"]) }).first().click();
  await expect(page.getByTestId("timer-footer")).toBeVisible();
}

/** The clock, "de 2:30", the next-step line and both buttons sit side by side without overlapping or leaving the screen. */
async function expectFooterFits(page: Page, width: number) {
  const footer = page.getByTestId("timer-footer");
  const total = footer.getByText(/^de \d+:\d\d$/);
  const reset = footer.getByRole("button", { name: es["timer.reset"] });
  const go = footer.getByRole("button", { name: es["timer.start"], exact: true });
  const [t, r, g] = [await box(total), await box(reset), await box(go)];
  expect(t.x + t.width, "'de 2:30' ends before the reset button").toBeLessThanOrEqual(r.x);
  expect(r.x + r.width, "reset before start").toBeLessThanOrEqual(g.x);
  expect(g.x + g.width, "start button on screen").toBeLessThanOrEqual(width);
  // One line: "de" and "2:30" are not split.
  expect(t.height).toBeLessThan(30);
}

for (const width of WIDTHS) {
  test.describe(`${width} px wide`, () => {
    test.use({ viewport: { width, height: 720 }, hasTouch: true });

    test("timer footer fits, in normal and large type", async ({ page }) => {
      await seed(page, "brew");
      await openV60Timer(page);
      await expectFooterFits(page, width);
      await page.getByRole("button", { name: es["timer.large"] }).click();
      await expectFooterFits(page, width);
    });

    test("glossary hints stay on screen", async ({ page }) => {
      await seed(page, "brew");
      await openV60Timer(page);
      const terms = page.locator("button[aria-describedby]").filter({ visible: true });
      const n = await terms.count();
      expect(n, "the prep step has glossary terms").toBeGreaterThan(0);
      for (let i = 0; i < n; i++) {
        const term = terms.nth(i);
        await term.scrollIntoViewIfNeeded();
        await term.click();
        const tip = page.locator(`[id="${await term.getAttribute("aria-describedby")}"]`);
        await expect(tip).toBeVisible();
        const b = await box(tip);
        expect(b.x, `tip ${i} left edge`).toBeGreaterThanOrEqual(0);
        expect(b.x + b.width, `tip ${i} right edge`).toBeLessThanOrEqual(width);
        await term.click(); // close it again
      }
    });
  });
}

test.describe("Live roast", () => {
  test.use({ viewport: { width: 360, height: 720 }, hasTouch: true });

  test("keeps a bar to return or stop while another screen is open", async ({ page }) => {
    await seed(page, "roast");
    await page.goto("/");
    await page.getByRole("button", { name: es["nav.live"], exact: true }).first().click();
    await page.getByRole("button", { name: es["live.start"], exact: true }).click();
    await expect(page.getByRole("button", { name: es["live.stopListening"] })).toBeVisible();

    await page.getByRole("button", { name: es["nav.library"], exact: true }).first().click();
    const bar = page.getByRole("status").filter({ hasText: es["live.listeningAway"] });
    await expect(bar).toBeVisible();
    await bar.getByRole("button", { name: es["live.open"] }).click();
    await expect(bar).toHaveCount(0);
    await expect(page.getByRole("button", { name: es["live.stopListening"] })).toBeVisible();

    await page.getByRole("button", { name: es["nav.library"], exact: true }).first().click();
    await bar.getByRole("button", { name: es["live.stopListening"] }).click();
    await expect(bar).toHaveCount(0);
    await page.getByRole("button", { name: es["nav.live"], exact: true }).first().click();
    await expect(page.getByRole("button", { name: es["live.start"], exact: true })).toBeVisible();
  });
});

test.describe("Scale note without Web Bluetooth (iPhone Safari)", () => {
  test.use({ viewport: { width: 375, height: 720 }, hasTouch: true });

  test("opens below the timer header and closes by itself", async ({ page }) => {
    await page.addInitScript(() => Object.defineProperty(Navigator.prototype, "bluetooth", { get: () => undefined }));
    await page.clock.install();
    await seed(page, "brew");
    await openV60Timer(page);
    const bt = page.getByRole("button", { name: es["scale.connect"], exact: true }).last(); // the timer header's, above the page
    const note = page.getByRole("note").filter({ hasText: es["scale.unsupported"].slice(0, 30) });

    await bt.click();
    await expect(note).toBeVisible();
    expect((await box(note)).y, "note starts below the Bluetooth button").toBeGreaterThanOrEqual((await box(bt)).y + (await box(bt)).height);
    // A tap anywhere else closes it.
    await page.getByTestId("timer-footer").click({ position: { x: 5, y: 5 } });
    await expect(note).toHaveCount(0);

    // Left alone, it closes after a few seconds.
    await bt.click();
    await expect(note).toBeVisible();
    await page.clock.fastForward(9_000);
    await expect(note).toHaveCount(0);
  });
});
