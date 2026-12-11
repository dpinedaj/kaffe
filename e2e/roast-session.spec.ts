import { expect, test, type Page } from "@playwright/test";
import { shot } from "./shots";

async function open(page: Page) {
  await page.addInitScript(() => {
    localStorage.setItem("kaffe.mode", "roast");
    localStorage.setItem("kaffe.locale", "en");
    // Count microphone requests; hand back a silent stream.
    (window as unknown as { __gum: number }).__gum = 0;
    navigator.mediaDevices.getUserMedia = async () => {
      (window as unknown as { __gum: number }).__gum++;
      return new AudioContext().createMediaStreamDestination().stream;
    };
  });
  await page.goto("/");
  await expect(page.getByTestId("studio-stats")).toBeVisible();
}

const gum = (page: Page) => page.evaluate(() => (window as unknown as { __gum: number }).__gum);
const tab = (page: Page, name: string) => page.getByTestId("mode-bar").getByRole("tab", { name });
const clockSecs = async (page: Page) => {
  const [m, s] = ((await page.getByTestId("roast-clock").innerText()).split("\n")[0] ?? "0:00").split(":").map(Number);
  return m * 60 + s;
};

test.describe("Roast session", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("one source of truth: the strip shows the session plan", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Roast this now" }).first().click();
    await expect(tab(page, "Roast")).toHaveAttribute("aria-selected", "true");
    const expected = (await page.getByTestId("live-expected").innerText()).match(/(\d+:\d\d)/g) ?? [];
    expect(expected.length).toBeGreaterThanOrEqual(2); // expected FC, then plan end
    const strip = await page.getByTestId("roast-strip").innerText();
    expect(strip).toContain(expected[0]);
    expect(strip).toContain(expected[1]);
    // Plan's toolbar and action bar are not part of Roast mode.
    await expect(page.locator('[data-mode="plan"]').getByRole("button", { name: "Save to library" })).toBeHidden();
    await expect(page.getByRole("button", { name: "Add point" }).filter({ visible: true })).toHaveCount(0);
  });

  test("the session survives mode switches with one microphone request", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Save to library" }).first().click();
    await tab(page, "Plan").click();
    await page.getByRole("button", { name: "Roast this now" }).first().click();
    await page.getByTestId("roast-primary").click(); // Start
    await expect.poll(() => gum(page)).toBe(1);
    await page.getByTestId("roast-primary").click(); // Charge
    await page.waitForTimeout(2200);
    await page.getByTestId("roast-primary").click(); // Mark first crack
    await expect(page.locator('[data-event="marked"]')).toHaveCount(1);
    await shot(page, "roast-1440");
    const before = await clockSecs(page);
    expect(before).toBeGreaterThanOrEqual(2);

    await tab(page, "Plan").click();
    await expect(page.getByTestId("roast-pill").first()).toBeVisible();
    await page.waitForTimeout(1200);
    await tab(page, "Review").click();
    await expect(page.getByTestId("roast-pill").first()).toBeVisible();
    await page.waitForTimeout(600);
    await page.getByTestId("roast-pill").first().click(); // the pill returns to Roast
    await expect(tab(page, "Roast")).toHaveAttribute("aria-selected", "true");

    expect(await clockSecs(page)).toBeGreaterThan(before);
    await expect(page.locator('[data-event="marked"]')).toHaveCount(1);
    await expect(page.getByTestId("live-now")).toHaveCount(1);
    expect(await gum(page)).toBe(1);
    await expect(page.getByTestId("roast-pill")).toHaveCount(0);

    // Library "Roast this now" is disabled while the roast runs.
    await page.getByTestId("mode-bar").getByRole("button", { name: "Library" }).click();
    const lib = page.getByTestId("library-layer");
    await expect(lib.getByRole("button", { name: "Roast this now" }).first()).toBeDisabled();
    await lib.getByRole("button", { name: "More actions" }).first().click();
    await expect(lib.getByText("A roast is running").first()).toBeVisible();
    await page.keyboard.press("Escape");

    // A round trip through Brew: the same session, one microphone request, the clock still advancing.
    const beforeBrew = await clockSecs(page);
    await page.locator("header").getByRole("tab", { name: "Brew", exact: true }).first().click();
    await page.waitForTimeout(1500);
    await page.locator("header").getByRole("tab", { name: "Roast", exact: true }).first().click();
    await expect(tab(page, "Roast")).toHaveAttribute("aria-selected", "true");
    expect(await clockSecs(page)).toBeGreaterThan(beforeBrew);
    expect(await gum(page)).toBe(1);
  });

  test("the clock tick does not re-render the workspace", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Roast this now" }).first().click();
    await page.getByTestId("roast-primary").click();
    await page.getByTestId("roast-primary").click();
    const renders = () => page.getByTestId("chart-stage").evaluate((el) => Number((el as HTMLElement).dataset.renders));
    const before = await renders();
    await page.waitForTimeout(2000);
    expect((await renders()) - before).toBeLessThanOrEqual(2);
  });

  test("the summary adds the roast to My coffees", async ({ page }) => {
    await open(page);
    await tab(page, "Roast").click();
    await page.getByTestId("roast-primary").click(); // Start (clock only)
    await page.getByTestId("roast-primary").click(); // Charge
    await page.getByTestId("roast-primary").click(); // Mark first crack
    await page.getByTestId("roast-primary").click(); // Done
    await page.getByRole("button", { name: "Add to My coffees" }).click();
    await expect(page.getByText("In My coffees ✓")).toBeVisible();
    await page.getByRole("button", { name: "Open", exact: true }).click();
    await expect(page.locator("header").getByRole("tab", { name: "Brew", exact: true })).toHaveAttribute("aria-selected", "true");
    await expect(page.getByText("Roasted by you").first()).toBeVisible();
  });

  test("marks: colour change is offered until first crack; no plan shows a clock-only chart", async ({ page }) => {
    await open(page);
    await tab(page, "Roast").click();
    await page.getByTestId("roast-primary").click(); // Start with no profile
    await page.getByTestId("roast-primary").click(); // Charge
    await expect(page.getByTestId("live-no-plan")).toBeVisible();
    await expect(page.getByTestId("roast-strip")).not.toContainText("First crack");
    const cc = page.getByRole("button", { name: "Mark colour change" });
    await cc.click();
    await expect(cc).toHaveCount(0);
    await expect(page.getByText(/Colour change \(your mark\)/)).toBeVisible();
    await page.getByTestId("roast-primary").click(); // Mark first crack
    await page.getByTestId("roast-primary").click(); // Done
    await expect(page.getByTestId("roast-strip")).not.toContainText("0.0%"); // DTR after Done comes from the summary
  });
});

