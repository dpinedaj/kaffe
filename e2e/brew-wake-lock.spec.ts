import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { pickBrewer } from "./brewNav";

/**
 * The screen stays on while the brew timer is open. `navigator.wakeLock` is replaced by a stand-in that
 * records requests and releases, and that drops its locks when the page is hidden, as browsers do.
 */
type Fake = {
  requests: number;
  releases: number;
  held: number;
  maxHeld: number;
  refuse: boolean;
  /** The browser drops every lock by itself. */
  drop: () => void;
  visible: (on: boolean) => void;
};
type W = Window & { __wake: Fake };

function installFake() {
  const locks = new Set<EventTarget & { released: boolean; release: () => Promise<void> }>();
  let state = "visible";
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  const fake: Fake = {
    requests: 0,
    releases: 0,
    held: 0,
    maxHeld: 0,
    refuse: false,
    drop: () => [...locks].forEach((l) => void l.release()),
    visible: (on) => {
      state = on ? "visible" : "hidden";
      if (!on) fake.drop();
      document.dispatchEvent(new Event("visibilitychange"));
    },
  };
  (window as unknown as W).__wake = fake;
  Object.defineProperty(navigator, "wakeLock", {
    configurable: true,
    value: {
      request: async () => {
        fake.requests++;
        if (fake.refuse || state !== "visible") throw new DOMException("refused", "NotAllowedError");
        const lock = Object.assign(new EventTarget(), {
          released: false,
          release: async () => {
            if (lock.released) return;
            lock.released = true;
            locks.delete(lock);
            fake.releases++;
            fake.held--;
            lock.dispatchEvent(new Event("release"));
          },
        });
        locks.add(lock);
        fake.held++;
        fake.maxHeld = Math.max(fake.maxHeld, fake.held);
        return lock;
      },
    },
  });
}

const wake = (page: Page) => page.evaluate(() => ({ ...(window as unknown as W).__wake }));
const held = (page: Page) => expect.poll(async () => (await wake(page)).held);
const button = (page: Page, name: string) => page.getByRole("dialog").getByRole("button", { name, exact: true });
/** A touch that changes nothing: the timer's title. */
const touch = (page: Page) => page.getByRole("dialog").getByRole("heading").first().click();

async function openTimer(page: Page, brewer = "V60", init: () => void = installFake) {
  await page.addInitScript(() => localStorage.setItem("kaffe.mode", "brew"));
  await page.addInitScript(init);
  await page.clock.install();
  await page.goto("/");
  await pickBrewer(page, brewer);
  await page.getByRole("button", { name: /Start/ }).first().click();
  await expect(page.getByRole("dialog").getByRole("timer")).toBeVisible();
}

test("opening the timer takes the lock before Start; every way out releases it", async ({ page }) => {
  await openTimer(page);
  await held(page).toBe(1);

  await button(page, en["common.close"]).click();
  await held(page).toBe(0);

  await page.getByRole("button", { name: /Start/ }).first().click();
  await held(page).toBe(1);
  await page.keyboard.press("Escape");
  await held(page).toBe(0);

  for (const out of [`★ ${en["after.rate"]}`, `◎ ${en["after.measure"]}`]) {
    await page.goto("/");
    await page.getByRole("button", { name: /Start/ }).first().click();
    await button(page, en["timer.start"]).click();
    await page.clock.fastForward("05:00");
    await held(page).toBe(1);
    await button(page, out).click();
    await expect(page.getByRole("timer")).toHaveCount(0);
    await held(page).toBe(0);
  }
  expect((await wake(page)).maxHeld).toBe(1);
});

test("hiding the page and coming back takes it again, while running and while paused", async ({ page }) => {
  await openTimer(page);
  await button(page, en["timer.start"]).click();
  for (const paused of [false, true]) {
    if (paused) await button(page, en["timer.pause"]).click();
    await held(page).toBe(1);
    await page.evaluate(() => (window as unknown as W).__wake.visible(false));
    await held(page).toBe(0);
    await page.evaluate(() => (window as unknown as W).__wake.visible(true));
    await held(page).toBe(1);
  }
});

