import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { pickBrewer } from "./brewNav";

/** A brew in progress survives turning the tablet. The clock is Playwright's fake one. */
const PORTRAIT = { width: 834, height: 1194 };
const LANDSCAPE = { width: 1194, height: 834 };

const dialog = (page: Page) => page.getByRole("dialog").filter({ has: page.getByRole("timer") });
const button = (page: Page, name: string) => dialog(page).getByRole("button", { name, exact: true });
const clock = (page: Page) => dialog(page).getByRole("timer");
/** The card of the step running now. */
const current = (page: Page) => dialog(page).locator("li.ring-accent > button");

async function seconds(page: Page) {
  const [m, s] = ((await clock(page).textContent()) ?? "").split(":").map(Number);
  return m * 60 + s;
}

async function openTimer(page: Page) {
  await page.setViewportSize(PORTRAIT);
  await page.addInitScript(() => localStorage.setItem("kaffe.mode", "brew"));
  await page.clock.install();
  await page.goto("/");
  await pickBrewer(page, "V60");
  await page.getByRole("button", { name: /Start/ }).first().click();
  await expect(clock(page)).toBeVisible();
  // Marks this timer's own DOM: a timer mounted again would not carry the mark.
  await clock(page).evaluate((el) => el.setAttribute("data-first", ""));
}

async function turn(page: Page) {
  for (const size of [LANDSCAPE, PORTRAIT]) {
    await page.setViewportSize(size);
    await expect(clock(page)).toHaveAttribute("data-first", "");
  }
}

test("turning the tablet keeps the running and the paused brew", async ({ page }) => {
  await openTimer(page);
  await turn(page); // before Start
  await expect(clock(page)).toHaveText("0:00");

  await button(page, en["timer.start"]).click();
  await page.clock.runFor(6000);
  const at = await seconds(page);
  expect(at).toBeGreaterThanOrEqual(5);
  const step = await current(page).textContent();
  await page.setViewportSize(LANDSCAPE);
  await expect(clock(page)).toHaveAttribute("data-first", "");
  expect(await seconds(page)).toBeGreaterThanOrEqual(at);
  await expect(current(page)).toContainText(step!.slice(0, 8));
  await page.clock.runFor(3000);
  await page.setViewportSize(PORTRAIT);
  expect(await seconds(page)).toBeGreaterThanOrEqual(at + 3);
  await expect(button(page, en["timer.pause"])).toBeVisible();

  await button(page, en["timer.pause"]).click();
  const paused = await clock(page).textContent();
  await page.clock.runFor(5000);
  await turn(page);
  await expect(clock(page)).toHaveText(paused!);
  await expect(button(page, en["timer.resume"])).toBeVisible();
});

test("turning the tablet keeps the end card, the drawdown tap, the options and the Rate sheet", async ({ page }) => {
  await openTimer(page);
  await button(page, en["timer.panelShow"]).click();
  await button(page, en["timer.large"]).click();
  await button(page, en["timer.start"]).click();
  await page.clock.fastForward("05:00");
  await dialog(page).getByTestId("drawdown-done").first().click();
  const tapped = await dialog(page).getByTestId("drawdown-done").first().textContent();
  await turn(page);
  await expect(dialog(page).getByTestId("drawdown-done").first()).toHaveText(tapped!);
  await expect(dialog(page).getByRole("button", { name: en["timer.large"], exact: true, includeHidden: true })).toHaveAttribute("aria-pressed", "true");

  await button(page, `★ ${en["after.rate"]}`).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet).toHaveCount(1);
  await sheet.evaluate((el) => el.setAttribute("data-first", ""));
  for (const size of [LANDSCAPE, PORTRAIT]) {
    await page.setViewportSize(size);
    await expect(sheet).toHaveAttribute("data-first", "");
  }
});

/** Stand-ins that record what the timer plays and whether it closed its audio or cut off speech. */
async function listen(page: Page) {
  await page.addInitScript(() => {
    const log = { beeps: [] as number[], closed: 0, said: [] as string[], cancels: 0 };
    (window as unknown as { __sound: typeof log }).__sound = log;
    const node = { connect: () => node, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } };
    class Ctx {
      state = "running";
      currentTime = 0;
      destination = {};
      resume = async () => {};
      close = async () => {
        this.state = "closed";
        log.closed++;
      };
      createGain = () => node;
      createOscillator = () => {
        const frequency = { value: 0 };
        return { frequency, connect: () => node, start: () => void (this.state !== "closed" && log.beeps.push(frequency.value)), stop() {} };
      };
    }
    Object.defineProperty(window, "AudioContext", { configurable: true, value: Ctx });
    Object.defineProperty(window, "speechSynthesis", {
      configurable: true,
      value: {
        speak: (u: { text: string }) => void (u.text.trim() && log.said.push(u.text)),
        cancel: () => void log.cancels++,
        getVoices: () => [],
        addEventListener() {},
        removeEventListener() {},
      },
    });
    localStorage.setItem("kaffe.timer.voice", "on");
  });
}
const sound = (page: Page) =>
  page.evaluate(() => (window as unknown as { __sound: { beeps: number[]; closed: number; said: string[]; cancels: number } }).__sound);

for (const [name, size] of [
  ["a turn", LANDSCAPE],
  ["a narrower window in the same layout", { width: 700, height: 1194 }],
] as const) {
  test(`beeps, chime and voice still play after ${name}; closing stops them`, async ({ page }) => {
    await listen(page);
    await openTimer(page);
    await button(page, en["timer.start"]).click();
    await page.clock.runFor(6000);
    await page.setViewportSize(size);
    await page.setViewportSize(PORTRAIT);
    await button(page, en["timer.pause"]).click();
    await button(page, en["timer.resume"]).click();
    const before = await sound(page);
    await page.clock.runFor(40_000); // past the second step at 0:45
    const after = await sound(page);
    expect(after.beeps.slice(before.beeps.length)).toEqual([660, 660, 660, 880]);
    expect(after.said.length).toBeGreaterThan(before.said.length);
    expect(after.closed).toBe(0);
    expect(after.cancels).toBe(0);

    await button(page, en["common.close"]).click();
    await expect(page.getByRole("timer")).toHaveCount(0);
    const closed = await sound(page);
    expect(closed.closed).toBe(1);
    expect(closed.cancels).toBe(1);
  });
}
