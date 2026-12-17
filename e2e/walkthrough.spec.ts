import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { countPattern, openRecipes, pickBrewer } from "./brewNav";

/**
 * Walkthrough at phone widths: every main screen, and every popover a collapsed button opens on it. Catches the bugs
 * reported from phones: content running off the side of the screen, and floating notes or menus that stay open.
 */

const WIDTHS = [320, 375];
const bar_title = (page: Page) => page.getByTestId("brew-start-bar");

async function seed(page: Page, mode: "brew" | "roast") {
  await page.addInitScript((m) => {
    localStorage.setItem("kaffe.mode", m);
    localStorage.setItem("kaffe.locale", "es");
  }, mode);
}

/** Visible elements that stick out of the screen sideways (content of horizontal scrollers and clipped boxes excepted). */
async function offscreen(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const w = document.documentElement.clientWidth;
    const out: string[] = [];
    const clipped = (el: Element) => {
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        const st = getComputedStyle(p);
        if (st.overflowX !== "visible") {
          const r = p.getBoundingClientRect();
          // A scroller or clipping box that itself fits on screen: what is inside it is reachable or hidden by design.
          if (r.left >= -1 && r.right <= w + 1) return true;
        }
      }
      return false;
    };
    for (const el of Array.from(document.body.querySelectorAll("*"))) {
      const st = getComputedStyle(el);
      if (st.visibility === "hidden" || st.display === "none" || el.closest("[aria-hidden='true'], .sr-only")) continue;
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) continue;
      if (r.right <= w + 1 && r.left >= -1) continue;
      if (clipped(el)) continue;
      const text = (el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 50);
      out.push(`<${el.tagName.toLowerCase()}> ${Math.round(r.left)}–${Math.round(r.right)} of ${w}: ${text}`);
    }
    // Report the innermost offenders only: a parent sticking out because its child does is the same bug.
    return out.filter((line, i) => !out.slice(i + 1).some((other) => other.endsWith(line.split(": ").slice(1).join(": ")) && other !== line)).slice(0, 10);
  });
}

/**
 * Open every collapsed button on the screen, one at a time. When it opens a floating panel (fixed or absolute), the
 * panel must fit on the screen and close again on a tap elsewhere. Inline disclosures (accordions) may stay open.
 */
async function checkPopovers(page: Page, where: string) {
  const width = page.viewportSize()!.width;
  // Tag the collapsed buttons first: the set changes as they open and close.
  const count = await page.evaluate(() => {
    let n = 0;
    document.querySelectorAll<HTMLElement>("[data-wt-btn]").forEach((b) => delete b.dataset.wtBtn);
    for (const b of Array.from(document.querySelectorAll<HTMLElement>('button[aria-expanded="false"]'))) {
      const r = b.getBoundingClientRect();
      if (r.width && r.height) b.dataset.wtBtn = String(n++);
    }
    return n;
  });
  const modals = await page.locator('[aria-modal="true"]').count();
  for (let i = 0; i < count; i++) {
    const btn = page.locator(`[data-wt-btn="${i}"]`);
    // A button opened a dialog over the screen: close it before going on.
    if ((await page.locator('[aria-modal="true"]').count()) > modals) {
      await page.keyboard.press("Escape");
      await page.waitForFunction((n) => document.querySelectorAll('[aria-modal="true"]').length <= n, modals, { timeout: 2000 }).catch(() => {});
    }
    if (!(await btn.isVisible()) || !(await tappable(page, i))) continue;
    const name = ((await btn.getAttribute("aria-label")) || (await btn.textContent()) || "").trim().slice(0, 40);
    await floating(page, true); // mark what floats already (bars, buttons)
    await btn.click();
    const after = await floating(page);
    if (after.length === 0) {
      // Inline disclosure: close it again so the next buttons are where they were.
      await page.waitForTimeout(350);
      if ((await page.locator('[aria-modal="true"]').count()) > modals) await page.keyboard.press("Escape");
      else if ((await btn.getAttribute("aria-expanded")) === "true") await btn.click();
      continue;
    }
    for (const f of after) {
      expect.soft(f.left, `${where} › "${name}": popover left edge`).toBeGreaterThanOrEqual(0);
      expect.soft(f.right, `${where} › "${name}": popover right edge`).toBeLessThanOrEqual(width);
    }
    await tapOutside(page, after.map((f) => f.key));
    const still = await floating(page);
    expect.soft(still.map((f) => f.key), `${where} › "${name}": closes on a tap elsewhere`).toEqual([]);
    if (still.length) await page.keyboard.press("Escape");
  }
}

