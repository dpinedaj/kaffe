import { expect, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";

/** Brew page navigation shared by the specs: the six cards on wide screens (lg+), the six tiles and their sheets on phones. */
type Msg = Record<keyof typeof en, string>;

const wide = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** A message with one `{n}` as a pattern: "{n} recipes" → /^\d+ recipes/. */
export const countPattern = (template: string) => new RegExp(`^${esc(template).replace("\\{n\\}", "\\d+")}`);

/** Make `name` the brewer in use (nothing to do when it already is). */
export async function pickBrewer(page: Page, name: string) {
  if (wide(page)) {
    const card = page.getByTestId("brewer-card");
    await expect(card).toBeVisible();
    if ((await card.getAttribute("data-brewer")) === name) return;
    const chip = card.getByRole("button", { name, exact: true });
    if (await chip.count()) return chip.click();
    await card.locator('button[aria-haspopup="dialog"]').click();
    await card.getByRole("dialog").getByRole("button", { name, exact: true }).click();
    await expect(card).toHaveAttribute("data-brewer", name);
    return;
  }
  const tile = page.getByTestId("tile-brewer");
  await expect(tile).toBeVisible();
  if ((await tile.textContent())?.includes(name)) return;
  await tile.click();
  await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
  await expect(tile).toContainText(name);
}

/** The full coffee (This bag / Profile, every field, Save): "All details" on the Coffee card, or the phone Coffee tile. */
export async function openCoffeeSheet(page: Page, msg: Msg = en) {
  if (wide(page)) await page.getByRole("button", { name: new RegExp(`^${esc(msg["brew.allDetails"])}`) }).click();
  else await page.getByTestId("tile-coffee").click();
  const sheet = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: msg["brew.coffee"], exact: true }) });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** The My coffees sheet: the Coffee card's link, or on phones the link in the Coffee sheet. */
export async function openMyCoffees(page: Page, msg: Msg = en) {
  const link = new RegExp(`^${esc(msg["coffees.tab"])}`);
  if (wide(page)) await page.getByTestId("brew-cards").getByRole("button", { name: link }).click();
  else await (await openCoffeeSheet(page, msg)).getByRole("button", { name: link }).click();
  const sheet = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: msg["coffees.tab"], exact: true }) });
  await expect(sheet).toBeVisible();
  return sheet;
}

/** Desktop: the "N recipes ▾" pill opens the Recipes sheet. */
export async function openRecipes(page: Page, msg: Msg = en) {
  await page.getByRole("button", { name: countPattern(msg["brew.recipesPill"]) }).click();
  const sheet = page.getByRole("dialog").filter({ has: page.getByRole("heading", { name: new RegExp(`^${esc(msg["brew.recipes"])}`) }) });
  await expect(sheet).toBeVisible();
  return sheet;
}
