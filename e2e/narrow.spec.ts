import { expect, test, type Locator, type Page } from "@playwright/test";
import { es } from "../src/i18n/es";
import { pickBrewer } from "./brewNav";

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
  await pickBrewer(page, "V60");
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
      await page.getByRole("button", { name: es["timer.panelShow"] }).click();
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
        // The tip places itself after it opens: wait for its settled position.
        await expect.poll(async () => (await box(tip)).x, { message: `tip ${i} left edge` }).toBeGreaterThanOrEqual(0);
        await expect
          .poll(async () => { const b = await box(tip); return b.x + b.width; }, { message: `tip ${i} right edge` })
          .toBeLessThanOrEqual(width);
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
    await page.getByTestId("mode-bar").getByRole("tab", { name: es["nav.roastMode"] }).click();
    await page.getByRole("button", { name: es["live.start"], exact: true }).click();
    await expect(page.getByRole("button", { name: es["live.stopListening"] })).toBeVisible();

    await page.getByTestId("mode-bar").getByRole("tab", { name: es["nav.plan"] }).click();
    const bar = page.getByRole("status").filter({ hasText: es["live.listeningAway"] });
    await expect(bar).toBeVisible();
    await bar.getByRole("button", { name: es["live.open"] }).click();
    await expect(bar).toHaveCount(0);
    await expect(page.getByRole("button", { name: es["live.stopListening"] })).toBeVisible();

    await page.getByTestId("mode-bar").getByRole("tab", { name: es["nav.plan"] }).click();
    await bar.getByRole("button", { name: es["live.stopListening"] }).click();
    await expect(bar).toHaveCount(0);
    await page.getByTestId("mode-bar").getByRole("tab", { name: es["nav.roastMode"] }).click();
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

/**
 * The (i) chips stay clear of other controls (chevrons, Start, toggles) and inside the screen, on the brew page and in
 * the brew sheets that can be opened from it.
 */
async function infoProblems(page: Page): Promise<string[]> {
  return page.evaluate((label) => {
    const vw = document.documentElement.clientWidth;
    const live = (el: Element) => {
      if (el.closest("[inert], [aria-hidden='true']")) return false;
      const st = getComputedStyle(el);
      if (st.visibility === "hidden" || st.display === "none") return false;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return false;
      // Scrolled under the sticky top bar (or any cover): not on screen, so not in the way.
      const top = document.elementFromPoint(Math.min(vw - 1, Math.max(0, r.left + r.width / 2)), Math.min(innerHeight - 1, Math.max(0, r.top + r.height / 2)));
      return !!top && (el.contains(top) || top.contains(el));
    };
    const infos = Array.from(document.querySelectorAll<HTMLElement>(`button[aria-label="${label}"]`)).filter(live);
    const others = Array.from(document.querySelectorAll<HTMLElement>("button, a[href], input, select, textarea, [role='button'], [role='switch']")).filter(
      // A sheet's scrim (a tab-less Close button behind the panel) is not a control in the way of an (i).
      (el) => live(el) && el.getAttribute("aria-label") !== label && el.getAttribute("tabindex") !== "-1",
    );
    const out: string[] = [];
    for (const i of infos) {
      const a = i.getBoundingClientRect();
      if (a.left < 0 || a.right > vw) out.push(`(i) at ${Math.round(a.left)}–${Math.round(a.right)} leaves the ${vw}px screen`);
      for (const o of others) {
        if (o.contains(i) || i.contains(o)) continue;
        const b = o.getBoundingClientRect();
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 1 && h > 1) out.push(`(i) at ${Math.round(a.left)},${Math.round(a.top)} overlaps <${o.tagName.toLowerCase()}> "${(o.getAttribute("aria-label") || o.textContent || "").trim().slice(0, 30)}"`);
      }
    }
    return out;
  }, es["info.more"]);
}

for (const width of [320, 375]) {
  test.describe(`(i) chips at ${width} px`, () => {
    test.use({ viewport: { width, height: 812 }, hasTouch: true });

    async function seedBrew(page: Page, returning: boolean) {
      await page.addInitScript((back) => {
        localStorage.setItem("kaffe.mode", "brew");
        localStorage.setItem("kaffe.locale", "es");
        localStorage.setItem("kaffe.brew.peeked", "1");
        if (back) {
          localStorage.setItem("kaffe.brew.bag.v1", JSON.stringify({ roastStyle: "light", process: "washed", flavors: [], originId: "ethiopia" }));
        }
      }, returning);
    }
    const head = (page: Page, name: string) => page.getByRole("heading", { name }).getByRole("button");

    test("returning user: the Coffee, Grind, Cup and Kitchen sheets", async ({ page }) => {
      await seedBrew(page, true);
      await page.goto("/");
      expect(await infoProblems(page), "all closed").toEqual([]);
      for (const id of ["coffee", "grind", "cup", "kitchen"] as const) {
        await page.getByTestId(`tile-${id}`).click();
        await expect(page.getByRole("dialog")).toBeVisible();
        await page.waitForTimeout(400);
        expect(await infoProblems(page), id).toEqual([]);
        await page.keyboard.press("Escape");
        await expect(page.getByRole("dialog")).toHaveCount(0);
      }
    });

    test("first run: six tiles, no accordion", async ({ page }) => {
      await seedBrew(page, false);
      await page.goto("/");
      await expect(page.getByTestId("brew-stats").getByRole("button")).toHaveCount(6);
      await expect(page.locator("[aria-expanded]").filter({ hasText: es["brew.yourCoffee"] })).toHaveCount(0);
      await page.waitForTimeout(350);
      expect(await infoProblems(page)).toEqual([]);
    });

    test("brew sheets", async ({ page }) => {
      await seedBrew(page, true);
      await page.goto("/");
      await page.getByTestId("tile-kitchen").click();
      const kitchen = page.getByRole("dialog", { name: es["brew.kitchenSetup"] });
      await expect(kitchen).toBeVisible();
      await page.waitForTimeout(350);
      // Water: the picker first, then the recipe sheet it leads to.
      await kitchen.getByRole("button", { name: `${es["brew.waterProfile"]} ${es["water.unknown"]}`, exact: true }).click();
      await expect(page.getByRole("dialog", { name: es["brew.water"] })).toBeVisible();
      expect(await infoProblems(page), "water picker").toEqual([]);
      await page.getByRole("radio", { name: es["water.preset.raoPerger"] }).click();
      await expect(page.getByRole("dialog", { name: es["water.title"] })).toBeVisible();
      await page.waitForTimeout(400);
      expect(await infoProblems(page), "water recipe").toEqual([]);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: es["water.title"] })).toHaveCount(0);
      // Grinder list.
      await kitchen.getByRole("button", { name: es["grinders.none"], exact: true }).click();
      await expect(page.getByRole("dialog", { name: es["grinders.label"] })).toBeVisible();
      await page.waitForTimeout(400);
      expect(await infoProblems(page), "grinders").toEqual([]);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog", { name: es["grinders.label"] })).toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
      // Rate sheet (offered after a brew: one is pending).
      await page.evaluate(() => localStorage.setItem("kaffe.brew.rate", JSON.stringify({ at: new Date().toISOString() })));
      await page.reload();
      await page.getByRole("button", { name: /Calificar/ }).first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page.waitForTimeout(400);
      expect(await infoProblems(page), "rate").toEqual([]);
    });
  });
}