/** The button is on screen and nothing covers its centre. */
async function tappable(page: Page, i: number): Promise<boolean> {
  await page.locator(`[data-wt-btn="${i}"]`).scrollIntoViewIfNeeded();
  return page.evaluate((i) => {
    const b = document.querySelector(`[data-wt-btn="${i}"]`);
    if (!b) return false;
    const r = b.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return !!hit && (hit === b || b.contains(hit));
  }, i);
}

/** Floating panels on screen now that were not marked before: fixed or absolute elements with some text. */
async function floating(page: Page, mark = false): Promise<{ key: string; left: number; right: number }[]> {
  return page.evaluate((mark) => {
    const out: { key: string; left: number; right: number }[] = [];
    for (const el of Array.from(document.body.querySelectorAll<HTMLElement>("*"))) {
      const st = getComputedStyle(el);
      if (st.position !== "fixed" && st.position !== "absolute") continue;
      // The phone mini-chart strip shows and hides with scrolling: a bar, not a popover.
      if (st.visibility === "hidden" || st.display === "none" || el.closest(".sr-only, [inert], [data-testid='studio-mini'], [data-testid='brew-start-bar'], [data-testid='plan-roast-now']")) continue;
      const r = el.getBoundingClientRect();
      const text = (el.innerText || "").trim().replace(/\s+/g, " ");
      // Panels hold readable text; icons, badges, backdrops and full-screen sheets are not popovers.
      if (r.width < 120 || r.height < 30 || text.length < 15) continue;
      if (r.width >= window.innerWidth - 1 && r.height >= window.innerHeight - 1) continue;
      if (mark) el.dataset.wtSeen = "1";
      if (el.dataset.wtSeen) continue;
      out.push({ key: text.slice(0, 40), left: Math.round(r.left), right: Math.round(r.right) });
    }
    return out;
  }, mark);
}

/** Tap a plain spot: a heading or paragraph outside the open panels (not a control). */
async function tapOutside(page: Page, panelKeys: string[]) {
  const point = await page.evaluate((keys) => {
    const inPanel = (el: Element) => {
      for (let p: Element | null = el; p; p = p.parentElement) {
        const st = getComputedStyle(p);
        if ((st.position === "fixed" || st.position === "absolute") && keys.some((k) => (p as HTMLElement).innerText?.trim().replace(/\s+/g, " ").startsWith(k))) return true;
      }
      return false;
    };
    for (const el of Array.from(document.querySelectorAll("h1, h2, h3, p, span"))) {
      const r = el.getBoundingClientRect();
      if (r.width < 20 || r.height < 8 || r.top < 0 || r.bottom > window.innerHeight) continue;
      const x = r.left + 4;
      const y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (!hit || hit.closest("button, a, input, select, textarea, label, [role=button]") || inPanel(hit)) continue;
      return { x, y };
    }
    return { x: 2, y: Math.round(window.innerHeight / 2) };
  }, panelKeys);
  await page.mouse.click(point.x, point.y);
}

