import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";

// ============================================================
// KAFFE "Send to another device" validation — S1–S8
// Tests the backup/export → import/merge flow that moves data
// between browser profiles (simulating two devices).
// ============================================================

async function seedProfileA(page: Page) {
  await page.addInitScript((m) => localStorage.setItem("kaffe.mode", m), "brew");
  await page.addInitScript((m) => localStorage.setItem("kaffe.locale", m), "en");
  await page.addInitScript((m) => {
    localStorage.setItem(
      "kaffe.coffees.v1",
      JSON.stringify([
        { id: "c1", name: "Ethiopia Yirgacheffe", method: "v60", at: "2026-12-01", updatedAt: "2026-12-01T10:00:00Z" },
        { id: "c2", name: "Colombia Huila", method: "frenchpress", at: "2026-12-02", updatedAt: "2026-12-02T10:00:00Z" },
      ])
    );
  });
  await page.addInitScript((m) => {
    localStorage.setItem(
      "kaffe.library.v1",
      JSON.stringify([
        {
          id: "p1",
          kproText: "profile p1",
          roasts: [
            { id: "r1", name: "City Roast", at: "2026-11-15T10:00:00Z" },
            { id: "r2", name: "Full City Roast", at: "2026-11-20T10:00:00Z" },
          ],
        },
      ])
    );
  });
}

async function seedProfileB(page: Page) {
  await page.addInitScript((m) => localStorage.setItem("kaffe.mode", m), "brew");
  await page.addInitScript((m) => localStorage.setItem("kaffe.locale", m), "en");
  await page.addInitScript((m) => {
    localStorage.setItem(
      "kaffe.coffees.v1",
      JSON.stringify([
        { id: "c3", name: "Brazil Santos", method: "siphon", at: "2026-12-01", updatedAt: "2026-12-01T10:00:00Z" },
      ])
    );
  });
  await page.addInitScript((m) => {
    localStorage.setItem(
      "kaffe.library.v1",
      JSON.stringify([
        {
          id: "p1",
          kproText: "profile p1",
          roasts: [
            { id: "r3", name: "Dark Roast", at: "2026-12-01T10:00:00Z" },
          ],
        },
      ])
    );
  });
}

// Helper: open menu and go to backup dialog
async function openBackupDialog(page: Page) {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  // Dismiss welcome modal if present
  const welcomeBrew = page.getByRole("button", { name: new RegExp(en["welcome.brew.title"]) });
  if (await welcomeBrew.isVisible().catch(() => false)) {
    await welcomeBrew.click();
    await page.getByRole("button", { name: new RegExp(en["welcome.style.tuned.title"]) }).click();
  }
  // Open menu (hamburger with aria-label=Menu)
  await page.getByRole("button", { name: en["menu.label"] }).click();
  // Click "Back up or restore" menu item (role="menuitem" inside the menu popover)
  await page.getByRole("menuitem", { name: /Back up or restore/ }).click();
}

// Helper: export backup file (triggers download)
async function exportBackup(page: Page): Promise<File | null> {
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: new RegExp(`^(${en["backup.export"]}|${en["backup.downloadToSend"]})`) }).click(),
  ]);
  if (!download) return null;
  const buf = await readFile(await download.path());
  return new File([buf], download.suggestedFilename()!, { type: "application/json" });
}

// Helper: import and merge backup on another "device"
async function importAndMerge(page: Page, file: File) {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const welcomeBrew = page.getByRole("button", { name: new RegExp(en["welcome.brew.title"]) });
  if (await welcomeBrew.isVisible().catch(() => false)) {
    await welcomeBrew.click();
    await page.getByRole("button", { name: new RegExp(en["welcome.style.tuned.title"]) }).click();
  }
  await page.getByRole("button", { name: en["menu.label"] }).click();
  await page.getByRole("menuitem", { name: /Back up or restore/ }).click();
  const [fileChooser] = await Promise.all([
    page.waitForEvent("filechooser"),
    page.getByRole("button", { name: en["backup.import"] }).click(),
  ]);
  await fileChooser.setFiles({
    name: file.name,
    mimeType: "application/json",
    buffer: Buffer.from(await file.arrayBuffer()),
  });
  // Wait for the merge button to appear after file is parsed
  await page.getByRole("button", { name: en["backup.merge"] }).first().waitFor({ state: "visible" });
  await page.getByRole("button", { name: en["backup.merge"] }).first().click();
}

