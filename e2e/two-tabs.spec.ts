import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { openMyCoffees, openRecipes } from "./brewNav";

/** Kaffe open in two tabs: what one saves or merges is not erased by the other's next save. */

test.use({ viewport: { width: 1280, height: 720 } });

const plan = (id: string, extra: object = {}) => ({
  id,
  name: id,
  curveName: id,
  createdAt: "2026-01-01T00:00:00.000Z",
  favorite: false,
  intent: {},
  kproText: "",
  ...extra,
});
const coffee = (id: string) => ({ id, name: id, createdAt: "2026-01-01T00:00:00.000Z", bag: { roastStyle: "light", process: "washed", flavors: [] } });
const lot = (id: string) => ({ id, name: id, originId: "colombia", varietyId: "castillo", process: "washed", altitudeM: 1700 });

async function open(context: BrowserContext, mode: "brew" | "roast", data: Record<string, unknown[]>): Promise<Page> {
  const page = await context.newPage();
  await page.addInitScript(
    ([m, seed]) => {
      localStorage.setItem("kaffe.mode", m);
      localStorage.setItem("kaffe.welcomed", "1");
      if (localStorage.getItem("seeded")) return;
      localStorage.setItem("seeded", "1");
      for (const [key, value] of Object.entries(JSON.parse(seed))) localStorage.setItem(key, JSON.stringify(value));
    },
    [mode, JSON.stringify(data)] as const,
  );
  await page.goto("/");
  return page;
}

const stored = (page: Page, key: string) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? "[]") as Record<string, unknown>[], key);
const names = async (page: Page, key: string, field = "name") => (await stored(page, key)).map((x) => x[field]).sort();

async function merge(page: Page, data: Record<string, unknown[]>) {
  await page.getByRole("button", { name: en["menu.label"] }).filter({ visible: true }).click();
  await page.getByRole("menuitem", { name: en["backup.title"] }).click();
  const dialog = page.getByRole("dialog", { name: en["backup.title"] });
  const text = JSON.stringify({ kind: "kaffe.backup", version: 1, data });
  await page.locator('input[type="file"][accept*=".txt"]').setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await dialog.getByRole("button", { name: en["backup.merge"], exact: true }).click();
  await expect(dialog.getByText(en["backup.merged"])).toBeVisible();
}

const library = async (page: Page) => {
  await page.getByTestId("mode-bar").getByRole("tab", { name: en["library.title"] }).click();
  return page.getByTestId("library-layer");
};

async function rowMenu(page: Page, name: string) {
  const row = page.getByTestId("library-layer").getByTestId("library-row").filter({ hasText: name });
  await row.getByRole("button", { name: en["library.rowMenu"] }).click();
  return row;
}

test("a plan merged in one tab survives a rename in the other", async ({ context }) => {
  const first = await open(context, "roast", { "kaffe.library.v1": [plan("Alpha")] });
  const second = await open(context, "roast", {});
  await library(second);

  await merge(first, { "kaffe.library.v1": [plan("Merged")] });

  const row = await rowMenu(second, "Alpha");
  await row.getByRole("button", { name: en["common.rename"] }).click();
  await row.getByRole("textbox", { name: en["library.renamePrompt"] }).fill("Renamed");
  await row.getByRole("button", { name: en["common.save"] }).click();
  expect(await names(second, "kaffe.library.v1", "curveName")).toEqual(["Merged", "Renamed"]);
});

test("a coffee merged in one tab survives a rename in the other", async ({ context }) => {
  const first = await open(context, "brew", { "kaffe.coffees.v1": [coffee("Alpha")] });
  const second = await open(context, "brew", {});

  await merge(first, { "kaffe.coffees.v1": [coffee("Merged")] });

  const sheet = await openMyCoffees(second);
  await sheet.getByRole("button", { name: /^Alpha/ }).first().click();
  await sheet.getByRole("button", { name: en["coffees.edit"], exact: true }).click();
  await second.getByRole("textbox", { name: en["coffees.name"] }).fill("Renamed");
  expect(await names(second, "kaffe.coffees.v1")).toEqual(["Merged", "Renamed"]);
});

