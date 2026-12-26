import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { shot } from "./shots";

/** Live chart event labels stay apart and inside the chart; the four Review figures are never cut. */

const SIZES = [
  [360, 800],
  [412, 915],
  [834, 1194],
  [1280, 720],
] as const;
const LOCALES = [
  ["en", en],
  ["es", es],
] as const;

async function open(page: Page, locale: "en" | "es") {
  await page.clock.install();
  await page.addInitScript((l) => {
    localStorage.setItem("kaffe.mode", "roast");
    localStorage.setItem("kaffe.locale", l);
    localStorage.setItem("kaffe.welcomed", "1");
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  }, locale);
  await page.goto("/");
  await expect(page.getByTestId("chart-stage")).toBeVisible();
}

const tab = (page: Page, i: number) => page.getByTestId("mode-bar").getByRole("tab").nth(i);

async function pickStyle(page: Page, name: string) {
  const tile = page.getByTestId("roast-tile-target");
  if (await tile.isVisible()) {
    await tile.click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name, exact: true }).or(sheet.locator("select").filter({ hasText: name })).first().waitFor();
    if (await sheet.getByRole("button", { name, exact: true }).count()) await sheet.getByRole("button", { name, exact: true }).click();
    else await sheet.locator("select").filter({ hasText: name }).selectOption({ label: name });
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
  } else await page.getByRole("button", { name, exact: true }).filter({ visible: true }).first().click();
}

/** Faults in the chart's labels: overlapping each other or the title, outside the chart, or away from their line. */
function labelFaults(page: Page, title: string) {
  return page.getByTestId("live-chart").evaluate((root, title) => {
    const chart = root.querySelector("svg")!.getBoundingClientRect();
    const texts = [...root.querySelectorAll("g[data-event] text")];
    const bean = [...root.querySelectorAll("svg text")].find((t) => t.textContent === title);
    const boxes = [...texts, ...(bean ? [bean] : [])].map((el) => ({ el, name: el.textContent!, r: el.getBoundingClientRect() }));
    const faults: string[] = [];
    if (!bean) faults.push("no title");
    const axis = [...root.querySelectorAll('svg text[text-anchor="end"]')].map((el) => ({ name: el.textContent!, r: el.getBoundingClientRect() }));
    for (const a of boxes)
      for (const b of axis)
        if (a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1)
          faults.push(`over the axis: ${a.name} / ${b.name}`);
    boxes.forEach((a, i) => {
      if (a.r.left < chart.left || a.r.right > chart.right || a.r.top < chart.top || a.r.bottom > chart.bottom) faults.push(`cut: ${a.name}`);
      for (const b of boxes.slice(i + 1))
        if (a.r.left < b.r.right && b.r.left < a.r.right && a.r.top < b.r.bottom - 1 && b.r.top < a.r.bottom - 1)
          faults.push(`overlap: ${a.name} / ${b.name}`);
      const line = a.el.closest("g[data-event]")?.querySelector("line")?.getBoundingClientRect();
      if (line && (line.left < a.r.left - 6 || line.left > a.r.right + 6)) faults.push(`away from its line: ${a.name}`);
    });
    return { events: texts.length, faults };
  }, title);
}

for (const [width, height] of SIZES)
  for (const [locale, msg] of LOCALES)
    for (const style of ["light", "dark"] as const)
      test(`Live labels ${width} ${locale} ${style}`, async ({ page }) => {
        await page.setViewportSize({ width, height });
        await open(page, locale);
        await pickStyle(page, msg[`style.${style}`]);
        await page.getByRole("button", { name: msg["studio.roastNow"] }).filter({ visible: true }).first().click();
        await expect(page.getByTestId("live-plan")).toBeVisible();
        const check = async (events: number, state: string) => {
          await expect.poll(() => labelFaults(page, msg["curve.paneBean"]), { message: state }).toEqual({ events, faults: [] });
          await shot(page.getByTestId("live-chart"), `live-${width}-${locale}-${style}-${state}`);
        };
        await check(3, "before-start");

        const primary = page.getByTestId("roast-primary");
        const cc = page.getByRole("button", { name: msg["live.markCc"] });
        await primary.click(); // Start
        await primary.click(); // Charge
        await page.clock.fastForward("03:00");
        await cc.click();
        await page.clock.fastForward("02:20");
        await primary.click(); // Mark first crack
        await check(5, "marked");
      });

// Marks seconds apart, and marks after the end of the plan (the right edge of the chart).
for (const [locale, msg] of LOCALES)
  for (const [name, wait] of [
    ["at Charge", "00:02"],
    ["late", "09:00"],
  ] as const)
    test(`Live marks close together ${name}, 360 ${locale}`, async ({ page }) => {
      await page.setViewportSize({ width: 360, height: 800 });
      await open(page, locale);
      await page.getByRole("button", { name: msg["studio.roastNow"] }).filter({ visible: true }).first().click();
      const primary = page.getByTestId("roast-primary");
      await primary.click();
      await primary.click();
      await page.clock.fastForward(wait);
      await page.getByRole("button", { name: msg["live.markCc"] }).click();
      await page.clock.fastForward("00:02");
      await primary.click();
      await expect.poll(() => labelFaults(page, msg["curve.paneBean"])).toEqual({ events: 5, faults: [] });
      await shot(page.getByTestId("live-chart"), `live-360-${locale}-close-${wait.replace(":", "")}`);
    });

/** Figures (labels and values) that do not show in full. */
function cutFigures(page: Page) {
  return page.getByTestId("studio-stats").evaluate((root) =>
    [...root.children].flatMap((tile) => {
      const t = tile.getBoundingClientRect();
      return [...tile.children].flatMap((el) => {
        const range = document.createRange();
        range.selectNodeContents(el);
        const box = el.getBoundingClientRect();
        const out = [...range.getClientRects()].some(
          (r) => r.right > box.right + 0.5 || r.right > t.right + 0.5 || r.bottom > t.bottom + 0.5 || r.top < t.top - 0.5,
        );
        return out ? [el.textContent!] : [];
      });
    }),
  );
}

for (const [width, height] of SIZES)
  for (const [locale, msg] of LOCALES)
    test(`Review figures ${width} ${locale}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, locale);
      await tab(page, 2).click();
      const stats = page.getByTestId("studio-stats");
      const check = async (state: string) => {
        await expect(stats.locator(":scope > div")).toHaveCount(4);
        await expect(stats).toContainText(msg["studio.fcTime"]);
        await expect(stats).toContainText(/°C/);
        await expect(stats).toContainText(/%/);
        await expect.poll(() => cutFigures(page), { message: state }).toEqual([]);
        // The same order, and nothing wider than the screen.
        const text = await stats.innerText();
        const at = (["studio.fcTime", "studio.drop", "studio.totalTime", "studio.dtr"] as const).map((k) => text.indexOf(msg[k]));
        expect(at).toEqual([...at].sort((a, b) => a - b));
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
        await shot(page, `review-${width}-${locale}-${state}`);
      };

      // The example profile with a first crack temperature, so that all four figures have a value.
      const profile = readFileSync("public/examples/example-profile-a.kpro", "utf8").replace("expect_fc:0.0", "expect_fc:205.0");
      const files = page.locator('input[type="file"][accept*=".klog"]').first();
      await files.setInputFiles({ name: "plan.kpro", mimeType: "text/plain", buffer: Buffer.from(profile) });
      await check("planned");

      // A plan and a log together: "planned → actual (difference)" in every figure.
      await files.setInputFiles("public/examples/example-align-a.klog");
      await expect(stats).toContainText("→");
      await check("planned-and-log");
    });
