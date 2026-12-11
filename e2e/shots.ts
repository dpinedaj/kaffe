import type { Locator, Page } from "@playwright/test";

/** Optional review screenshots: written only when KAFFE_SHOTS names a directory (never inside the repo by default). */
export async function shot(target: Page | Locator, name: string) {
  const dir = process.env.KAFFE_SHOTS;
  if (dir) await target.screenshot({ path: `${dir}/${name}.png` });
}
