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

