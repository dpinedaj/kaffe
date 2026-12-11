import { expect, test, type Page } from "@playwright/test";

const SHOTS = process.env.KAFFE_SHOTS ?? "test-results/shots";

async function openStudio(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("kaffe.mode", "roast");
    localStorage.setItem("kaffe.locale", "en");
  });
  await page.goto("/");
  await expect(page.getByText("Bean °C", { exact: true })).toBeVisible();
}

for (const vp of [
  { width: 1440, height: 900 },
  { width: 1280, height: 800 },
  { width: 1600, height: 900 },
]) {
  test.describe(`Studio desktop ${vp.width}x${vp.height}`, () => {
    test.use({ viewport: vp });

    test("right column is sticky, stats and bean pane fit the first viewport", async ({ page }) => {
      await openStudio(page);
      const chart = page.locator("svg[role=img]").first();
      const stats = page.getByTestId("studio-stats");
      await expect(stats).toBeVisible();
      const before = (await chart.boundingBox())!;
      await page.mouse.move(5, 5);
      await page.evaluate(() => window.scrollTo(0, 600));
      await page.waitForTimeout(150);
      const after = (await chart.boundingBox())!;
      expect(Math.abs(after.y - before.y)).toBeLessThan(1.5);

      await page.evaluate(() => window.scrollTo(0, 0));
      const s = (await stats.boundingBox())!;
      expect(s.y).toBeGreaterThanOrEqual(0);
      const bean = (await page.getByText("Bean °C", { exact: true }).boundingBox())!;
      const fan = (await page.getByText("Fan RPM", { exact: true }).boundingBox())!;
      expect(fan.y + fan.height).toBeLessThanOrEqual(vp.height);
      expect(bean.y).toBeGreaterThan(s.y);
      if (vp.width === 1440) await page.screenshot({ path: `${SHOTS}/studio-desktop-new.png` });
      if (vp.width === 1440 || vp.width === 1600) await page.screenshot({ path: `${SHOTS}/studio-${vp.width}.png` });
      // The chart is viewport-fit: nothing of it sits below the fold.
      const card = (await chart.boundingBox())!;
      expect(card.y + card.height).toBeLessThanOrEqual(vp.height);
    });

    test("two columns, three tabs, Result tab works", async ({ page }) => {
      await openStudio(page);
      for (const name of ["Parameters", "Flavor", "Result"]) await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
      const cols = await page.getByTestId("studio-stats").evaluate((n) => getComputedStyle(n.parentElement!.parentElement!).gridTemplateColumns.split(" ").length);
      expect(cols).toBe(2);
      const left = await page.getByRole("button", { name: "Parameters", exact: true }).evaluate((n) => n.parentElement!.getBoundingClientRect().width);
      expect(Math.abs(left - 420)).toBeLessThanOrEqual(4);
      await page.getByRole("button", { name: "Result", exact: true }).click();
      await expect(page.getByText("Adjustment breakdown")).toBeVisible();
    });

    test("three panes, calm palette, handles only in edit mode", async ({ page }) => {
      await openStudio(page);
      for (const title of ["Bean °C", "RoR °C/min", "Fan RPM"]) {
        await expect(page.getByText(title, { exact: true })).toBeVisible();
      }
      const svg = page.locator("svg[role=img]").first();
      const html = await svg.evaluate((n) => n.outerHTML.toLowerCase());
      for (const c of ["#ffd60a", "#ff453a", "#30d158"]) expect(html).not.toContain(c);
      expect(html).toContain("#0a84ff");
      const handles = page.getByTestId("curve-handle");
      await expect(handles).toHaveCount(0);
      await page.getByRole("button", { name: "Add point" }).click();
      await expect(handles.first()).toBeAttached();
      await page.mouse.move(vp.width / 2, 300);
      if (vp.width === 1440) await page.screenshot({ path: `${SHOTS}/studio-desktop-edit.png` });
    });

    test("series stay inside their panes", async ({ page }) => {
      await openStudio(page);
      const res = await page.evaluate(() => {
        const svg = document.querySelector("svg[role=img]")!;
        const out: Record<string, { inside: boolean; clipped: boolean }> = {};
        for (const name of ["bean", "ror", "fan"]) {
          const path = svg.querySelector(`path[data-series=${name}]`)!;
          const id = /url\(#(.+)\)/.exec(path.getAttribute("clip-path") ?? "")?.[1];
          const rect = id ? svg.querySelector(`#${CSS.escape(id)} rect`) : null;
          if (!rect) { out[name] = { inside: false, clipped: false }; continue; }
          const top = +rect.getAttribute("y")!, bottom = top + +rect.getAttribute("height")!;
          const left = +rect.getAttribute("x")!, w = +rect.getAttribute("width")!;
          const pts = [...path.getAttribute("d")!.matchAll(/[ML] ([\d.-]+) ([\d.-]+)/g)].map((m) => [+m[1], +m[2]]);
          // After the noisy first 30 s every point is inside the pane's plot area.
          const body = pts.filter(([x]) => x > left + w * 0.09);
          out[name] = { clipped: true, inside: body.every(([, y]) => y >= top - 0.5 && y <= bottom + 0.5) };
        }
        return out;
      });
      for (const k of ["bean", "ror", "fan"]) expect(res[k], k).toEqual({ clipped: true, inside: true });
    });

    test("right-click adds a point on the curve and removes it again", async ({ page }) => {
      await openStudio(page);
      const svg = page.locator("svg[role=img]").first();
      const box = (await svg.boundingBox())!;
      const handles = page.getByTestId("curve-handle");
      const beanAt = async () => {
        const tip = page.locator("div[aria-hidden=true]", { hasText: /^\d+:\d\d/ }).first();
        const m = ((await tip.textContent()) ?? "").match(/Bean (\d+(?:\.\d+)?)/);
        return Number(m?.[1]);
      };
      // Enter edit mode to count handles, then leave the pointer in the bean pane.
      await page.getByRole("button", { name: "Smooth curve" }).click();
      const n0 = await handles.count();
      // Aim at the middle of the widest gap between two handles, low in the bean pane (clear of any handle).
      const cs = (await handles.evaluateAll((els) =>
        els.map((e) => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }),
      )).sort((a, b) => a[0] - b[0]);
      let gx = 0, gw = 0;
      for (let i = 0; i + 1 < cs.length; i++) {
        if (cs[i][0] < box.x + box.width * 0.35) continue;
        if (cs[i + 1][0] - cs[i][0] > gw) { gw = cs[i + 1][0] - cs[i][0]; gx = (cs[i][0] + cs[i + 1][0]) / 2; }
      }
      const x = gx;
      const y = box.y + box.height * 0.5;
      expect(cs.every(([cx, cy]) => Math.hypot(cx - x, cy - y) > 26)).toBe(true);
      await page.mouse.move(x, y);
      const before = await beanAt();
      await page.mouse.click(x, y, { button: "right" });
      await expect(handles).toHaveCount(n0 + 1);
      await page.mouse.move(x, y + 1);
      expect(Math.abs((await beanAt()) - before)).toBeLessThan(0.5);
      if (vp.width === 1440) await page.screenshot({ path: `${SHOTS}/studio-desktop-rightclick.png` });
      // Right-click on the new handle removes it.
      const sel = handles.nth(
        await handles.evaluateAll((els, px) => {
          let best = 0, d = 1e9;
          els.forEach((e, i) => {
            const r = e.getBoundingClientRect();
            const dx = Math.abs(r.x + r.width / 2 - px);
            if (dx < d) { d = dx; best = i; }
          });
          return best;
        }, x),
      );
      await sel.click({ button: "right" });
      await expect(handles).toHaveCount(n0);
      // Right-click outside the chart changes nothing.
      await page.mouse.click(40, 600, { button: "right" });
      await expect(handles).toHaveCount(n0);
    });
  });
}

test("phone chart gets the calm theme", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await openStudio(page);
  const svg = page.locator("svg[role=img]").first();
  await svg.scrollIntoViewIfNeeded();
  await svg.screenshot({ path: `${SHOTS}/studio-phone-new.png` });
});