for (const width of WIDTHS) {
  test.describe(`walkthrough at ${width} px`, () => {
    test.use({ viewport: { width, height: 740 }, hasTouch: true });
    // Every collapsed button on a screen is opened and closed in turn: slower than a smoke test.
    test.describe.configure({ timeout: 120_000 });

    test("brew screens", async ({ page }) => {
      await seed(page, "brew");
      await page.goto("/");
      expect.soft(await offscreen(page), "brew page").toEqual([]);
      await checkPopovers(page, "brew page");

      await pickBrewer(page, "V60");
      expect.soft(await offscreen(page), "brew page, V60").toEqual([]);

      await page.getByRole("button", { name: new RegExp(`^${es["brew.kitchen"]}`) }).click();
      await expect(page.getByRole("dialog", { name: es["brew.kitchenSetup"] })).toBeVisible();
      expect.soft(await offscreen(page), "kitchen sheet").toEqual([]);
      await page.getByRole("button", { name: new RegExp(`^${es["brew.waterProfile"]}`) }).click();
      if ((await page.getByRole("dialog", { name: es["water.title"] }).count()) === 0) {
        // A tap water is set: the picker sheet opens, and a recipe in it goes straight to its grams.
        await page.getByRole("radio", { name: /Rao/ }).click();
      }
      const water = page.getByRole("dialog", { name: es["water.title"] });
      await expect(water).toBeVisible();
      expect.soft(await offscreen(page), "water recipe").toEqual([]);
      await page.keyboard.press("Escape");
      await expect(water, "water recipe closes with Escape").toHaveCount(0);
      await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);

      await page.getByRole("button", { name: new RegExp(es["timer.start"]) }).first().click();
      await expect(page.getByTestId("timer-footer")).toBeVisible();
      expect.soft(await offscreen(page), "timer").toEqual([]);
      await page.getByRole("button", { name: es["timer.panelShow"] }).click();
      await page.getByRole("button", { name: es["timer.voice"], exact: true }).click();
      expect.soft(await offscreen(page), "timer, voice on").toEqual([]);
      await page.getByRole("button", { name: es["timer.large"] }).click();
      expect.soft(await offscreen(page), "timer, large type").toEqual([]);
      // Last: closing a popover with Escape may close the timer itself.
      await checkPopovers(page, "timer");
    });

    test("coach", async ({ page }) => {
      await seed(page, "brew");
      await page.goto("/");
      await page.getByTestId("coach-fab").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect.soft(await offscreen(page), "coach").toEqual([]);
      await checkPopovers(page, "coach");
    });

    test("roast screens", async ({ page }) => {
      await seed(page, "roast");
      await page.goto("/");
      expect.soft(await offscreen(page), "roast studio").toEqual([]);
      await checkPopovers(page, "roast studio");
      // The roast workspace: Plan is the first screen; the mode bar switches Live and Review, the mode bar opens the Library.
      for (const nav of ["nav.roastMode", "nav.review"] as const) {
        await page.getByTestId("mode-bar").getByRole("tab", { name: es[nav] }).click();
        expect.soft(await offscreen(page), es[nav]).toEqual([]);
        await checkPopovers(page, es[nav]);
      }
      await page.getByTestId("mode-bar").getByRole("tab", { name: es["nav.library"], exact: true }).click();
      expect.soft(await offscreen(page), es["nav.library"]).toEqual([]);
    });

    test("app menu", async ({ page }) => {
      await seed(page, "brew");
      await page.goto("/");
      await page.getByRole("button", { name: es["menu.label"], exact: true }).first().click();
      await expect(page.getByRole("menu")).toBeVisible();
      expect.soft(await offscreen(page), "menu open").toEqual([]);
      await page.mouse.click(4, 400);
      await expect(page.getByRole("menu")).toHaveCount(0);
    });
  });
}

/**
 * Brew page phases ("checkout"): a returning user sees Start and the whole recipe card on the first screen with the
 * Coffee / Kitchen / Cup phases closed; a first run starts on Coffee and walks through with Next.
 */
const PHASE_SCREENS: { width: number; height: number; locale: "es" | "en" }[] = [
  { width: 320, height: 812, locale: "es" },
  { width: 375, height: 812, locale: "es" },
  { width: 375, height: 812, locale: "en" },
  { width: 320, height: 812, locale: "en" },
];

