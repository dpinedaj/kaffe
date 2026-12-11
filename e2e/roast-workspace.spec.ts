import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.KAFFE_SHOTS ?? "test-results/shots";

async function open(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("kaffe.mode", "roast");
    localStorage.setItem("kaffe.locale", "en");
  });
  await page.goto("/");
  await expect(page.getByTestId("studio-stats")).toBeVisible();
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
  if (phone) await page.getByRole("button", { name: /^Boost zones/ }).click();
  else await page.getByRole("button", { name: "Zones", exact: true }).click();
  const recommend = page.getByRole("switch").filter({ has: page.locator("xpath=self::*") }).first();
  if ((await recommend.getAttribute("aria-checked")) === "true") await recommend.click();
  await page.getByRole("button", { name: "+ Add" }).first().click();
  await page.getByRole("button", { name: "Drying stall" }).first().click();
  await expect(page.getByTestId("zone-band").first()).toBeAttached();
}

for (const vp of [
  { width: 1440, height: 900 },
  { width: 820, height: 1000 },
  { width: 375, height: 812 },
]) {
  test.describe(`workspace ${vp.width}`, () => {
    test.use({ viewport: vp });
    const phone = vp.width < 1024;
    const bottomBar = vp.width < 768;

    test("mode bar on md+, bottom bar only on phones", async ({ page }) => {
      await open(page);
      const bottom = page.locator("nav").filter({ hasText: "Plan" }).filter({ hasText: "Library" });
      if (bottomBar) await expect(bottom).toBeVisible();
      else {
        await expect(bottom).toBeHidden();
        await expect(page.getByTestId("mode-bar")).toBeVisible();
      }
      const over = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(over).toBeLessThanOrEqual(0);
    });

    test("plan: short text and zones", async ({ page }) => {
      await open(page);
      if (!phone) {
        for (const tab of ["Parameters", "Flavor", "Zones", "Result"]) {
          await page.getByRole("button", { name: tab, exact: true }).click();
          expect(await longTexts(page), tab).toEqual([]);
        }
      } else {
        for (const name of [/^Bean info/, /^Roast/, /^Flavor/, /^Boost zones/, /^Result/]) {
          await page.getByRole("button", { name }).first().click();
          expect(await longTexts(page), String(name)).toEqual([]);
        }
      }
      await addZone(page, phone);
      const rect = page.locator("[data-testid=zone-band] rect").first();
      const box = (await rect.boundingBox())!;
      expect(box.height).toBeGreaterThan(phone ? 60 : 100);
      await expect(page.getByTestId("zone-chip").first()).toBeVisible();
      await page.screenshot({ path: `${SHOTS}/studio-zones-${vp.width}.png` });
    });

    test("review: examples load and short text holds", async ({ page }) => {
      await open(page);
      if (bottomBar) await page.locator("nav").filter({ hasText: "Library" }).getByRole("button", { name: "Review", exact: true }).click();
      else await page.getByTestId("mode-bar").getByRole("tab", { name: "Review" }).click();
      await page.getByRole("button", { name: /example/i }).first().click();
      await expect(page.locator("svg[role=img]:visible").first()).toBeVisible();
      expect(await longTexts(page)).toEqual([]);
      const strip = page.getByTestId("studio-stats");
      await expect(strip).toBeVisible();
      const svg = (await page.locator("svg[role=img]:visible").first().boundingBox())!;
      if (!phone) expect(svg.y + svg.height).toBeLessThanOrEqual(vp.height);
      if (vp.width !== 820) await page.screenshot({ path: `${SHOTS}/review-${vp.width}.png` });
    });

    test("plan screenshot", async ({ page }) => {
      await open(page);
      if (vp.width !== 820) await page.screenshot({ path: `${SHOTS}/plan-${vp.width}.png` });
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
      if (lg) await page.getByTestId("mode-bar").getByRole("tab", { name }).click();
      else {
        const label = name === "Roast" ? "Roast" : name;
        await page.locator("nav").filter({ hasText: "Library" }).getByRole("button", { name: label, exact: true }).click();
      }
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
        if (lg) {
          expect(now.stage).toEqual(before.stage);
        }
        expect(now.strip![3]).toBe(before.strip![3]);
        expect(await page.evaluate(() => (document.querySelector("[data-testid=chart-stage]") as HTMLElement).dataset.mark)).toBe("1");
      }
      if (planY > 0) expect(Math.abs((await page.evaluate(() => window.scrollY)) - planY)).toBeLessThanOrEqual(2);
      expect(await page.evaluate(() => (window as unknown as { __cls: number }).__cls)).toBeLessThan(0.02);
    });

    test("library is a layer: stage stays, panel slides in, Escape closes", async ({ page }) => {
      await open(page);
      await page.evaluate(() => {
        (document.querySelector("[data-testid=chart-stage]") as HTMLElement).dataset.mark = "1";
      });
      const before = await boxes(page);
      if (lg) await page.getByTestId("mode-bar").getByRole("button", { name: "Library" }).click();
      else await page.locator("nav").filter({ hasText: "Library" }).getByRole("button", { name: "Library", exact: true }).click();
      await page.waitForTimeout(350);
      const layer = page.getByTestId(lg ? "library-layer" : "library-sheet");
      await expect(layer).toBeVisible();
      const after = await boxes(page);
      if (lg) {
        expect(after.stage).toEqual(before.stage);
        const w = await page.getByTestId("library-layer").locator("> div").evaluate((n) => n.getBoundingClientRect().width);
        expect(Math.abs(w - 420)).toBeLessThanOrEqual(4);
      }
      await page.keyboard.press("Escape");
      await page.waitForTimeout(350);
      expect(await page.evaluate(() => (document.querySelector("[data-testid=chart-stage]") as HTMLElement).dataset.mark)).toBe("1");
      expect(await boxes(page)).toEqual(before);
    });
  });
}