test.describe("Roast session on a phone", () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true });

  test("the Roast tab shows a dot while another mode is open", async ({ page }) => {
    await open(page);
    const nav = page.locator("nav").filter({ hasText: "Library" });
    await nav.getByRole("button", { name: "Roast", exact: true }).click();
    await page.getByTestId("roast-primary").click();
    await expect.poll(() => gum(page)).toBe(1);
    await nav.getByRole("button", { name: "Plan" }).click();
    await expect(nav.getByTestId("roast-pill")).toBeVisible();
    await nav.getByRole("button", { name: "Review" }).click();
    await nav.getByRole("button", { name: "Roast" }).click();
    await expect(page.getByTestId("roast-primary")).toHaveText("Charge");
    await page.waitForTimeout(600);
    await shot(page, "roast-375");
    expect(await gum(page)).toBe(1);
  });

  test("the profile picker is a sheet, and picking a Library roast shows its name", async ({ page }) => {
    await open(page);
    await page.getByRole("button", { name: "Save to library" }).first().click();
    const nav = page.locator("nav").filter({ hasText: "Library" });
    await nav.getByRole("button", { name: "Roast", exact: true }).click();
    const picker = page.getByTestId("profile-picker");
    await expect(picker).toContainText("No profile (clock only)");
    await expect(page.locator("select:visible")).toHaveCount(0);
    await picker.click();
    const options = page.getByTestId("profile-option");
    await expect(options.first()).toContainText("No profile (clock only)");
    const name = (await options.last().locator("span > span").first().innerText()).replace(/^★\s*/, "");
    await options.last().click();
    await expect(options).toHaveCount(0);
    await expect(picker).toContainText(name);
    await expect(picker).not.toContainText("No profile");
  });
});