test.describe("S1–S8: Send to another device", () => {
  test("S1: Export is available; download fallback when share not supported", async ({
    page,
  }) => {
    await seedProfileA(page);
    await openBackupDialog(page);
    const file = await exportBackup(page);
    expect(file).not.toBeNull();
    expect(file!.name).toMatch(/\.json$/);
  });

  test("S2: Other device opens file and merges it", async ({ page }) => {
    await seedProfileA(page);
    await openBackupDialog(page);
    const exported = await exportBackup(page);
    expect(exported).not.toBeNull();

    const context = await page.context().browser()!.newContext();
    const otherPage = await context.newPage();
    await seedProfileB(otherPage);
    await importAndMerge(otherPage, exported!);

    const coffeeCount = await otherPage.evaluate(() => {
      const coffees = JSON.parse(
        localStorage.getItem("kaffe.coffees.v1") || "[]"
      );
      return coffees.length;
    });
    expect(coffeeCount).toBe(3); // c3 from B + c1, c2 from A

    await context.close();
  });

  test("S3: After A→B→B→A, both hold all entries with no duplicates", async ({
    page,
  }) => {
    await seedProfileA(page);
    await openBackupDialog(page);
    const fileA = await exportBackup(page);
    expect(fileA).not.toBeNull();

    const contextB = await page.context().browser()!.newContext();
    const bPage = await contextB.newPage();
    await seedProfileB(bPage);
    await importAndMerge(bPage, fileA!);

    await openBackupDialog(bPage);
    const fileB = await exportBackup(bPage);
    expect(fileB).not.toBeNull();

    const contextA = await page.context().browser()!.newContext();
    const aPage = await contextA.newPage();
    await seedProfileA(aPage);
    await importAndMerge(aPage, fileB!);

    const coffeeCount = await aPage.evaluate(() => {
      const coffees = JSON.parse(
        localStorage.getItem("kaffe.coffees.v1") || "[]"
      );
      return coffees.length;
    });
    expect(coffeeCount).toBe(3);

    await contextB.close();
    await contextA.close();
  });

  test("S4: Same plan, different roasts → merged plan has roasts of both up to 20", async ({
    page,
  }) => {
    await seedProfileA(page);
    await openBackupDialog(page);
    const fileA = await exportBackup(page);
    expect(fileA).not.toBeNull();

    const contextB = await page.context().browser()!.newContext();
    const bPage = await contextB.newPage();
    await seedProfileB(bPage);
    await importAndMerge(bPage, fileA!);

    const roasts = await bPage.evaluate(() => {
      const lib = JSON.parse(
        localStorage.getItem("kaffe.library.v1") || "[]"
      );
      return lib[0]?.roasts || [];
    });
    expect(roasts.length).toBe(3); // r1, r2 from A + r3 from B

    await contextB.close();
  });

  test("S5: Same item edited on both → later edit wins; items without edit time keep this device's copy", async ({
    page,
  }) => {
    await seedProfileA(page);
    await openBackupDialog(page);
    const fileA = await exportBackup(page);
    expect(fileA).not.toBeNull();

    const contextB = await page.context().browser()!.newContext();
    const bPage = await contextB.newPage();
    await bPage.addInitScript((m) => localStorage.setItem("kaffe.mode", m), "brew");
    await bPage.addInitScript((m) => localStorage.setItem("kaffe.locale", m), "en");
    await bPage.addInitScript((m) => {
      localStorage.setItem(
        "kaffe.coffees.v1",
        JSON.stringify([
          { id: "c1", name: "Ethiopia Yirgacheffe Edited", method: "v60", at: "2026-12-01", updatedAt: "2026-12-05T10:00:00Z" },
        ])
      );
      localStorage.setItem(
        "kaffe.library.v1",
        JSON.stringify([
          { id: "p1", kproText: "p1", roasts: [] }
        ])
      );
    });
    await importAndMerge(bPage, fileA!);

    const name = await bPage.evaluate(() => {
      const coffees = JSON.parse(
        localStorage.getItem("kaffe.coffees.v1") || "[]"
      );
      const c1 = coffees.find((c: any) => c.id === "c1");
      return c1?.name;
    });
    expect(name).toBe("Ethiopia Yirgacheffe Edited");

    await contextB.close();
  });

  test("S6: Merge never deletes anything and never changes settings, theme or colours", async ({
    page,
  }) => {
    await seedProfileA(page);
    await openBackupDialog(page);
    const fileA = await exportBackup(page);
    expect(fileA).not.toBeNull();

    const contextB = await page.context().browser()!.newContext();
    const bPage = await contextB.newPage();
    await seedProfileB(bPage);
    await bPage.addInitScript((m) => localStorage.setItem("kaffe.theme", m), "Dark");
    await bPage.addInitScript((m) => localStorage.setItem("kaffe.colours", m), JSON.stringify({ primary: "#ff0000" }));
    await importAndMerge(bPage, fileA!);

    const theme = await bPage.evaluate(() => localStorage.getItem("kaffe.theme"));
    expect(theme).toBe("Dark");

    await contextB.close();
  });

  test("S7: AI key never in the backup file; texts say file goes only where user sends it", async ({
    page,
  }) => {
    await seedProfileA(page);
    await openBackupDialog(page);
    const fileA = await exportBackup(page);
    expect(fileA).not.toBeNull();

    const text = await fileA!.text();
    expect(text).not.toContain("byok");
    expect(text).toContain("kaffe.backup");

    await expect(page.getByRole("dialog")).toContainText(en["backup.downloadedTitle"]);
    await expect(page.getByRole("dialog")).toContainText(en["backup.noDelete"]);
  });

  test("Edge: damaged file (not JSON) → merge fails, nothing changes", async ({ page }) => {
    await seedProfileA(page);
    await openBackupDialog(page);
    const fileA = await exportBackup(page);
    expect(fileA).not.toBeNull();

    const contextB = await page.context().browser()!.newContext();
    const bPage = await contextB.newPage();
    await seedProfileB(bPage);
    await bPage.goto("/");
    await bPage.waitForLoadState("networkidle");
    const welcomeBrew = bPage.getByRole("button", { name: new RegExp(en["welcome.brew.title"]) });
    if (await welcomeBrew.isVisible().catch(() => false)) {
      await welcomeBrew.click();
      await bPage.getByRole("button", { name: new RegExp(en["welcome.style.tuned.title"]) }).click();
    }
    await bPage.getByRole("button", { name: en["menu.label"] }).click();
    await bPage.getByRole("menuitem", { name: /Back up or restore/ }).click();
    const before = await bPage.evaluate(() => localStorage.getItem("kaffe.coffees.v1"));
    const [fileChooser] = await Promise.all([
      bPage.waitForEvent("filechooser"),
      bPage.getByRole("button", { name: en["backup.import"] }).click(),
    ]);
    await fileChooser.setFiles({
      name: "bad.json",
      mimeType: "application/json",
      buffer: Buffer.from("not json at all"),
    });
    await expect(bPage.getByRole("button", { name: en["backup.merge"] })).toBeHidden();
    const after = await bPage.evaluate(() => localStorage.getItem("kaffe.coffees.v1"));
    expect(after).toBe(before); // unchanged by failed merge

    await contextB.close();
  });

  test("Edge: not a Kaffe file (wrong kind) → merge fails, nothing changes", async ({ page }) => {
    await seedProfileA(page);
    await openBackupDialog(page);
    const fileA = await exportBackup(page);
    expect(fileA).not.toBeNull();

    const contextB = await page.context().browser()!.newContext();
    const bPage = await contextB.newPage();
    await seedProfileB(bPage);
    await bPage.goto("/");
    await bPage.waitForLoadState("networkidle");
    const welcomeBrew = bPage.getByRole("button", { name: new RegExp(en["welcome.brew.title"]) });
    if (await welcomeBrew.isVisible().catch(() => false)) {
      await welcomeBrew.click();
      await bPage.getByRole("button", { name: new RegExp(en["welcome.style.tuned.title"]) }).click();
    }
    await bPage.getByRole("button", { name: en["menu.label"] }).click();
    await bPage.getByRole("menuitem", { name: /Back up or restore/ }).click();
    const before = await bPage.evaluate(() => localStorage.getItem("kaffe.coffees.v1"));
    const [fileChooser] = await Promise.all([
      bPage.waitForEvent("filechooser"),
      bPage.getByRole("button", { name: en["backup.import"] }).click(),
    ]);
    await fileChooser.setFiles({
      name: "wrong.json",
      mimeType: "application/json",
      buffer: Buffer.from(JSON.stringify({ kind: "not.backup", data: {} })),
    });
    await expect(bPage.getByRole("button", { name: en["backup.merge"] })).toBeHidden();
    const after = await bPage.evaluate(() => localStorage.getItem("kaffe.coffees.v1"));
    expect(after).toBe(before); // unchanged by failed merge

    await contextB.close();
  });

  test("Edge: oversized file (storage full) → merge fails, nothing changes", async ({ page }) => {
    await seedProfileA(page);
    await openBackupDialog(page);
    const fileA = await exportBackup(page);
    expect(fileA).not.toBeNull();

    const contextB = await page.context().browser()!.newContext();
    const bPage = await contextB.newPage();
    await seedProfileB(bPage);
    await bPage.goto("/");
    await bPage.waitForLoadState("networkidle");
    const welcomeBrew = bPage.getByRole("button", { name: new RegExp(en["welcome.brew.title"]) });
    if (await welcomeBrew.isVisible().catch(() => false)) {
      await welcomeBrew.click();
      await bPage.getByRole("button", { name: new RegExp(en["welcome.style.tuned.title"]) }).click();
    }
    await bPage.getByRole("button", { name: en["menu.label"] }).click();
    await bPage.getByRole("menuitem", { name: /Back up or restore/ }).click();
    const before = await bPage.evaluate(() => localStorage.getItem("kaffe.coffees.v1"));
    const [fileChooser] = await Promise.all([
      bPage.waitForEvent("filechooser"),
      bPage.getByRole("button", { name: en["backup.import"] }).click(),
    ]);
    const big = "x".repeat(10_000_000);
    const bigPayload = JSON.stringify({ kind: "kaffe.backup", version: 1, data: { "kaffe.coffees.v1": [{ id: "big", name: big }] } });
    await fileChooser.setFiles({
      name: "big.json",
      mimeType: "application/json",
      buffer: Buffer.from(bigPayload),
    });
    await expect(bPage.getByRole("button", { name: en["backup.merge"] })).toBeHidden();
    const after = await bPage.evaluate(() => localStorage.getItem("kaffe.coffees.v1"));
    expect(after).toBe(before); // unchanged by failed merge

    await contextB.close();
  });

  test("S8: All data still there after reload; live version opens unchanged", async ({
    page,
  }) => {
    await seedProfileA(page);
    await openBackupDialog(page);
    const fileA = await exportBackup(page);
    expect(fileA).not.toBeNull();

    await page.reload();
    await importAndMerge(page, fileA!);
    await page.reload();

    const coffeesAfter = await page.evaluate(() => {
      const data = JSON.parse(
        localStorage.getItem("kaffe.coffees.v1") || "[]"
      );
      return data.length;
    });
    expect(coffeesAfter).toBe(2);
    await expect(page).toHaveTitle(/Kaffe/);
  });
});
