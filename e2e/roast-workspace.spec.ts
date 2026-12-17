import { expect, test, type Page } from "@playwright/test";
import { shot } from "./shots";
import { openMyCoffees } from "./brewNav";


async function open(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("kaffe.mode", "roast");
    localStorage.setItem("kaffe.locale", "en");
  });
  await page.goto("/");
  await expect(page.getByTestId("chart-stage")).toBeVisible();
}

/** Visible text nodes longer than `max` characters inside <main> (closed popovers and inert phases do not count). */
async function longTexts(page: Page, max = 120) {
  return page.evaluate((limit) => {
    const out: string[] = [];
    const walker = document.createTreeWalker(document.querySelector("main")!, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const text = (n.textContent ?? "").trim();
      const el = n.parentElement;
      if (text.length <= limit || !el || el.closest("textarea,input,.sr-only,[inert],[aria-hidden=true]")) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden") out.push(text.slice(0, 60));
    }
    return out;
  }, max);
}

async function addZone(page: Page, phone: boolean) {
  if (phone) await page.getByTestId("roast-tile-zones").click();
  else await page.getByRole("button", { name: /^Edit zones/ }).click();
  const dialog = page.getByRole("dialog");
  const recommend = dialog.getByRole("switch").first();
  if ((await recommend.getAttribute("aria-checked")) === "true") await recommend.click();
  await dialog.getByRole("button", { name: "+ Add" }).first().click();
  await dialog.getByRole("button", { name: "Drying stall" }).first().click();
  await expect(page.getByTestId("zone-band").first()).toBeAttached();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

/** The Brew entry of the app shell: the rail's tab on wide screens, the title menu's item below lg. */
const phoneTitle = (page: Page) => page.getByTestId("phone-header").getByRole("button", { name: "Switch section" });
const brewTab = (page: Page) =>
  page.viewportSize()!.width >= 1024 ? page.locator("header").getByRole("tab", { name: "Brew", exact: true }) : page.getByRole("menuitemradio", { name: "Brew", exact: true });
/** Go to Brew (opening the title menu first on phones). */
const goBrew = async (page: Page) => {
  if (page.viewportSize()!.width < 1024) await phoneTitle(page).click();
  await brewTab(page).click();
};
/** Brew is the screen in front. */
const expectBrew = async (page: Page) => {
  if (page.viewportSize()!.width >= 1024) await expect(brewTab(page)).toHaveAttribute("aria-selected", "true");
  else await expect(phoneTitle(page)).toContainText("Brew");
};

for (const vp of [
  { width: 1440, height: 900 },
  { width: 820, height: 1000 },
  { width: 375, height: 812 },
]) {
  test.describe(`workspace ${vp.width}`, () => {
    test.use({ viewport: vp });
    const phone = vp.width < 1024;

    test("mode bar (Plan, Live, Review, Library) and one bottom row below lg", async ({ page }) => {
      await open(page);
      await expect(page.getByTestId("mode-bar")).toBeVisible();
      await expect(page.getByTestId("mode-bar").getByRole("tab")).toHaveText([/Plan/, /Live/, /Review/, /Library/]);
      const fab = page.getByTestId("coach-fab");
      if (phone) {
        await expect(page.getByTestId("phone-tabs")).toHaveCount(0);
        await expect(fab).toBeVisible();
        const b = (await fab.boundingBox())!;
        expect(b.y + b.height, "the coach button floats above the bottom edge").toBeLessThan(vp.height);
        const act = (await page.getByTestId("plan-roast-now").boundingBox())!;
        expect(act.x + act.width, "the action leaves room for the coach button").toBeLessThanOrEqual(b.x);
      } else await expect(fab).toBeHidden();
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over).toBeLessThanOrEqual(0);
    });

    test("plan: short text and zones", async ({ page }) => {
      await open(page);
      expect(await longTexts(page), "plan").toEqual([]);
      await addZone(page, phone);
      const rect = page.locator("[data-testid=zone-band] rect").first();
      const box = (await rect.boundingBox())!;
      expect(box.height).toBeGreaterThan(phone ? 60 : 100);
      await expect(page.getByTestId("zone-chip").first()).toBeVisible();
      await shot(page, `studio-zones-${vp.width}`);
    });

    test("review: examples load and short text holds", async ({ page }) => {
      await open(page);
      await page.getByTestId("mode-bar").getByRole("tab", { name: "Review" }).click();
      await page.getByRole("button", { name: /example/i }).first().click();
      await expect(page.locator("svg[role=img]:visible").first()).toBeVisible();
      expect(await longTexts(page)).toEqual([]);
      const strip = page.getByTestId("studio-stats");
      await expect(strip).toBeVisible();
      const svg = (await page.locator("svg[role=img]:visible").first().boundingBox())!;
      if (!phone) expect(svg.y + svg.height).toBeLessThanOrEqual(vp.height);
      if (vp.width !== 820) await shot(page, `review-${vp.width}`);
    });

    test("plan screenshot", async ({ page }) => {
      await open(page);
      if (vp.width !== 820) await shot(page, `plan-${vp.width}`);
    });
  });
}