test("a plan deleted in the other tab stays deleted, and a name being typed stays", async ({ context }) => {
  const first = await open(context, "roast", { "kaffe.library.v1": [plan("Alpha"), plan("Bravo")] });
  const second = await open(context, "roast", {});
  const errors: Error[] = [];
  second.on("pageerror", (e) => errors.push(e));
  await library(second);
  const alpha = await rowMenu(second, "Alpha");
  await alpha.getByRole("button", { name: en["common.rename"] }).click();
  await alpha.getByRole("textbox", { name: en["library.renamePrompt"] }).fill("Still typing");

  await library(first);
  const gone = await rowMenu(first, "Bravo");
  await gone.getByRole("button", { name: en["common.delete"], exact: true }).click();
  await gone.getByRole("group", { name: en["common.delete"] }).getByRole("button", { name: en["common.delete"] }).click();

  await expect(second.getByTestId("library-row")).toHaveCount(1);
  await expect(alpha.getByRole("textbox", { name: en["library.renamePrompt"] })).toHaveValue("Still typing");
  await alpha.getByRole("button", { name: en["common.save"] }).click();
  expect(await names(second, "kaffe.library.v1", "curveName")).toEqual(["Still typing"]);
  expect(errors).toEqual([]);
});

test("a lot deleted while it is being edited comes back only if asked", async ({ context }) => {
  const first = await open(context, "roast", { "kaffe.green.v1": [lot("Alpha")] });
  const second = await open(context, "roast", {});
  const panel = await library(second);
  await panel.getByRole("radio", { name: en["library.tabGreen"] }).or(panel.getByRole("button", { name: en["library.tabGreen"] })).or(panel.getByRole("tab", { name: en["library.tabGreen"] })).click();
  await panel.getByRole("button", { name: en["common.edit"] }).click();

  await first.evaluate(() => localStorage.setItem("kaffe.green.v1", "[]"));
  await expect(panel.getByRole("button", { name: en["common.edit"] })).toHaveCount(0);

  second.once("dialog", (d) => void d.dismiss());
  await panel.getByRole("button", { name: en["common.save"] }).click();
  expect(await stored(second, "kaffe.green.v1")).toEqual([]);
});

test("taking the other tab's list writes nothing", async ({ context }) => {
  const first = await open(context, "brew", { "kaffe.coffees.v1": [coffee("Alpha")] });
  const second = await open(context, "brew", {});
  for (const page of [first, second])
    await page.evaluate(() => {
      const w = window as unknown as { writes: string[] };
      w.writes = [];
      const set = Storage.prototype.setItem;
      Storage.prototype.setItem = function (key: string, value: string) {
        w.writes.push(key);
        set.call(this, key, value);
      };
    });

  await second.evaluate((list) => localStorage.setItem("kaffe.coffees.v1", list), JSON.stringify([coffee("Alpha"), coffee("Bravo")]));
  const sheet = await openMyCoffees(first);
  await expect(sheet.getByText("Bravo")).toBeVisible();
  const writes = (page: Page) => page.evaluate(() => (window as unknown as { writes: string[] }).writes);
  expect(await writes(first)).toEqual([]);
  expect(await writes(second)).toEqual(["kaffe.coffees.v1"]);
});

test("a running brew timer keeps its recipe when the other tab changes the lists", async ({ context }) => {
  const page = await open(context, "brew", { "kaffe.coffees.v1": [coffee("Alpha")] });
  const errors: Error[] = [];
  page.on("pageerror", (e) => errors.push(e));
  const sheet = await openMyCoffees(page);
  await sheet.getByRole("button", { name: en["coffees.use"], exact: true }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: en["timer.start"] }).filter({ visible: true }).first().click();
  const timer = page.getByRole("dialog").last();
  await expect(timer).toBeVisible();
  const before = await timer.getByText(/\d+ g · \d+ g/).first().innerText();

  const other = await context.newPage();
  await other.goto("/");
  await other.evaluate(() => {
    localStorage.setItem("kaffe.coffees.v1", "[]");
    localStorage.setItem("kaffe.journal.v1", "[]");
  });

  await expect(timer.getByText(/\d+ g · \d+ g/).first()).toHaveText(before);
  expect(errors).toEqual([]);
});

/** Run `click`, which asks a question in `page`; `meanwhile` happens with the question on screen, then it is accepted. */
async function acceptAfter(page: Page, click: () => Promise<void>, meanwhile: () => Promise<unknown>) {
  const answered = new Promise<void>((resolve, reject) => {
    page.once("dialog", (d) => void meanwhile().then(() => d.accept()).then(resolve, reject));
  });
  await Promise.all([answered, click()]);
}

const brew = (id: string) => ({ at: "2026-01-02T08:00:00.000Z", lot: `coffee:${id}`, method: "v60", recipe: "R", doseG: 15, waterG: 250, ratio: 16.7, grind: "medium" });
const write = (page: Page, key: string, list: unknown[]) => page.evaluate(([k, v]) => localStorage.setItem(k, v), [key, JSON.stringify(list)] as const);

