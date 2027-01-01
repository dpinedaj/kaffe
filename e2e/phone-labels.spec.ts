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

/** Texts inside the elements that do not show in full: past their own box or their tile, or off the screen. */
function cutTexts(page: Page, testId: string) {
  return page.getByTestId(testId).filter({ visible: true }).first().evaluate((root) => {
    const out: string[] = [];
    for (const el of root.querySelectorAll<HTMLElement>("*")) {
      if (el.children.length || !el.textContent?.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(el);
      const own = el.getBoundingClientRect();
      const tile = el.parentElement!.getBoundingClientRect();
      // Width from the glyphs; height from the line box, because with tight leading the glyph box is taller than the line.
      const wide = [...range.getClientRects()].some(
        (r) => r.right > own.right + 0.5 || r.right > tile.right + 0.5 || r.right > window.innerWidth + 0.5,
      );
      const tall = own.height > 0 && (own.bottom > tile.bottom + 0.5 || own.top < tile.top - 0.5);
      if (wide || tall) out.push(el.textContent);
    }
    return out;
  });
}

/** How far the desk Clock card's content runs past the card. */
function cardOverflow(page: Page) {
  return page.getByTestId("roast-strip").filter({ visible: true }).first().evaluate((root) => {
    const last = root.lastElementChild!.getBoundingClientRect().bottom;
    let card = root.parentElement;
    let over = 0;
    for (; card && card !== document.body; card = card.parentElement) {
      const style = getComputedStyle(card);
      if (style.overflowY === "visible") continue;
      over = Math.max(over, card.scrollHeight - card.clientHeight, Math.round(last - card.getBoundingClientRect().bottom));
      break;
    }
    return over;
  });
}

/** Room (px) the phase name must keep from the bottom edge of the clock tile. */
const PHASE_ROOM: Record<string, number> = { "360x800": 4, "412x915": 4, "834x1194": 6 };

function phaseRoom(page: Page) {
  return page.getByTestId("roast-clock").filter({ visible: true }).first().evaluate((tile) => tile.getBoundingClientRect().bottom - tile.lastElementChild!.getBoundingClientRect().bottom);
}

/** The "More below" hint of the scroll area the desk Clock card sits in. */
function clockCardHint(page: Page, text: string) {
  return page.getByTestId("live-cards").locator(":scope > *").filter({ has: page.getByTestId("roast-strip") }).getByText(text);
}

// 800 px tall desktops, and 1440x720, where the two-line step button in the banner leaves the Clock card the least room.
// 1024 to 1180 px wide at 720 px tall is where the desk Clock card is narrowest.
const LIVE_SIZES = [...SIZES, [1024, 720], [1100, 720], [1180, 720], [1440, 720], [1280, 800], [1366, 800], [1440, 800], [1440, 900], [1920, 1080]] as const;

for (const [width, height] of LIVE_SIZES)
  for (const [locale, msg] of LOCALES)
    test(`Live figures ${width}x${height} ${locale}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, locale);
      await pickStyle(page, msg["style.light"]);
      await page.getByRole("button", { name: msg["studio.roastNow"] }).filter({ visible: true }).first().click();
      await expect(page.getByTestId("live-plan")).toBeVisible();
      const strip = page.getByTestId("roast-strip").filter({ visible: true }).first();
      const check = async (state: string, phase: RegExp | string) => {
        await expect(strip.getByTestId("roast-clock")).toContainText(phase);
        await shot(page, `live-figures-${width}x${height}-${locale}-${state}`);
        await expect.poll(() => cutTexts(page, "roast-strip"), { message: state }).toEqual([]);
        if (width >= 1024) expect(await cardOverflow(page), state).toBeLessThanOrEqual(0);
        // Small laptop windows: the Clock card never has more below it, so nothing fades.
        if (width >= 1024 && width <= 1280) await expect(clockCardHint(page, msg["brew.moreBelow"]), state).toHaveCount(0);
        const room = PHASE_ROOM[`${width}x${height}`];
        if (room) expect(await phaseRoom(page), state).toBeGreaterThanOrEqual(room);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
      };
      const primary = page.getByTestId("roast-primary");

      await check("before-start", msg["live.phase.preheat"]);
      await primary.click(); // Start
      await check("started", msg["live.phase.preheat"]);
      await primary.click(); // Charge
      await page.clock.fastForward("00:09");
      await check("after-charge", msg["live.phase.drying"]);
      await page.clock.fastForward("03:00");
      await page.getByRole("button", { name: msg["live.markCc"] }).click();
      await check("colour-change", msg["live.phase.maillard"]);
      await page.clock.fastForward("09:25"); // a two-digit clock, long past the expected first crack
      await expect(strip.getByTestId("roast-clock")).toContainText(/12:\d\d/);
      await check("past-first-crack", msg["live.phase.maillard"]);
      await primary.click(); // Mark first crack
      await page.clock.fastForward("01:00");
      await check("first-crack-marked", msg["live.phase.development"]);
      await primary.click(); // Done
      await check("done", msg["live.done"]);
    });

// Short phone screens: on taller ones this page cannot scroll far enough to pin the clock.
for (const [width, height] of [[360, 460], [412, 500]] as const)
  for (const [locale, msg] of LOCALES)
    test(`Live pinned clock ${width} ${locale}`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await open(page, locale);
      await page.getByRole("button", { name: msg["studio.roastNow"] }).filter({ visible: true }).first().click();
      const primary = page.getByTestId("roast-primary");
      await primary.click(); // Start
      await primary.click(); // Charge
      await page.clock.fastForward("12:34");
      const mini = page.getByTestId("roast-mini-clock");
      const check = async (state: string, phase: string) => {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await expect(mini).toHaveAttribute("aria-hidden", "false");
        await expect(mini).toHaveCSS("opacity", "1");
        await expect(mini).toContainText(phase);
        // Really on screen, not under the app header.
        await expect
          .poll(() => mini.evaluate((m) => { const r = m.getBoundingClientRect(); return m.contains(document.elementFromPoint(r.left + 20, r.top + r.height / 2)); }), { message: state })
          .toBe(true);
        await expect.poll(() => cutTexts(page, "roast-mini-clock"), { message: state }).toEqual([]);
        await shot(page, `live-pinned-${width}-${locale}-${state}`);
      };
      await check("past-first-crack", msg["live.phase.maillard"]);
      await page.clock.fastForward("06:00");
      await check("ten-minutes-late", msg["live.phase.maillard"]);
      await primary.click(); // Mark first crack
      await check("first-crack-marked", msg["live.phase.development"]);
    });