/** The frame never remounts or moves on a mode switch, and the Library is a layer over the left column only. */
for (const vp of [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
]) {
  test.describe(`frame stability ${vp.width}`, () => {
    test.use({ viewport: vp });
    const lg = vp.width >= 1024;

    async function switchTo(page: Page, name: "Plan" | "Roast" | "Review") {
      const label = name === "Roast" ? "Live" : name;
      // dispatch: the bar scrolls with the page, a real click would scroll to it first and lose the scroll position under test.
      await page.getByTestId("mode-bar").getByRole("tab", { name: label }).dispatchEvent("click");
      await page.waitForTimeout(350);
    }
    const boxes = (page: Page) =>
      page.evaluate(() => {
        const r = (sel: string) => {
          const b = document.querySelector(sel)?.getBoundingClientRect();
          return b ? [b.x, b.y, b.width, b.height].map(Math.round) : null;
        };
        return { stage: r("[data-testid=chart-stage]"), strip: r("[data-testid=studio-stats]") };
      });

    test("same stage node, no layout shift, scroll kept per mode, no loading state", async ({ page }) => {
      await open(page);
      await page.evaluate(() => {
        (window as unknown as { __cls: number }).__cls = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as { hadRecentInput: boolean; value: number }[])
            if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
        }).observe({ type: "layout-shift", buffered: false });
        (document.querySelector("[data-testid=chart-stage]") as HTMLElement).dataset.mark = "1";
      });
      const before = await boxes(page);
      await page.evaluate(() => window.scrollTo(0, 300));
      const planY = await page.evaluate(() => window.scrollY);
      for (const name of ["Review", "Roast", "Plan"] as const) {
        await switchTo(page, name);
        const now = await boxes(page);
        // Plan and Live share the card desk (same stage box); Review keeps the 420 px panel, so its stage is narrower.
        if (lg && name !== "Review") expect(now.stage).toEqual(before.stage);
        if (!lg) expect(now.strip![3]).toBe(before.strip![3]);
        expect(await page.evaluate(() => (document.querySelector("[data-testid=chart-stage]") as HTMLElement).dataset.mark)).toBe("1");
      }
      if (planY > 0) expect(Math.abs((await page.evaluate(() => window.scrollY)) - planY)).toBeLessThanOrEqual(2);
      // Phones: the chart comes first and each mode's chart has its own height, so what sits under it moves by design
      // (and the switch is dispatched, not a trusted click, so the shift is not excused as input-driven).
      // Review reshapes the frame by design (420 px panel); Plan and Live share the card desk and must not shift.
      if (lg) {
        await page.evaluate(() => ((window as unknown as { __cls: number }).__cls = 0));
        for (const name of ["Roast", "Plan"] as const) await switchTo(page, name);
        expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.02);
      }
    });

    if (!lg)
      test("phone: a real tap on the mode bar, no layout shift after it", async ({ page }) => {
        await open(page);
        await page.evaluate(() => {
          (window as unknown as { __cls: number }).__cls = 0;
          new PerformanceObserver((list) => {
            for (const e of list.getEntries() as unknown as { hadRecentInput: boolean; value: number }[])
              if (!e.hadRecentInput) (window as unknown as { __cls: number }).__cls += e.value;
          }).observe({ type: "layout-shift", buffered: false });
        });
        // The stats strip may sit higher or lower per mode (Plan's card carries the curve tools, Review's empty state
        // is short): a phone page is read top-down after the switch. What must not happen is a shift after the tap.
        for (const name of ["Review", "Live", "Plan"] as const) {
          await page.getByTestId("mode-bar").getByRole("tab", { name }).click();
          await page.waitForTimeout(900);
        }
        expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.02);
      });

    test("library is a layer: stage stays, panel slides in, Escape closes", async ({ page }) => {
      await open(page);
      await page.evaluate(() => {
        (document.querySelector("[data-testid=chart-stage]") as HTMLElement).dataset.mark = "1";
      });
      const before = await boxes(page);
      await page.getByTestId("mode-bar").getByRole("tab", { name: "Library" }).click();
      await page.waitForTimeout(350);
      const layer = page.getByTestId(lg ? "library-layer" : "library-sheet");
      await expect(layer).toBeVisible();
      const after = await boxes(page);
      if (lg) {
        expect(after.stage).toEqual(before.stage);
        // Over the card grid (the stage's neighbour column), not over the chart.
        const [w, right] = await page.getByTestId("library-layer").locator("> div").evaluate((n) => [n.getBoundingClientRect().width, n.getBoundingClientRect().right]);
        expect(w).toBeGreaterThan(420);
        expect(right).toBeLessThanOrEqual(after.stage![0]);
      }
      await page.keyboard.press("Escape");
      await page.waitForTimeout(350);
      expect(await page.evaluate(() => (document.querySelector("[data-testid=chart-stage]") as HTMLElement).dataset.mark)).toBe("1");
      expect(await boxes(page)).toEqual(before);
    });
  });
}

