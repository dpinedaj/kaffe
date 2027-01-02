import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { shot } from "./shots";

const LOG_NAME = `example-roast-log-with-a-very-long-file-name-${"x".repeat(80)}.klog`;

const roast = (id: string, extra: object = {}) => ({ id, at: "2026-01-02T10:00:00.000Z", fcS: 480, endS: 570, dtr: 0.158, ...extra });

const item = (id: string, roasts: object[]) => ({
  id,
  name: id,
  createdAt: "2026-01-01T00:00:00.000Z",
  favorite: false,
  intent: {},
  kproText: "",
  level: 2,
  curveName: id,
  roasts,
});

/** Seeded once, so that the reload reads what the app kept. */
async function open(page: Page, locale: "en" | "es", library: object[]) {
  await page.addInitScript(
    ([lang, items]) => {
      if (localStorage.getItem("kaffe.library.v1")) return;
      localStorage.setItem("kaffe.mode", "roast");
      localStorage.setItem("kaffe.locale", lang);
      localStorage.setItem("kaffe.welcomed", "1");
      localStorage.setItem("kaffe.library.v1", items);
    },
    [locale, JSON.stringify(library)] as const,
  );
  await page.goto("/");
  await page.reload();
}

const SIZES = [
  { width: 1280, height: 720 },
  { width: 834, height: 1194 },
  { width: 412, height: 915 },
];

for (const [locale, words] of [["en", en], ["es", es]] as const) {
  for (const size of SIZES) {
    const lg = size.width >= 1024;
    const tag = `${locale}-${size.width}`;
    test.describe(`Library roast records ${tag}`, () => {
      test.use({ viewport: size });

      const panel = (page: Page) => page.getByTestId(lg ? "library-layer" : "library-sheet");
      const openLibrary = (page: Page) => page.getByTestId("mode-bar").getByRole("tab", { name: words["library.title"] }).click();
      const row = (page: Page, name: string) => panel(page).getByTestId("library-row").filter({ hasText: name });

      test("singular count, DTR at stop and the imported log", async ({ page }) => {
        await open(page, locale, [
          item("Alpha", [roast("a", { logName: LOG_NAME, logFcS: 492 })]),
          item("Bravo", [roast("b"), roast("c", { logName: "no-crack.klog" }), roast("d", { logName: "short.klog", logFcS: 500 })]),
          item("Delta", []),
        ]);
        await openLibrary(page);
        const one = words["rlog.countOne"];
        await expect(row(page, "Alpha")).toContainText(one);
        await expect(row(page, "Alpha")).not.toContainText(words["library.roastCount"].replace("{n}", "1"));
        await expect(row(page, "Bravo")).toContainText(words["library.roastCount"].replace("{n}", "3"));
        await expect(row(page, "Delta")).not.toContainText(words["library.roastCount"].replace("{n} ", ""));
        await shot(page, `library-rows-${tag}`);

        await row(page, "Alpha").getByRole("button", { name: /Alpha$/ }).click();
        const record = panel(page).getByTestId("roast-record");
        await expect(record).toContainText(`${words["live.sumDtr"]} 15.8%`);
        await expect(record).not.toContainText(words["live.dtr"]);
        await expect(record).toContainText(`${words["library.markedFc"]} 8:00`);
        await expect(record).toContainText(words["library.logFile"].replace("{name}", LOG_NAME));
        await expect(record).toContainText(`${words["library.logFc"]} 8:12`);
        // The whole name is on screen: nothing spills out of the panel or is clipped.
        const name = record.getByText(LOG_NAME);
        await name.scrollIntoViewIfNeeded();
        expect(await name.evaluate((n) => n.getBoundingClientRect().right - n.closest('[data-testid="roast-record"]')!.getBoundingClientRect().right)).toBeLessThanOrEqual(1);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
        await shot(page, `library-record-${tag}`);

        await panel(page).getByRole("button", { name: words["library.back"] }).click();
        await row(page, "Bravo").getByRole("button", { name: /Bravo$/ }).click();
        const records = panel(page).getByTestId("roast-record"); // newest first
        await expect(records).toHaveCount(3);
        await expect(records.nth(1)).toContainText("no-crack.klog");
        await expect(records.nth(1)).not.toContainText(words["library.logFc"]);
        await expect(records.nth(1)).not.toContainText(words["library.markedFc"]);
        await expect(records.nth(2)).not.toContainText(".klog");
        await expect(records.nth(2)).toContainText(`${words["live.tl.fc"]} 8:00`);
        await shot(page, `library-records-${tag}`);
      });

      if (lg) {
        test("banner pill counts Library entries, not roasts", async ({ page }) => {
          await open(page, locale, [item("Alpha", [roast("a"), roast("b")])]);
          const banner = page.getByTestId("roast-banner");
          await expect(banner.getByRole("button", { name: words["plan.roastsPill"].replace("{n}", "1"), exact: true })).toBeVisible();
          await shot(page, `banner-${tag}`);
        });
      }
    });
  }
}