for (const { width, height, locale } of PHASE_SCREENS) {
  test.describe(`brew phases at ${width} px, ${locale}`, () => {
    test.use({ viewport: { width, height }, hasTouch: true });
    const msg = locale === "es" ? es : en;

    async function seedBrew(page: Page, returning: boolean, withMine = false) {
      await page.addInitScript(
        ([lang, back, mineRecipe]) => {
          localStorage.setItem("kaffe.mode", "brew");
          localStorage.setItem("kaffe.locale", lang);
          if (back) {
            localStorage.setItem(
              "kaffe.brew.bag.v1",
              JSON.stringify({ roastStyle: "light", process: "washed", flavors: [], originId: "ethiopia" }),
            );
          }
          if (mineRecipe) {
            const now = new Date().toISOString();
            localStorage.setItem(
              "kaffe.brew.mine.v1",
              JSON.stringify([
                {
                  id: "u1", name: "Zeta Test Brew", method: "v60", flavor: "Sweet", mechanic: "Two pours", origin: "Me",
                  coffeeG: 15, ratioN: 16, wantedC: 96, timeS: 180, grind: "medium",
                  steps: [
                    { at: "0:00", title: "Zeta bloom", detail: "Pour 45 g" },
                    { at: "0:45", title: "Zeta main pour", detail: "To 240 g" },
                  ],
                  createdAt: now, updatedAt: now,
                },
              ]),
            );
          }
        },
        [locale, returning, withMine] as const,
      );
    }

    test("returning user: Start and the top of the recipe card are in the first screen", async ({ page }) => {
      await seedBrew(page, true);
      await page.goto("/");
      // Six tiles (Brewer, Coffee, Cup, Kitchen, Grind, Timer) open sheets: no accordion, no panels.
      await expect(page.getByTestId("brew-stats").getByRole("button")).toHaveCount(6);
      await expect(page.getByRole("heading", { name: msg["brew.kitchen"] })).toHaveCount(0);
      await expect(page.getByRole("heading", { name: msg["brew.cup"] })).toHaveCount(0);
      // The banner carries Start; the sticky bar only shows once the banner has scrolled away.
      const start = page.getByTestId("brew-hero-start");
      await expect(start).toBeVisible();
      const s = (await start.boundingBox())!;
      expect(s.y + s.height, "Start inside the first screen").toBeLessThanOrEqual(height);
      await expect(page.getByTestId("brew-start-bar")).toBeHidden();
      // The numbers (ratio .. grind) sit in the first screen, above the bottom row.
      const stats = (await page.getByTestId("brew-stats").boundingBox())!;
      const tabsTop = (await page.getByTestId("coach-fab").boundingBox())!.y;
      console.log(`phases ${width}x${height} ${locale}: stats bottom ${Math.round(stats.y + stats.height)}, bottom row top ${Math.round(tabsTop)}`);
      expect(stats.y + stats.height, "numbers above the bottom row").toBeLessThanOrEqual(tabsTop + 1);
      await page.mouse.wheel(0, 700);
      await expect(page.getByTestId("brew-start-bar")).toBeVisible();
    });

    if (width === 375) {
      test("a built-in recipe can be duplicated into My recipes", async ({ page }) => {
        await seedBrew(page, true);
        await page.goto("/");
        const tab = page.getByRole("tablist", { name: msg["common.recipe"] }).getByRole("tab").nth(2);
        await tab.click();
        const name = ((await tab.innerText()) || "").replace(/[★\n]/g, "").replace(msg["brew.forYourCoffee"], "").trim();
        await page.getByRole("button", { name: msg["brew.duplicate"] }).click();
        const dialog = page.getByRole("dialog");
        await expect(dialog).toBeVisible();
        await dialog.getByRole("button", { name: msg["common.create"], exact: true }).click();
        await expect(dialog).toHaveCount(0);
        await page.getByRole("button", { name: msg["brew.seeAll"] }).click();
        const mineGroup = page.locator("#recipe-grid > div").filter({ hasText: msg["brew.mine"] });
        await expect(mineGroup.locator("[data-recipe-card]")).toHaveCount(1);
        expect(name.length).toBeGreaterThan(0);
      });
    }

    test("recipe chips switch the card and the sticky label", async ({ page }) => {
      await seedBrew(page, true);
      await page.goto("/");
      const tabs = page.getByRole("tablist", { name: msg["common.recipe"] }).getByRole("tab");
      expect(await tabs.count()).toBeGreaterThan(2);
      await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
      const names = (await tabs.allInnerTexts()).map((n) => n.replace(msg["brew.forYourCoffee"], "").replace(/[★\n]/g, "").trim());
      const bar = page.getByTestId("brew-start-bar");
      await tabs.nth(2).click();
      await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
      await expect(bar).toContainText(names[2]);
      // Arrow keys move between tabs.
      await page.keyboard.press("ArrowRight");
      await expect(tabs.nth(3)).toHaveAttribute("aria-selected", "true");
      await expect(bar).toContainText(names[3]);
      // The card is not a swipe target: there is no horizontal scroller around it.
      const hscroll = await page.getByRole("tabpanel").evaluate((el) => {
        for (let n: HTMLElement | null = el; n && n !== document.body; n = n.parentElement) {
          if (getComputedStyle(n).overflowX === "auto" || getComputedStyle(n).overflowX === "scroll") return true;
        }
        return false;
      });
      expect(hscroll).toBe(false);
    });

    test("my recipes live in the picker: chip, grid, edit on the card, no block below", async ({ page }) => {
      await seedBrew(page, true, true);
      await page.goto("/");
      await expect(page.getByRole("heading", { name: msg["brew.mine"] })).toHaveCount(0);
      const chip = page.getByRole("tab", { name: /Zeta Test Brew/ });
      await expect(chip).toBeVisible();
      await page.getByRole("button", { name: msg["brew.seeAll"] }).click();
      const panel = page.locator("#recipe-grid");
      await expect(panel.getByRole("button", { name: /Zeta Test Brew/ })).toBeVisible();
      await expect(panel.locator("[data-new-recipe]")).toBeVisible();
      await page.keyboard.press("Escape");
      await chip.click();
      await expect(page.getByTestId("brew-start-bar")).toContainText("Zeta Test Brew");
      const card = page.getByRole("tabpanel");
      await expect(card.getByText("Zeta bloom")).toBeVisible();
      await expect(page.getByRole("button", { name: msg["common.edit"] })).toBeVisible();
      await page.getByRole("button", { name: msg["common.edit"] }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
    });

    test("style switch is visible in the banner and changes the steps", async ({ page }) => {
      await seedBrew(page, true);
      await page.goto("/");
      const group = page.getByRole("radiogroup", { name: msg["brew.style.label"] });
      await expect(group).toBeVisible();
      const steps = () => page.getByRole("tabpanel").evaluate((el) => el.children[0].children[1].textContent ?? "");
      const before = await steps();
      await group.getByRole("radio", { name: msg["brew.style.everyday"] }).click();
      await page.waitForTimeout(500);
      expect(await steps(), "the steps change with the style").not.toEqual(before);
    });
    test("the Coffee tile opens its sheet with the bag's fields, and Done closes it", async ({ page }) => {
      await seedBrew(page, false);
      await page.goto("/");
      const tile = page.getByTestId("tile-coffee");
      await tile.click();
      const sheet = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: msg["brew.coffee"], exact: true }) });
      await expect(sheet).toBeVisible();
      for (const key of ["studio.origin", "studio.variety", "studio.process", "brew.farmM", "brew.iWant"] as const) {
        await expect(sheet.getByText(msg[key], { exact: true }).first(), key).toBeVisible();
      }
      await expect(sheet.getByRole("button", { name: new RegExp(`^${msg["coffees.tab"]}`) })).toBeVisible();
      await sheet.getByRole("button", { name: msg["brew.phase.done"], exact: true }).click();
      await expect(sheet).toHaveCount(0);
      await expect(tile).toBeFocused();
    });

    test("see-all grid lists every recipe and picks without scrolling across", async ({ page }) => {
      await seedBrew(page, true);
      await page.goto("/");
      const tabs = page.getByRole("tablist", { name: msg["common.recipe"] }).getByRole("tab");
      const total = await tabs.count();
      const toggle = page.getByRole("button", { name: msg["brew.seeAll"] });
      await page.evaluate(() => {
        (window as unknown as { __long: number[] }).__long = [];
        new PerformanceObserver((l) => l.getEntries().forEach((e) => (window as unknown as { __long: number[] }).__long.push(e.duration))).observe({ entryTypes: ["longtask"] });
      });
      await toggle.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "true");
      const panel = page.locator("#recipe-grid");
      await expect(panel).toBeVisible();
      await page.waitForTimeout(300);
      const cards = panel.locator("[data-recipe-card]");
      expect(await cards.count(), "every recipe is listed").toBe(total);
      const box = (await panel.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(width);
      expect(box.y + box.height).toBeLessThanOrEqual(height);
      // Escape closes without a change.
      await page.keyboard.press("Escape");
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
      // Pick the last one.
      await toggle.click();
      await page.waitForTimeout(250);
      const last = cards.last();
      const lastName = ((await last.locator("span").first().innerText()) ?? "").trim();
      await last.scrollIntoViewIfNeeded();
      await last.click();
      await expect(toggle).toHaveAttribute("aria-expanded", "false");
      await expect(tabs.nth(total - 1)).toHaveAttribute("aria-selected", "true", { timeout: 3000 });
      await expect(page.getByTestId("brew-start-bar")).toContainText(lastName);
      const long = await page.evaluate(() => (window as unknown as { __long: number[] }).__long);
      console.log(`grid pick ${width}px ${locale}: long tasks over 50 ms: ${long.filter((d) => d > 50).length} (${long.map((d) => Math.round(d)).join(", ") || "none"})`);
    });
  });
}