/** The Library picker: row actions per mode, the row menu, drill-in, green lots, the in-app deduction and My coffees. */
for (const vp of [
  { width: 1440, height: 900 },
  { width: 375, height: 812 },
]) {
  test.describe(`Library picker ${vp.width}`, () => {
    const lg = vp.width >= 1024;
    test.use({ viewport: vp, hasTouch: !lg });

    const modeTab = (page: Page, mode: string) => {
      // The Roast mode's tab reads "Live" ("Roast" is the Brew | Roast switch).
      const name = mode === "Roast" ? "Live" : mode;
      return page.getByTestId("mode-bar").getByRole("tab", { name });
    };
    const panel = (page: Page) => page.getByTestId(lg ? "library-layer" : "library-sheet");
    const closedMarker = (page: Page) => (lg ? page.getByTestId("library-layer").locator("> div") : page.getByTestId("library-sheet"));
    const openLibrary = async (page: Page) => {
      await page.getByTestId("mode-bar").getByRole("tab", { name: "Library" }).click();
      await expect(closedMarker(page)).toHaveAttribute("aria-hidden", "false");
    };
    const isMode = async (page: Page, name: string) => {
      if (lg) await expect(modeTab(page, name)).toHaveAttribute("aria-selected", "true");
      else await expect(page.getByTestId(name === "Roast" ? "roast-primary" : lg ? "roast-summary" : "studio-stats").first()).toBeVisible();
    };
    /** Save the default plan as a roast (done on a desktop viewport, then the real viewport is restored). */
    async function seed(page: Page) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await open(page);
      await page.getByRole("button", { name: "Save to library" }).first().click();
      await page.setViewportSize(vp);
      await page.reload();
      await expect(page.getByTestId("chart-stage")).toBeVisible();
    }
    const row = (page: Page) => panel(page).getByTestId("library-row").first();
    const openMenu = async (page: Page) => {
      const more = row(page).getByRole("button", { name: "More actions" });
      if ((await more.getAttribute("aria-expanded")) !== "true") await more.click();
    };

    test("row actions follow the mode and the menu holds the rest", async ({ page }) => {
      await seed(page);
      const sum = (page: Page) => page.getByTestId(page.viewportSize()!.width >= 1024 ? "roast-summary" : "studio-stats");
      const total = ((await sum(page).textContent()) ?? "").replace(/\s+/g, " ");

      // Plan: Open.
      await openLibrary(page);
      await row(page).getByRole("button", { name: "Open", exact: true }).click();
      await isMode(page, "Plan");
      await expect(closedMarker(page)).toHaveAttribute("aria-hidden", "true");
      await expect(sum(page)).toHaveText(total);

      // Review: Add to compare.
      await modeTab(page, "Review").click();
      await openLibrary(page);
      await row(page).getByRole("button", { name: "Add to compare", exact: true }).click();
      await isMode(page, "Review");
      await expect(closedMarker(page)).toHaveAttribute("aria-hidden", "true");

      // Roast: Roast this now.
      await modeTab(page, "Roast").click();
      await openLibrary(page);
      await row(page).getByRole("button", { name: "Roast this now", exact: true }).click();
      await isMode(page, "Roast");

      // Menu items from Review: Edit in Plan, Use as base.
      await modeTab(page, "Review").click();
      await openLibrary(page);
      await openMenu(page);
      await row(page).getByRole("button", { name: "Edit in Plan" }).click();
      await isMode(page, "Plan");
      await modeTab(page, "Review").click();
      await openLibrary(page);
      await openMenu(page);
      await row(page).getByRole("button", { name: "Use as base" }).click();
      await isMode(page, "Plan");

      // Download, rename, then brew.
      await openLibrary(page);
      await openMenu(page);
      const dl = page.waitForEvent("download");
      await row(page).getByRole("button", { name: "Download" }).click();
      expect((await dl).suggestedFilename()).toMatch(/\.kpro$/);
      // Rename happens in the row, not in a browser prompt.
      await row(page).getByRole("button", { name: "Rename" }).click();
      await row(page).getByRole("textbox", { name: "Rename profile" }).fill("Renamed roast");
      await row(page).getByRole("button", { name: "Save", exact: true }).click();
      await expect(row(page)).toContainText("Renamed roast");
      await row(page).getByRole("button", { name: "Brew recipe" }).click();
      await expectBrew(page);
    });

    test("delete asks first", async ({ page }) => {
      await seed(page);
      await openLibrary(page);
      await openMenu(page);
      // An in-row confirm, not a browser dialog: Cancel keeps it, Delete removes it.
      await row(page).getByRole("button", { name: "Delete" }).click();
      const ask = row(page).getByRole("group", { name: "Delete" });
      await ask.getByRole("button", { name: "Cancel" }).click();
      await expect(panel(page).getByTestId("library-row")).toHaveCount(1);
      await row(page).getByRole("button", { name: "Delete" }).click();
      await ask.getByRole("button", { name: "Delete" }).click();
      await expect(panel(page).getByTestId("library-row")).toHaveCount(0);
    });

    test("drill-in shows journal, colour and cupping, and back returns to the list", async ({ page }) => {
      await seed(page);
      await openLibrary(page);
      await row(page).getByRole("button", { name: /^Details:/ }).click();
      const detail = panel(page).getByTestId("library-detail");
      await expect(detail).toBeVisible();
      await expect(panel(page).getByTestId("library-row")).toHaveCount(0);
      await detail.getByRole("button", { name: "+ Notes" }).click();
      await detail.getByPlaceholder(/Cup, crack/).fill("Sweet, a bit grassy");
      await detail.getByPlaceholder(/Cup, crack/).blur();
      await expect(detail).toContainText("Roasted");
      await detail.getByRole("button", { name: /Back/ }).click();
      await expect(panel(page).getByTestId("library-row")).toHaveCount(1);
      await panel(page).getByPlaceholder("Search roasts").fill("zzz-none");
      await expect(panel(page).getByText("No roasts match.")).toBeVisible();
    });

    test("green lots: add, plan from lot, and the in-app deduction then My coffees", async ({ page }) => {
      await open(page);
      await openLibrary(page);
      await panel(page).getByRole("tab", { name: "Green lots" }).or(panel(page).getByRole("button", { name: "Green lots" })).first().click();
      await panel(page).getByRole("button", { name: "Add lot" }).click();
      await panel(page).getByLabel("Lot name").fill("Test lot");
      await panel(page).getByLabel("Weight bought (g)").fill("1000");
      await panel(page).getByLabel("Weight left (g)").fill("1000");
      await panel(page).getByRole("button", { name: "Save", exact: true }).click();
      await expect(panel(page)).toContainText("1000 g left of 1000 g");

      await panel(page).getByRole("button", { name: "Plan from lot" }).click();
      await isMode(page, "Plan");
      await page.getByRole("button", { name: "Save to library" }).first().click();
      const sheet = page.getByTestId("save-followup");
      await expect(sheet).toBeVisible();
      await sheet.getByLabel("Grams").fill("120");
      await sheet.getByRole("button", { name: "Deduct" }).click();
      await sheet.getByRole("button", { name: "Add to My coffees" }).click();
      await expect(sheet).toHaveCount(0);

      // A save opens the Library; the lot lost 120 g.
      await expect(closedMarker(page)).toHaveAttribute("aria-hidden", "false");
      await panel(page).getByRole("button", { name: "Green lots" }).or(panel(page).getByRole("tab", { name: "Green lots" })).first().click();
      await expect(panel(page)).toContainText("880 g left of 1000 g");

      // Brew shows it, tagged and dated. On phones the Library is full screen: close it first.
      if (!lg) await panel(page).getByRole("button", { name: "Close" }).click();
      await goBrew(page);
      const mine = await openMyCoffees(page);
      await expect(mine.getByText("Roasted by you").first()).toBeVisible();
      await shot(page, `my-coffees-${vp.width}`);
    });

    test("Add to My coffees from a row, then it reads In My coffees", async ({ page }) => {
      await seed(page);
      await openLibrary(page);
      await openMenu(page);
      await row(page).getByRole("button", { name: "Add to My coffees" }).click();
      await expect(row(page)).toContainText("In My coffees ✓");
      await row(page).getByRole("button", { name: "Open", exact: true }).last().click();
      // The roast is in My coffees: Open lands on Brew, on that list.
      await expectBrew(page);
      await expect(page.getByText("Roasted by you").first()).toBeVisible();
      await expect(page.getByText(/day|days since roast|No roast date/i).filter({ visible: true }).first()).toBeVisible();
    });
  });
}

/** KAF-93: on a wide screen the closed Library drawer must leave nothing on screen (it once sat half-visible in the left margin). */
test.describe("Library closed on a wide screen", () => {
  test.use({ viewport: { width: 1920, height: 958 } });
  test("Library then Plan leaves no drawer in the margin", async ({ page }) => {
    await open(page);
    await page.getByTestId("mode-bar").getByRole("tab", { name: "Library" }).click();
    await page.waitForTimeout(350);
    await page.getByTestId("mode-bar").getByRole("tab", { name: "Plan" }).click();
    await page.waitForTimeout(400);
    const drawer = page.getByTestId("library-layer").locator("> div");
    const shown = await drawer.evaluate((n) => {
      const r = n.getBoundingClientRect();
      return getComputedStyle(n).visibility !== "hidden" && r.right > 0 && r.width > 0;
    });
    expect(shown).toBe(false);
  });
});