const three = [coffee("One"), coffee("Two"), coffee("Three")];
for (const { what, meanwhile, coffees, brews } of [
  {
    what: "merged",
    meanwhile: (other: Page) => merge(other, { "kaffe.coffees.v1": [coffee("Merged")], "kaffe.journal.v1": [brew("Merged")] }),
    coffees: ["Merged", "Three", "Two"],
    brews: ["coffee:Merged"],
  },
  {
    what: "renamed and deleted",
    meanwhile: (other: Page) => write(other, "kaffe.coffees.v1", [coffee("One"), { ...coffee("Two"), name: "Renamed" }]),
    coffees: ["Renamed"],
    brews: [],
  },
  {
    what: "emptied",
    meanwhile: async (other: Page) => {
      await write(other, "kaffe.coffees.v1", []);
      await write(other, "kaffe.journal.v1", []);
    },
    coffees: [],
    brews: [],
  },
]) {
  test(`deleting a coffee keeps what the other tab ${what} while the question was on screen`, async ({ context }) => {
    const seed = what === "emptied" ? { "kaffe.coffees.v1": three, "kaffe.journal.v1": [brew("Two")] } : { "kaffe.coffees.v1": three };
    const first = await open(context, "brew", seed);
    const second = await open(context, "brew", {});
    const sheet = await openMyCoffees(first);
    await sheet.getByRole("button", { name: /^One/ }).first().click();

    await acceptAfter(first, () => sheet.getByRole("button", { name: en["common.delete"], exact: true }).click(), () => meanwhile(second));

    await expect.poll(() => names(first, "kaffe.coffees.v1")).toEqual(coffees);
    expect((await stored(first, "kaffe.journal.v1")).map((e) => e.lot)).toEqual(brews);
  });
}

test("a Replace that runs out of room keeps what the other tab saved while the question was on screen", async ({ context }) => {
  const first = await open(context, "brew", { "kaffe.coffees.v1": [coffee("One")] });
  const second = await open(context, "brew", {});
  await first.evaluate(() => {
    const set = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key: string, value: string) {
      if (key === "kaffe.library.v1" && value.includes("File")) throw new DOMException("full", "QuotaExceededError");
      set.call(this, key, value);
    };
  });
  await first.getByRole("button", { name: en["menu.label"] }).filter({ visible: true }).click();
  await first.getByRole("menuitem", { name: en["backup.title"] }).click();
  const dialog = first.getByRole("dialog", { name: en["backup.title"] });
  const text = JSON.stringify({ kind: "kaffe.backup", version: 1, data: { "kaffe.coffees.v1": [coffee("File")], "kaffe.library.v1": [plan("File")] } });
  await first.locator('input[type="file"][accept*=".txt"]').setInputFiles({ name: "b.json", mimeType: "application/json", buffer: Buffer.from(text) });

  await acceptAfter(
    first,
    () => dialog.getByRole("button", { name: en["backup.replace"], exact: true }).click(),
    () => write(second, "kaffe.coffees.v1", [coffee("One"), coffee("Meanwhile")]),
  );

  await expect(dialog.getByText(en["backup.restoreFailed"])).toBeVisible();
  expect(await names(first, "kaffe.coffees.v1")).toEqual(["Meanwhile", "One"]);
});

const recipe = (name: string) => ({
  id: name, name, method: "v60", coffeeG: 15, ratioN: 16, wantedC: 96, timeS: 180, grind: "medium",
  steps: [{ at: "0:00", title: "Bloom", detail: "Pour 45 g" }],
  createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z",
});

test("saving a recipe deleted in the other tab keeps what it saved while the question was on screen", async ({ context }) => {
  const first = await open(context, "brew", { "kaffe.brew.mine.v1": [recipe("Mine")] });
  const second = await open(context, "brew", {});
  const recipes = await openRecipes(first);
  await recipes.getByRole("button", { name: /Mine/ }).first().click();
  await first.getByRole("button", { name: en["common.edit"], exact: true }).filter({ visible: true }).first().click();
  const sheet = first.getByRole("dialog").last();
  await expect(sheet.getByRole("button", { name: en["common.save"], exact: true })).toBeVisible();
  await write(second, "kaffe.brew.mine.v1", []);
  await expect.poll(() => stored(first, "kaffe.brew.mine.v1")).toEqual([]);

  // With its recipe gone, the open sheet offers to create it.
  const create = sheet.getByRole("button", { name: en["common.create"], exact: true });
  await acceptAfter(first, () => create.click(), () => write(second, "kaffe.brew.mine.v1", [recipe("Other")]));

  await expect.poll(() => names(first, "kaffe.brew.mine.v1")).toEqual(["Mine", "Other"]);
});