test("a lock the browser drops is asked again; a refused request is tried again on the next touch", async ({ page }) => {
  await openTimer(page);
  await held(page).toBe(1);
  const before = (await wake(page)).requests;
  await page.evaluate(() => (window as unknown as W).__wake.drop());
  await held(page).toBe(1);
  expect((await wake(page)).requests).toBe(before + 1);

  await page.evaluate(() => {
    (window as unknown as W).__wake.refuse = true;
    (window as unknown as W).__wake.drop();
  });
  await held(page).toBe(0);
  const refused = (await wake(page)).requests;
  await page.clock.fastForward("01:00");
  expect((await wake(page)).requests).toBe(refused); // no retry loop
  await page.evaluate(() => ((window as unknown as W).__wake.refuse = false));
  await touch(page);
  await held(page).toBe(1);
});

test("Pause and the end of the clock keep it; 10 minutes untouched on a stopped clock let go", async ({ page }) => {
  await openTimer(page);
  await button(page, en["timer.start"]).click();
  await page.clock.fastForward("00:30");
  await button(page, en["timer.pause"]).click();
  await page.clock.fastForward("09:00");
  await held(page).toBe(1);
  await button(page, en["timer.resume"]).click();
  // Untouched until well after the clock ends: the drawdown is still covered.
  await page.clock.fastForward("12:00");
  await expect(page.getByRole("dialog").getByRole("button", { name: `★ ${en["after.rate"]}` })).toBeVisible();
  await held(page).toBe(1);
  await page.clock.fastForward("09:00");
  await held(page).toBe(1);
  await page.clock.fastForward("01:01");
  await held(page).toBe(0);
  await touch(page);
  await held(page).toBe(1);
});

test("Prep left alone lets go after 10 minutes; a key or Start takes it back", async ({ page }) => {
  await openTimer(page);
  await page.clock.fastForward("10:01");
  await held(page).toBe(0);
  await page.keyboard.press("Shift");
  await held(page).toBe(1);
  await page.clock.fastForward("10:01");
  await held(page).toBe(0);
  await button(page, en["timer.start"]).click();
  await held(page).toBe(1);
});

test("a long cold brew lets go after 10 minutes untouched, even while running", async ({ page }) => {
  // Phone width: the brewer tile reaches every brewer.
  await page.setViewportSize({ width: 375, height: 720 });
  await openTimer(page, "Cold brew");
  await button(page, en["timer.start"]).click();
  // The default cold brew is the 12 hour (or longer) steep.
  await expect(page.getByRole("dialog").getByText(/of 1[2-6]:00:00|of (7[2-9]|[89]\d)\d:00/)).toBeVisible();
  await page.clock.fastForward("09:00");
  await held(page).toBe(1);
  await page.clock.fastForward("01:01");
  await held(page).toBe(0);
  await touch(page);
  await held(page).toBe(1);
});

test("a short pour-over never lets go while running", async ({ page }) => {
  await openTimer(page);
  await button(page, en["timer.start"]).click();
  for (let i = 0; i < 6; i++) {
    await page.clock.fastForward("00:30");
    await held(page).toBe(1);
  }
  expect((await wake(page)).releases).toBe(0);
});

test("without a wake lock in the browser the timer works, with no console errors", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  page.on("pageerror", (e) => errors.push(e.message));
  await openTimer(page, "V60", () => {
    delete (Navigator.prototype as unknown as { wakeLock?: unknown }).wakeLock;
  });
  expect(await page.evaluate(() => "wakeLock" in navigator)).toBe(false);
  await button(page, en["timer.start"]).click();
  await page.clock.fastForward("00:30");
  await button(page, en["timer.pause"]).click();
  await button(page, en["timer.resume"]).click();
  await page.clock.fastForward("05:00");
  await button(page, en["common.close"]).click();
  await expect(page.getByRole("timer")).toHaveCount(0);
  expect(errors).toEqual([]);
});