for (const [dw, dh] of [
  [1440, 900],
  [1280, 800],
  [1100, 800],
  [1024, 768],
] as const) {
  test.describe(`brew page at ${dw} x ${dh}`, () => {
    test.use({ viewport: { width: dw, height: dh } });

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        localStorage.setItem("kaffe.mode", "brew");
        localStorage.setItem("kaffe.locale", "en");
        localStorage.setItem(
          "kaffe.brew.bag.v1",
          JSON.stringify({ roastStyle: "light", process: "washed", flavors: [], originId: "ethiopia" }),
        );
        const now = new Date().toISOString();
        localStorage.setItem(
          "kaffe.brew.mine.v1",
          JSON.stringify([
            {
              id: "u1", name: "Zeta Test Brew", method: "v60", flavor: "Sweet", mechanic: "Two pours", origin: "Me",
              coffeeG: 15, ratioN: 16, wantedC: 96, timeS: 180, grind: "medium",
              steps: [{ at: "0:00", title: "Zeta bloom", detail: "Pour 45 g" }],
              createdAt: now, updatedAt: now,
            },
          ]),
        );
      });
      await page.goto("/");
    });

    // Recipes: a side sheet behind the banner's "N recipes ▾" pill (aria-pressed rows); it closes when a row is picked.
    const rows = (page: Page) =>
      page.getByRole("navigation", { name: en["common.recipe"] }).locator("button[aria-pressed]");
    const openList = async (page: Page) => {
      await openRecipes(page);
    };
    const closeList = async (page: Page) => {
      if (await page.getByRole("dialog").count()) await page.keyboard.press("Escape");
      await expect(page.getByRole("dialog")).toHaveCount(0);
    };

    test("dashboard: rail, banner with Start, the six cards and Steps", async ({ page }) => {
      // The rail replaces the top header; nothing overflows sideways.
      await expect(page.getByTestId("app-rail")).toBeVisible();
      await expect(page.locator("header:not([data-testid='app-rail'])")).toBeHidden();
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      // The banner and its Start button are in the first screen.
      const banner = page.getByTestId("brew-banner");
      await expect(banner).toBeVisible();
      await expect(banner.getByRole("heading", { level: 1 })).toBeVisible();
      const bb = (await banner.boundingBox())!;
      expect(bb.y + bb.height).toBeLessThanOrEqual(dh);
      const start = banner.getByRole("button", { name: new RegExp(en["timer.start"]) });
      const s = (await start.boundingBox())!;
      expect(s.y + s.height).toBeLessThanOrEqual(dh);
      await expect(page.getByTestId("brew-start-bar")).toBeHidden();
      // Six cards: Brewer, Coffee, Cup (with its rows), Water, Grind, Timer; no collapsible Kitchen or Cup.
      await expect(page.getByTestId("brewer-card")).toHaveAttribute("data-brewer", "V60");
      for (const key of ["brew.brewer", "brew.coffee", "brew.cup", "common.water", "dial.title", "brew.timer"] as const) {
        await expect(page.getByTestId("brew-cards").getByRole("heading", { name: en[key], exact: true }), key).toBeVisible();
      }
      await expect(page.getByText(en["brew.dose"], { exact: true })).toBeVisible();
      await expect(page.getByText(en["brew.brewerSize"], { exact: true })).toBeVisible();
      await expect(page.getByRole("button", { name: new RegExp(`^${en["brew.waterProfile"]}`) })).toBeVisible();
      await expect(page.getByRole("button", { name: new RegExp(`^${en["brew.kitchen"]}`) })).toHaveCount(0);
      await expect(page.getByTestId("brew-cards").getByText(en["brew.thisBag"], { exact: true })).toBeVisible();
      // The right column of Recipes / My coffees / month is gone: Recipes open from the banner's pill.
      await expect(page.getByRole("navigation", { name: en["common.recipe"] })).toHaveCount(0);
      await expect(page.getByRole("button", { name: countPattern(en["brew.recipesPill"]) })).toBeVisible();
      const panel = page.locator("#recipe-panel");
      await expect(panel).toBeVisible();
      const first = (await panel.locator("p[title]").first().boundingBox())!;
      expect(first.y + first.height, "first step detail inside the first screen").toBeLessThanOrEqual(dh);
      // Steps are open: no per-row toggle, details visible without a click.
      await expect(panel.locator("[aria-expanded]")).toHaveCount(0);
      await expect(page.getByRole("button", { name: en["brew.brewerMore"] })).toHaveCount(0);
    });

    test("recipes are an open list; a row picks the recipe", async ({ page }) => {
      await page.getByRole("radiogroup", { name: en["brew.style.label"] }).getByRole("radio", { name: en["brew.style.tuned"] }).click();
      await openList(page);
      const list = rows(page);
      await expect(list.first()).toBeVisible();
      expect(await list.count()).toBeGreaterThan(4);
      await expect(page.getByRole("tablist", { name: en["common.recipe"] })).toHaveCount(0);
      await expect(page.getByRole("button", { name: /^See all/ })).toHaveCount(0);
      // Every row is reachable inside the list (it scrolls), and one click updates the card.
      const last = list.nth((await list.count()) - 1);
      await last.scrollIntoViewIfNeeded();
      const before = await page.locator("#recipe-panel").innerText();
      const target = list.filter({ hasText: "Zeta Test Brew" });
      await target.click();
      await closeList(page);
      await openList(page);
      await expect(target).toHaveAttribute("aria-pressed", "true");
      await closeList(page);
      expect(await page.locator("#recipe-panel").innerText()).not.toEqual(before);
      await expect(page.locator("#recipe-panel")).toContainText("Zeta bloom");
    });

    test("picking the standard recipe in Tuned leaves the switch on Tuned", async ({ page }) => {
      const style = page.getByRole("radiogroup", { name: en["brew.style.label"] });
      await style.getByRole("radio", { name: en["brew.style.tuned"] }).click();
      await openList(page);
      const list = rows(page);
      await expect(list.first()).toBeVisible();
      const before = await list.count();
      await list.filter({ hasText: /^(★ )?Standard/ }).first().click();
      await closeList(page);
      await expect(style.getByRole("radio", { name: en["brew.style.tuned"] })).toHaveAttribute("aria-checked", "true");
      await openList(page);
      expect(await list.count()).toBe(before);
      await closeList(page);
    });

    test("Everyday keeps one standard recipe plus your own; Tuned has more", async ({ page }) => {
      const style = page.getByRole("radiogroup", { name: en["brew.style.label"] });
      const list = rows(page);
      const nonOwn = async () => (await list.count()) - (await list.filter({ hasText: "Zeta Test Brew" }).count());
      await style.getByRole("radio", { name: en["brew.style.tuned"] }).click();
      await openList(page);
      await expect(list.first()).toBeVisible();
      expect(await nonOwn()).toBeGreaterThan(1);
      await closeList(page);
      await style.getByRole("radio", { name: en["brew.style.everyday"] }).click();
      await openList(page);
      await expect(async () => expect(await nonOwn()).toBe(1)).toPass();
      await closeList(page);
    });
  });
}
