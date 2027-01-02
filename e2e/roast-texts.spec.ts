import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";

/** Roast page texts: a Roast log with one roast, and the clock after a roast stopped later than planned. */

async function open(page: Page, locale: "en" | "es") {
  await page.addInitScript((lang) => {
    localStorage.setItem("kaffe.mode", "roast");
    localStorage.setItem("kaffe.locale", lang);
    localStorage.setItem("kaffe.welcomed", "1");
    navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
  }, locale);
  await page.goto("/");
  await expect(page.getByTestId("chart-stage")).toBeVisible();
}

for (const [locale, words] of [["en", en], ["es", es]] as const)
  test.describe(`roast texts ${locale}`, () => {
    test.use({ viewport: { width: 1280, height: 720 } });

    test("a log with one roast says so", async ({ page }) => {
      await open(page, locale);
      await page.getByRole("button", { name: words["studio.saveLibrary"] }).first().click();
      await page.getByTestId("mode-bar").getByRole("tab", { name: words["nav.plan"] }).click();
      const cards = page.getByTestId("plan-cards");
      await expect(cards.getByText(words["rlog.lastOne"], { exact: true })).toBeVisible();
      await expect(cards.getByTestId("roast-dots")).toHaveAttribute("aria-label", words["rlog.dotsOne"].replace("{list}", words["rlog.unjudged"]));
    });

    test("after Done the clock card's End is when the roast stopped", async ({ page }) => {
      await page.clock.install();
      await open(page, locale);
      await page.getByRole("button", { name: words["studio.roastNow"] }).first().click();
      const primary = page.getByTestId("roast-primary");
      await primary.click(); // Start
      await primary.click(); // Charge
      await page.clock.fastForward("25:00"); // past any planned end
      await primary.click(); // first crack
      await primary.click(); // drop
      const strip = page.getByTestId("roast-strip");
      const clock = (await page.getByTestId("roast-clock").innerText()).split("\n")[0]!;
      expect(clock).toMatch(/^2\d:\d\d$/);
      await expect(strip.getByText(words["live.tl.end"], { exact: true }).locator("..")).toContainText(clock);
    });
  });
