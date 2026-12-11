import { expect, test, type Page } from "@playwright/test";
import { es } from "../src/i18n/es";

/**
 * Walkthrough at phone widths: every main screen, and every popover a collapsed button opens on it. Catches the bugs
 * reported from phones: content running off the side of the screen, and floating notes or menus that stay open.
 */

const WIDTHS = [320, 375];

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
    if ((await page.locator('[aria-modal="true"]').count()) > modals) await page.keyboard.press("Escape");
    if (!(await btn.isVisible()) || !(await tappable(page, i))) continue;
    const name = ((await btn.getAttribute("aria-label")) || (await btn.textContent()) || "").trim().slice(0, 40);
    await floating(page, true); // mark what floats already (bars, buttons)
    await btn.click();
    const after = await floating(page);
    if (after.length === 0) {
      // Inline disclosure: close it again so the next buttons are where they were.
      if ((await btn.getAttribute("aria-expanded")) === "true") await btn.click();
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
      if (st.visibility === "hidden" || st.display === "none" || el.closest(".sr-only")) continue;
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

      await page.getByRole("button", { name: "V60", exact: true }).click();
      expect.soft(await offscreen(page), "brew page, V60").toEqual([]);

      await page.getByRole("button", { name: es["water.open"] }).first().click();
      const water = page.getByRole("dialog", { name: es["water.title"] });
      await expect(water).toBeVisible();
      expect.soft(await offscreen(page), "water recipe").toEqual([]);
      await page.keyboard.press("Escape");
      await expect(water, "water recipe closes with Escape").toHaveCount(0);

      await page.getByRole("button", { name: new RegExp(es["timer.start"]) }).first().click();
      await expect(page.getByTestId("timer-footer")).toBeVisible();
      expect.soft(await offscreen(page), "timer").toEqual([]);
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
      await page.getByRole("button", { name: es["coach.fabLabel"] }).first().click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect.soft(await offscreen(page), "coach").toEqual([]);
      await checkPopovers(page, "coach");
    });

    test("roast screens", async ({ page }) => {
      await seed(page, "roast");
      await page.goto("/");
      expect.soft(await offscreen(page), "roast studio").toEqual([]);
      await checkPopovers(page, "roast studio");
      for (const nav of ["nav.library", "nav.live", "nav.overlay"] as const) {
        await page.getByRole("button", { name: es[nav], exact: true }).first().click();
        expect.soft(await offscreen(page), es[nav]).toEqual([]);
        await checkPopovers(page, es[nav]);
      }
    });

    test("app menu", async ({ page }) => {
      await seed(page, "brew");
      await page.goto("/");
      await page.getByRole("button", { name: es["menu.label"] }).click();
      await expect(page.getByRole("menu")).toBeVisible();
      expect.soft(await offscreen(page), "menu open").toEqual([]);
      await page.mouse.click(4, 400);
      await expect(page.getByRole("menu")).toHaveCount(0);
    });
  });
}