/** Every Library action lands in the mode the spec names, with its profile loaded and the Library closed. */
test.describe("Library actions", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  const tab = (page: Page, name: string) => page.getByTestId("mode-bar").getByRole("tab", { name });
  const openLibrary = async (page: Page) => {
    await page.getByTestId("mode-bar").getByRole("button", { name: "Library" }).click();
    await expect(page.getByTestId("library-layer").locator("> div")).toHaveAttribute("aria-hidden", "false");
  };

  test("each action opens the right mode", async ({ page }) => {
    await open(page);
    const total = (await page.getByTestId("studio-stats").textContent()) ?? "";
    await page.getByRole("button", { name: "Save to library" }).first().click();
    await tab(page, "Review").click();
    await openLibrary(page);
    const layer = page.getByTestId("library-layer");
    const title = (await layer.locator("div.text-\\[16px\\]").first().innerText()).trim();

    // Edit in Plan: from Review, lands in Plan with the same profile numbers; the layer closes.
    await layer.getByRole("button", { name: "Edit in Plan" }).first().click();
    await expect(tab(page, "Plan")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("library-layer").locator("> div")).toHaveAttribute("aria-hidden", "true");
    await expect(page.getByTestId("studio-stats")).toHaveText(total);

    // Use as base (under More): Plan.
    await tab(page, "Review").click();
    await openLibrary(page);
    await layer.getByRole("button", { name: "More" }).first().click();
    await layer.getByRole("button", { name: "Use as base" }).first().click();
    await expect(tab(page, "Plan")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("studio-stats")).toHaveText(total);

    // Add to compare: Review, with the track loaded.
    await openLibrary(page);
    await layer.getByRole("button", { name: "Add to compare" }).first().click();
    await expect(tab(page, "Review")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("library-layer").locator("> div")).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator('[data-mode="review"]').getByText(title).first()).toBeVisible();

    // Roast this now: Roast mode.
    await openLibrary(page);
    await layer.getByRole("button", { name: "Roast this now" }).first().click();
    await expect(tab(page, "Roast")).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("library-layer").locator("> div")).toHaveAttribute("aria-hidden", "true");

    // Brew recipe: leaves the roast screens for Brew.
    await tab(page, "Plan").click();
    await openLibrary(page);
    await layer.getByRole("button", { name: "Brew recipe" }).first().click();
    await expect(page.getByTestId("mode-bar")).toBeHidden();
  });

  test("Review's Edit in Plan opens Plan", async ({ page }) => {
    await open(page);
    await tab(page, "Review").click();
    await page.locator('[data-mode="review"]').getByRole("button", { name: /Load examples|example/i }).first().click().catch(() => {});
    const edit = page.locator('[data-mode="review"]').getByRole("button", { name: "Edit in Plan" }).first();
    test.skip(!(await edit.isVisible().catch(() => false)), "needs an editable track");
    await edit.click();
    await expect(tab(page, "Plan")).toHaveAttribute("aria-selected", "true");
  });
});