test("saving a lot deleted in the other tab keeps what it saved while the question was on screen", async ({ context }) => {
  const first = await open(context, "roast", { "kaffe.green.v1": [lot("Alpha")] });
  const second = await open(context, "roast", {});
  const panel = await library(first);
  await panel.getByRole("radio", { name: en["library.tabGreen"] }).or(panel.getByRole("button", { name: en["library.tabGreen"] })).or(panel.getByRole("tab", { name: en["library.tabGreen"] })).click();
  await panel.getByRole("button", { name: en["common.edit"] }).click();
  await write(second, "kaffe.green.v1", []);
  await expect(panel.getByRole("button", { name: en["common.edit"] })).toHaveCount(0);

  await acceptAfter(first, () => panel.getByRole("button", { name: en["common.save"] }).click(), () => write(second, "kaffe.green.v1", [lot("Other")]));

  await expect.poll(() => names(first, "kaffe.green.v1")).toEqual(["Alpha", "Other"]);
});

/** Open the edit form of the only lot. */
async function editLot(page: Page) {
  const panel = await library(page);
  await panel.getByRole("radio", { name: en["library.tabGreen"] }).or(panel.getByRole("button", { name: en["library.tabGreen"] })).or(panel.getByRole("tab", { name: en["library.tabGreen"] })).click();
  await panel.getByRole("button", { name: en["common.edit"] }).click();
  return panel;
}

const weighed = { ...lot("Alpha"), boughtG: 1000, leftG: 1000 };
const saveButton = (panel: ReturnType<Page["getByTestId"]>) => panel.getByRole("button", { name: en["common.save"] });

for (const { what, field, value, expected } of [
  { what: "another field", field: "green.name", value: "Renamed", expected: { name: "Renamed", leftG: 900 } },
  { what: "the same field", field: "green.leftG", value: "800", expected: { name: "Alpha", leftG: 800 } },
] as const) {
  test(`an open lot form saves over the other tab's change: ${what}`, async ({ context }) => {
    const first = await open(context, "roast", { "kaffe.green.v1": [weighed] });
    const second = await open(context, "roast", {});
    const mine = await editLot(first);
    const theirs = await editLot(second);
    await theirs.getByLabel(en["green.leftG"]).fill("900");
    await saveButton(theirs).click();
    await expect(mine.getByText(en["green.left"].replace("{left}", "900").replace("{bought}", "1000"))).toBeVisible();

    await mine.getByLabel(en[field]).fill(value);
    await saveButton(mine).click();

    expect(await stored(first, "kaffe.green.v1")).toMatchObject([expected]);
  });
}

test("an open lot form keeps the weight deducted after a roast was saved in the other tab", async ({ context }) => {
  const first = await open(context, "roast", { "kaffe.green.v1": [weighed] });
  const second = await open(context, "roast", {});
  const mine = await editLot(first);

  const theirs = await library(second);
  await theirs.getByRole("radio", { name: en["library.tabGreen"] }).or(theirs.getByRole("button", { name: en["library.tabGreen"] })).or(theirs.getByRole("tab", { name: en["library.tabGreen"] })).click();
  await theirs.getByRole("button", { name: en["green.generate"] }).click();
  await second.getByRole("button", { name: en["studio.saveLibrary"] }).filter({ visible: true }).first().click();
  const followUp = second.getByRole("dialog", { name: en["library.deductTitle"] });
  await followUp.getByRole("spinbutton").fill("100");
  await followUp.getByRole("button", { name: en["library.deduct"], exact: true }).click();
  await expect.poll(async () => (await stored(first, "kaffe.green.v1"))[0].leftG).toBe(900);

  await mine.getByLabel(en["green.name"]).fill("Renamed");
  await saveButton(mine).click();

  expect(await stored(first, "kaffe.green.v1")).toMatchObject([{ name: "Renamed", leftG: 900 }]);
});

test("an open recipe sheet keeps the dose the other tab changed", async ({ context }) => {
  const first = await open(context, "brew", { "kaffe.brew.mine.v1": [recipe("Mine")] });
  const second = await open(context, "brew", {});
  const recipes = await openRecipes(first);
  await recipes.getByRole("button", { name: /Mine/ }).first().click();
  await first.getByRole("button", { name: en["common.edit"], exact: true }).filter({ visible: true }).first().click();
  const sheet = first.getByRole("dialog").last();
  await write(second, "kaffe.brew.mine.v1", [{ ...recipe("Mine"), coffeeG: 20 }]);
  await expect.poll(async () => (await stored(first, "kaffe.brew.mine.v1"))[0].coffeeG).toBe(20);

  await sheet.getByLabel(en["sheet.name"]).fill("Renamed");
  await sheet.getByRole("button", { name: en["common.save"], exact: true }).click();

  expect(await stored(first, "kaffe.brew.mine.v1")).toMatchObject([{ name: "Renamed", coffeeG: 20 }]);
});
