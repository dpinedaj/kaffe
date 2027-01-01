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

/** The clock time of the card to jump to; its "Jump here" moves the clock there. */
async function jumpTo(page: Page, at: string) {
  const card = dialog(page).locator("li").filter({ has: page.getByText(at, { exact: true }) });
  const jump = card.getByRole("button", { name: en["timer.jump"] });
  if (!(await jump.isVisible())) await card.locator("button").first().click();
  await jump.click();
}
const drawdown = (page: Page) => dialog(page).getByTestId("drawdown-done").first();
const tappedAt = (at: string) => en["timer.drawdownAt"].replace("{t}", at);
/** Runs the clock until it reads `at`, then taps: the button must name the same second (or the next one). */
async function tapAt(page: Page, at: number) {
  await page.clock.runFor((at - (await seconds(page))) * 1000);
  const shown = await seconds(page);
  if (!(await drawdown(page).isVisible())) await button(page, en["timer.expandAll"]).click();
  await drawdown(page).click();
  const [m, s] = (/(\d+):(\d\d)/.exec((await drawdown(page).textContent()) ?? "") ?? []).slice(1).map(Number);
  expect(Math.abs(m * 60 + s - shown)).toBeLessThanOrEqual(1);
}

test("Drawdown done follows the clock after Jump here, forwards, back and twice", async ({ page }) => {
  await openTimer(page);
  await button(page, en["timer.start"]).click();
  await page.clock.runFor(47_000);
  await jumpTo(page, "1:30");
  await tapAt(page, 123); // 2:03

  await jumpTo(page, "0:45"); // back: the tap at 2:03 is later than the clock, so it is dropped
  await button(page, en["timer.expandAll"]).click();
  await expect(drawdown(page)).toHaveCount(0);
  await jumpTo(page, "1:30");
  await page.clock.runFor(30_000);
  await button(page, en["timer.expandAll"]).or(button(page, en["timer.collapseAll"])).waitFor();
  if (!(await drawdown(page).isVisible())) await button(page, en["timer.expandAll"]).click();
  await expect(drawdown(page)).toHaveText(en["timer.drawdownDone"]); // not the 2:03 from before the jump back
  await tapAt(page, 130);
});

test("Drawdown done after a jump while paused, tapped paused and then running", async ({ page }) => {
  await openTimer(page);
  await button(page, en["timer.start"]).click();
  await page.clock.runFor(20_000);
  await button(page, en["timer.pause"]).click();
  await page.clock.runFor(30_000);
  await jumpTo(page, "1:30");
  await page.clock.runFor(30_000);
  await button(page, en["timer.resume"]).click();
  await tapAt(page, 125);

  await page.clock.runFor(5000);
  await button(page, en["timer.pause"]).click();
  const paused = (await clock(page).textContent())!;
  await page.clock.runFor(30_000);
  await drawdown(page).click(); // paused: the time on the clock, without the pause
  await expect(drawdown(page)).toHaveText(tappedAt(paused));
});

test("after the end of the clock, Drawdown done keeps counting real time", async ({ page }) => {
  await openTimer(page);
  await button(page, en["timer.start"]).click();
  await page.clock.runFor(10_000);
  await jumpTo(page, "1:30");
  await page.clock.fastForward("05:00");
  await button(page, en["timer.expandAll"]).click();
  await drawdown(page).click();
  // 1:30 on the clock plus the 5 minutes that passed since. Allow ±2s for real-time drift
  // (Playwright's fake clock doesn't mock performance.now(), so real elapsed time may differ).
  const text = (await drawdown(page).textContent())!;
  const [m, s] = (/(\d+):(\d\d)/.exec(text) ?? []).slice(1).map(Number);
  const shownSeconds = m * 60 + s;
  expect(Math.abs(shownSeconds - 390)).toBeLessThanOrEqual(2); // 6:30 = 390s ±2s
});
