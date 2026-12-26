import { expect, test, type Page } from "@playwright/test";
import { en } from "../src/i18n/en";
import { es } from "../src/i18n/es";
import { shot } from "./shots";

/**
 * UX crawl: every main screen at phone and desktop width, light and dark, English and Spanish. On each screen:
 * no console errors, nothing wider than the screen, readable text (WCAG AA contrast), a name on every control,
 * tap targets of at least 24 px (WCAG 2.5.8), and (light, English) no button that does nothing.
 */

type Dict = Record<string, string>;
type Theme = "light" | "dark";
type Locale = "en" | "es";
type Ctx = { page: Page; d: Dict; phone: boolean };
type Screen = { name: string; mode: "brew" | "roast"; phoneOnly?: boolean; auditOnly?: boolean; open: (c: Ctx) => Promise<void> };

const DICTS: Record<Locale, Dict> = { en: en as Dict, es: es as Dict };
// The restyle's other looks: KAFFE_COLOURS=latte|cherry|green picks the style, KAFFE_MEDIA="prefers-contrast:more" (or
// reduced transparency) sets that preference, KAFFE_WIDTHS="834" changes the sizes. Unset: the default run.
const COLOURS = process.env.KAFFE_COLOURS;
const MEDIA = process.env.KAFFE_MEDIA;
const WIDTHS = process.env.KAFFE_WIDTHS?.split(",").map(Number) ?? [375, 1440];

async function seed(page: Page, mode: "brew" | "roast", theme: Theme, locale: Locale) {
  await page.emulateMedia({ colorScheme: theme });
  if (MEDIA) {
    const [name, value] = MEDIA.split(":");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-color-scheme", value: theme }, { name, value }] });
  }
  await page.addInitScript(
    ([m, th, l, c]) => {
      if (c) localStorage.setItem("kaffe.colours", c);
      localStorage.setItem("kaffe.mode", m);
      localStorage.setItem("kaffe.locale", l);
      localStorage.setItem("kaffe.theme", th);
      localStorage.setItem("kaffe.welcomed", "1");
    },
    [mode, theme, locale, COLOURS ?? ""] as const,
  );
}

/** The first visible element of a locator (phone and desktop keep both layouts in the DOM). */
async function clickVisible(page: Page, sel: ReturnType<Page["getByRole"]>) {
  // count() does not wait, and a lazy page (Roast) may not be there yet.
  await sel.filter({ visible: true }).first().waitFor({ timeout: 15000 });
  const n = await sel.count();
  for (let i = 0; i < n; i++) {
    const el = sel.nth(i);
    await el.waitFor({ state: "visible", timeout: 5000 }).catch(() => {});
    if (await el.isVisible()) {
      const outerBefore = await el.evaluate((node) => node.outerHTML).catch(() => "");
      const dialogsBefore = await page.locator('dialog, [role="dialog"], [aria-modal="true"]').count();
      const urlBefore = page.url();

      await el.click();
      await page.waitForLoadState("networkidle").catch(() => {});
      await page.waitForTimeout(250);

      const dialogsAfter = await page.locator('dialog, [role="dialog"], [aria-modal="true"]').count();
      const urlAfter = page.url();
      const hadEffect = dialogsAfter > dialogsBefore || urlAfter !== urlBefore;

      // If the clicked target is still visible and unchanged, and the first click had no effect at all (no dialog opened, no page change), retry once with a short timeout.
      if (!hadEffect) {
        const stillVisible = await el.isVisible().catch(() => false);
        if (stillVisible) {
          const outerAfter = await el.evaluate((node) => node.outerHTML).catch(() => "");
          if (outerBefore === outerAfter) {
            await el.click({ timeout: 2000 }).catch(() => {});
            await page.waitForLoadState("networkidle").catch(() => {});
            await page.waitForTimeout(250);
          }
        }
      }
      return;
    }
  }
  throw new Error(`nothing visible for ${sel}`);
}

const btn = (page: Page, name: string | RegExp, exact = true) => page.getByRole("button", { name, exact: typeof name === "string" ? exact : undefined });

const openCoach = async ({ page, d, phone }: Ctx) => {
  await clickVisible(page, btn(page, d["coach.fabLabel"]));
  await expect(page.getByRole("dialog", { name: d["coach.title"] })).toBeVisible();
};

const SCREENS: Screen[] = [
  { name: "brew", mode: "brew", open: async () => {} },
  {
    name: "brew-coffees",
    mode: "brew",
    open: async ({ page, d, phone }) => {
      // The My coffees sheet: the Coffee card's link; on phones, the link in the Coffee tile's sheet.
      if (phone) await clickVisible(page, page.getByTestId("tile-coffee"));
      await clickVisible(page, page.getByRole("button", { name: new RegExp(`^${d["coffees.tab"]}`) }));
    },
  },
  {
    name: "brew-timer",
    mode: "brew",
    open: async ({ page, d }) => {
      await clickVisible(page, btn(page, new RegExp(`^(▶ )?${d["timer.start"]}$`)));
      const dlg = page.getByRole("dialog");
      await dlg.getByRole("button", { name: d["timer.start"], exact: true }).click();
      await page.waitForTimeout(1500);
    },
  },
  { name: "coach", mode: "brew", open: openCoach },
  { name: "more", mode: "brew", open: async ({ page, d }) => clickVisible(page, btn(page, d["menu.label"])) },
  ...((["brew.kitchenSetup", "backup.title"] as const).map(
    (key): Screen => ({
      name: key.replace(".", "-"),
      mode: "brew",
      auditOnly: true, // added for the colour styles; "Save to a folder…" opens a system picker a click test cannot see
      open: async ({ page, d }) => {
        await clickVisible(page, btn(page, d["menu.label"]));
        await page.getByRole("menuitem", { name: new RegExp(`^${d[key]}`) }).click();
        await expect(page.getByRole("dialog")).toBeVisible();
      },
    }),
  )),
  {
    name: "welcome",
    mode: "brew",
    auditOnly: true, // the language already in use is a button that rightly does nothing
    open: async ({ page, d }) => {
      await clickVisible(page, btn(page, d["menu.label"]));
      await page.getByRole("menuitem", { name: new RegExp(`^${d["menu.welcome"]}`) }).click();
    },
  },
  {
    name: "science",
    mode: "brew",
    open: async ({ page, d }) => {
      await clickVisible(page, btn(page, d["science.title"]));
      await expect(page.getByTestId("science-page")).toBeVisible();
    },
  },
  { name: "roast-plan", mode: "roast", open: async () => {} },
  // Plan's long parts live in sheets: the phone tiles open them, on wide screens the cards' links do.
  ...([
    ["flavor", "plan.flavorEdit"],
    ["zonesTab", "plan.editZones"],
    ["result", "plan.fullResult"],
  ] as const).map(
    ([name, key]): Screen => ({
      name: `roast-plan-${name}`,
      mode: "roast",
      open: async ({ page, d, phone }) => {
        if (phone) await clickVisible(page, page.getByTestId(`roast-tile-${name === "zonesTab" ? "zones" : name}`));
        else await clickVisible(page, btn(page, d[key]));
      },
    }),
  ),
  { name: "roast-live", mode: "roast", open: async ({ page, d }) => clickVisible(page, page.getByRole("tab", { name: d["nav.roastMode"] })) },
  { name: "roast-review", mode: "roast", open: async ({ page, d }) => clickVisible(page, page.getByRole("tab", { name: d["nav.review"] })) },
  { name: "roast-library", mode: "roast", open: async ({ page, d }) => clickVisible(page, page.getByTestId("mode-bar").getByRole("tab", { name: d["nav.library"] })) },
  { name: "roast-coach", mode: "roast", open: openCoach },
];

async function openScreen(page: Page, s: Screen, theme: Theme, locale: Locale) {
  await seed(page, s.mode, theme, locale);
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const phone = page.viewportSize()!.width < 1024;
  await s.open({ page, d: DICTS[locale], phone });
  await page.waitForTimeout(400);
}

type Gradient = { id: number; need: number; fg: number[]; opacity: number };
type Finding = { kind: string; detail: string; gradient?: Gradient };

/**
 * The lowest contrast of a marked element against the pixels really painted behind its text: hide the text, take its
 * line box, and blend the text colour over every pixel. Used where a gradient makes the computed backdrops a guess.
 */
async function paintedContrast(page: Page, g: Gradient): Promise<number> {
  const el = page.locator(`[data-ux-contrast="${g.id}"]`);
  await el.scrollIntoViewIfNeeded();
  const clip = await el.evaluate((e: HTMLElement) => {
    e.style.transition = "none";
    e.style.color = "transparent";
    const range = document.createRange();
    range.selectNodeContents(Array.from(e.childNodes).find((n) => n.nodeType === 3 && n.textContent!.trim())!);
    const { x, y, width, height } = range.getClientRects()[0];
    return { x, y, width, height };
  });
  const png = (await page.screenshot({ clip, animations: "disabled" })).toString("base64");
  await el.evaluate((e: HTMLElement) => {
    e.style.color = "";
    e.style.transition = "";
  });
  return page.evaluate(
    async ({ png, fg, opacity }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${png}`;
      await img.decode();
      const cv = document.createElement("canvas");
      cv.width = img.width;
      cv.height = img.height;
      const cx = cv.getContext("2d")!;
      cx.drawImage(img, 0, 0);
      const px = cx.getImageData(0, 0, cv.width, cv.height).data;
      const lum = (c: number[]) => {
        const [r, g, b] = c.map((x) => (x / 255 <= 0.03928 ? x / 255 / 12.92 : ((x / 255 + 0.055) / 1.055) ** 2.4));
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const a = fg[3] * opacity;
      let min = 21;
      for (let i = 0; i < px.length; i += 4) {
        const bg = [px[i], px[i + 1], px[i + 2]];
        const [hi, lo] = [lum(bg.map((v, k) => fg[k] * a + v * (1 - a))), lum(bg)].sort((p, q) => q - p);
        min = Math.min(min, (hi + 0.05) / (lo + 0.05));
      }
      return min;
    },
    { png, fg: g.fg, opacity: g.opacity },
  );
}

/** All checks on the page as it stands. A contrast failure over a gradient is confirmed on the painted pixels. */
async function audit(page: Page): Promise<Finding[]> {
  const found = await readPage(page);
  const scrollY = await page.evaluate(() => window.scrollY);
  const out: Finding[] = [];
  for (const { gradient, ...f } of found) {
    if (!gradient) out.push(f);
    else {
      const painted = await paintedContrast(page, gradient);
      if (painted + 0.005 < gradient.need) out.push({ ...f, detail: `${f.detail} (painted ${painted.toFixed(2)})` });
    }
  }
  await page.evaluate((y) => window.scrollTo(0, y), scrollY);
  return out;
}

async function readPage(page: Page): Promise<Finding[]> {
  return page.evaluate(() => {
    const out: Finding[] = [];
    const vw = document.documentElement.clientWidth;

    // Horizontal overflow of the page itself.
    const over = document.documentElement.scrollWidth - vw;
    if (over > 0) out.push({ kind: "overflow", detail: `page is ${over}px wider than the screen` });

    // ---- colour helpers: any CSS colour (oklch included) through a 1x1 canvas.
    const cv = document.createElement("canvas");
    cv.width = cv.height = 1;
    const cx = cv.getContext("2d", { willReadFrequently: true })!;
    const cache = new Map<string, number[]>();
    const rgba = (c: string): number[] => {
      let v = cache.get(c);
      if (v) return v;
      const m = c.match(/^rgba?\([\d.,\s]+\)$/);
      if (m) {
        // Simple regex fallback or standard parse
      }
      cx.clearRect(0, 0, 1, 1);
      cx.fillStyle = "rgba(0,0,0,0)";
      cx.fillStyle = c;
      cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data;
      v = [d[0], d[1], d[2], d[3] / 255];
      cache.set(c, v);
      return v;
    };
    const blend = (top: number[], bottom: number[]) => {
      const a = top[3];
      return [top[0] * a + bottom[0] * (1 - a), top[1] * a + bottom[1] * (1 - a), top[2] * a + bottom[2] * (1 - a), 1];
    };
    const lum = (c: number[]) => {
      const f = (x: number) => {
        x /= 255;
        return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
    };
    const ratio = (a: number[], b: number[]) => {
      const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
      return (x + 0.05) / (y + 0.05);
    };
    const pageBg = (() => {
      const b = rgba(getComputedStyle(document.body).backgroundColor);
      const h = rgba(getComputedStyle(document.documentElement).backgroundColor);
      return b[3] > 0 ? blend(b, h[3] > 0 ? h : [255, 255, 255, 1]) : h[3] > 0 ? blend(h, [255, 255, 255, 1]) : [255, 255, 255, 1];
    })();

    const opChain = (el: Element) => {
      let o = 1;
      for (let p: Element | null = el; p; p = p.parentElement) o *= parseFloat(getComputedStyle(p).opacity);
      return o;
    };
    const STOP = /(rgba?\([^)]*\)|oklch\([^)]*\)|oklab\([^)]*\)|color\([^)]*\)|#[0-9a-f]{3,8}\b|transparent)/gi;

    /**
     * The colours behind a point, as painted: every layer under the element at that point (siblings such as a sliding
     * pill included), blended from the bottom up. A gradient adds each of its stops as a possible backdrop. Null over
     * an image.
     */
    const backdrops = (el: Element, x: number, y: number): number[][] | null => {
      const stack = document.elementsFromPoint(x, y);
      const at = stack.indexOf(el);
      const under = at >= 0 ? stack.slice(at) : stack;
      let cands: number[][] = [pageBg];
      for (let i = under.length - 1; i >= 0; i--) {
        const p = under[i];
        if (p.tagName === "IMG" || p.tagName === "CANVAS" || p.tagName === "VIDEO") return null;
        const st = getComputedStyle(p);
        if (/url\(/.test(st.backgroundImage)) return null;
        const op = opChain(p);
        const c = rgba(st.backgroundColor);
        if (c[3] > 0) cands = cands.map((b) => blend([c[0], c[1], c[2], c[3] * op], b));
        if (st.backgroundImage !== "none") {
          // Faint washes and sheens (under 20 % alpha) are ignored: they fade across the box, so their strongest stop is not where the text is.
          const stops = (st.backgroundImage.match(STOP) ?? []).map(rgba).filter((s) => s[3] * op >= 0.2);
          if (stops.length) cands = cands.flatMap((b) => [b, ...stops.map((s) => blend([s[0], s[1], s[2], s[3] * op], b))]).slice(0, 24);
        }
      }
      return cands;
    };

    const visible = (el: Element) => {
      const r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) return false;
      return (el as HTMLElement).checkVisibility?.({ opacityProperty: true, visibilityProperty: true }) ?? true;
    };

    // ---- contrast: elements with their own text, measured where the text is painted.
    const seen = new Set<string>();
    const pe = document.createElement("style");
    pe.textContent = "*{pointer-events:auto!important}";
    document.head.append(pe);
    const scrollY0 = window.scrollY;
    for (const el of Array.from(document.body.querySelectorAll("*"))) {
      if (el.closest("[inert], .sr-only, :disabled, [aria-disabled='true']")) continue;
      const node = Array.from(el.childNodes).find((n) => n.nodeType === 3 && n.textContent!.trim().length > 0);
      if (!node || !visible(el)) continue;
      const svg = el instanceof SVGElement;
      const st = getComputedStyle(el);
      const fg = rgba(svg ? st.fill : st.color);
      if (fg[3] === 0) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      let box = range.getClientRects()[0];
      if (!box) continue;
      if (box.bottom < 0 || box.top > window.innerHeight) {
        el.scrollIntoView({ block: "center" });
        box = range.getClientRects()[0];
        if (!box || box.bottom < 0 || box.top > window.innerHeight) continue;
      }
      const x = Math.min(Math.max(box.left + Math.min(6, box.width / 2), 0), window.innerWidth - 1);
      const y = box.top + box.height / 2;
      const hit = document.elementFromPoint(x, y);
      // Covered by something else (a bar or sheet on top): not readable here, nothing to measure.
      if (!hit || !(hit === el || el.contains(hit) || hit.contains(el))) continue;
      const bgs = backdrops(el, x, y);
      const op = opChain(el);
      if (!bgs || op < 0.15) continue;
      const r = Math.min(...bgs.map((bg) => ratio(blend([fg[0], fg[1], fg[2], fg[3] * op], bg), bg)));
      const size = parseFloat(st.fontSize);
      const large = size >= 24 || (size >= 18.66 && parseInt(st.fontWeight) >= 700);
      // A lone symbol (♥, ×, ▾, the (i) mark) is an icon: graphics need 3:1 (WCAG 1.4.11).
      const glyph = /^[^\p{L}\p{N}]{1,2}$|^i$/u.test((node.textContent || "").trim()) && (el.closest("button, a") !== null || el.getAttribute("aria-hidden") === "true");
      const need = large || glyph ? 3 : 4.5;
      if (r + 0.005 < need) {
        const t = (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40);
        const key = `${t}|${r.toFixed(2)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        // A gradient's stops are only possible backdrops: mark the element so the pixels behind it can be measured.
        let gradient: Finding["gradient"];
        if (!svg && bgs.length > 1) {
          el.setAttribute("data-ux-contrast", String(out.length));
          gradient = { id: out.length, need, fg: rgba(st.color), opacity: op };
        }
        out.push({ kind: "contrast", gradient, detail: `${r.toFixed(2)} < ${need} "${t}" <${el.tagName.toLowerCase()}.${String(el.getAttribute("class") ?? "").split(" ").slice(0, 4).join(".")}>` });
      }
    }
    pe.remove();
    window.scrollTo(0, scrollY0);

    // ---- controls: accessible name and target size.
    const CONTROLS =
      "button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=switch], [role=checkbox], [role=link], [role=menuitem], [role=slider], [role=radio]";
    const controls = Array.from(document.querySelectorAll<HTMLElement>(CONTROLS)).filter(
      (el) => !el.closest("[inert], [aria-hidden='true']") && visible(el),
    );
    const name = (el: HTMLElement): string => {
      const by = el.getAttribute("aria-labelledby");
      const fromIds = by ? by.split(/\s+/).map((id) => document.getElementById(id)?.textContent ?? "").join(" ") : "";
      const labels = "labels" in el && (el as HTMLInputElement).labels ? Array.from((el as HTMLInputElement).labels!).map((l) => l.textContent).join(" ") : "";
      const alt = Array.from(el.querySelectorAll("img[alt], svg title")).map((i) => i.getAttribute("alt") ?? i.textContent).join(" ");
      return [el.getAttribute("aria-label"), fromIds, labels, el.innerText, alt, el.getAttribute("title")].filter(Boolean).join(" ").trim();
    };
    const rects = controls.map((el) => el.getBoundingClientRect());
    controls.forEach((el, i) => {
      if (!name(el)) out.push({ kind: "name", detail: `<${el.tagName.toLowerCase()}${el.getAttribute("type") ? ` type=${el.getAttribute("type")}` : ""}> has no accessible name: ${el.outerHTML.slice(0, 120)}` });
      // Target size: inline links in a sentence are exempt; so are controls clipped to nothing (visually hidden inputs).
      if (el.tagName === "A" && el.closest("p, li") && getComputedStyle(el).display === "inline") return;
      const r = rects[i];
      if (r.width >= 23.5 && r.height >= 23.5) return;
      const st = getComputedStyle(el);
      // A ::before laid over the control widens what a tap hits.
      const bf = getComputedStyle(el, "::before");
      if (bf.content !== "none" && bf.position === "absolute") {
        const grow = (v: string) => Math.max(0, -parseFloat(v) || 0);
        if (r.width + grow(bf.left) + grow(bf.right) >= 23.5 && r.height + grow(bf.top) + grow(bf.bottom) >= 23.5) return;
      }
      if (st.opacity === "0" || r.width <= 2 || r.height <= 2) return;
      // Spacing exception: a 24 px circle on its centre touches no other target.
      const cxp = r.left + r.width / 2;
      const cyp = r.top + r.height / 2;
      const crowded = rects.some((o, j) => {
        if (j === i || controls[j].contains(el) || el.contains(controls[j])) return false;
        const dx = Math.max(o.left - cxp, 0, cxp - o.right);
        const dy = Math.max(o.top - cyp, 0, cyp - o.bottom);
        const small = o.width < 23.5 || o.height < 23.5;
        const dist = small ? Math.hypot(o.left + o.width / 2 - cxp, o.top + o.height / 2 - cyp) : Math.hypot(dx, dy);
        return dist < (small ? 24 : 12);
      });
      if (crowded) out.push({ kind: "target", detail: `${Math.round(r.width)}×${Math.round(r.height)} "${name(el)}" <${el.tagName.toLowerCase()}>` });
    });
    return out;
  });
}

function report(where: string, findings: Finding[], errors: string[]) {
  const all = [...errors.map((e) => ({ kind: "console", detail: e })), ...findings];
  if (all.length) console.log(`\n### ${where}\n` + all.map((f) => `  [${f.kind}] ${f.detail}`).join("\n"));
  expect.soft(all, where).toEqual([]);
}

function trackErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 200));
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message.slice(0, 200)}`));
  return errors;
}

for (const width of WIDTHS)
  for (const theme of ["light", "dark"] as const)
    for (const locale of ["en", "es"] as const)
      test.describe(`ux crawl ${width} ${theme} ${locale}`, () => {
        test.use({ viewport: { width, height: width < 1024 ? 812 : 900 } });
        for (const s of SCREENS) {
          if (s.phoneOnly && width >= 1024) continue;
          test(s.name, async ({ page }) => {
            const errors = trackErrors(page);
            await openScreen(page, s, theme, locale);
            report(`${s.name} ${width} ${theme} ${locale}`, await audit(page), errors);
            await shot(page, `ux-${s.name}-${width}-${theme}-${locale}`);
          });
        }
      });

/**
 * Dead buttons (light, English): click every visible button on the screen; each must change something (the DOM, a
 * scroll, the focus, the address, a download, a file picker or a dialog). Earlier clicks can leave the screen in a
 * state where a button has nothing left to do (a layer already open), so every suspect is clicked again on a freshly
 * opened screen before it is reported.
 */
for (const width of WIDTHS)
  test.describe(`dead buttons ${width}`, () => {
    test.use({ viewport: { width, height: width < 1024 ? 812 : 900 } });
    for (const s of SCREENS) {
      if (s.auditOnly || (s.phoneOnly && width >= 1024)) continue;
      test(s.name, async ({ page }) => {
        test.setTimeout(600_000);
        page.on("dialog", (d) => void d.dismiss());
        const tag = () =>
          page.evaluate(() => {
            let n = 0;
            for (const b of Array.from(document.querySelectorAll<HTMLElement>("button, [role=button], [role=tab], [role=switch]"))) {
              const r = b.getBoundingClientRect();
              if (!r.width || !r.height || b.closest("[inert], [aria-hidden='true']") || (b as HTMLButtonElement).disabled) continue;
              b.dataset.uxBtn = String(n++);
            }
            return n;
          });
        const shown = () => page.evaluate(() => Array.from(document.querySelectorAll<HTMLElement>("[data-ux-btn]")).filter((b) => b.checkVisibility()).length);
        const modals = () => page.locator('[aria-modal="true"]').count();
        const reopen = async () => {
          await page.goto("about:blank");
          await openScreen(page, s, "light", "en");
          return tag();
        };

        /** Click tagged button i once: "skip" (not clickable, selected, or off limits), "alive" or "dead". */
        async function probe(i: number): Promise<{ result: "skip" | "alive" | "dead"; what: string; leftScreen: boolean }> {
          const b = page.locator(`[data-ux-btn="${i}"]`);
          if (!(await b.count()) || !(await b.isVisible())) return { result: "skip", what: "", leftScreen: false };
          // The selected tab, segment or toggle state: clicking it again does nothing by design.
          if (await b.evaluate((el) => ["aria-pressed", "aria-selected", "aria-checked"].some((a) => el.getAttribute(a) === "true") || el.hasAttribute("aria-current")))
            return { result: "skip", what: "", leftScreen: false };
          const what = await b.evaluate((el) => `${(el.getAttribute("aria-label") || el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 40)} ⟨${el.outerHTML.slice(0, 110)}⟩`);
          // Leave the app alone where a click hands off to the system or wipes data.
          if (/^(Delete|Remove|Reset|Erase|Clear all|Listen|Connect)/i.test(what)) return { result: "skip", what, leftScreen: false };
          const focusBefore = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80) ?? "");
          await page.evaluate(() => {
            const w = window as unknown as { __ux: number; __uxObs?: MutationObserver };
            w.__ux = 0;
            w.__uxObs?.disconnect();
            w.__uxObs = new MutationObserver((m) => (w.__ux += m.length));
            w.__uxObs.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
            document.addEventListener("scroll", () => (w.__ux += 1), { capture: true, once: true });
          });
          const url = page.url();
          let side = false;
          const onSide = () => (side = true);
          page.once("download", onSide);
          page.once("filechooser", onSide);
          page.once("popup", onSide);
          try {
            await b.click({ timeout: 2000 });
          } catch {
            return { result: "skip", what, leftScreen: false }; // covered or moved: not this check's business
          } finally {
            await page.waitForTimeout(350);
            page.off("download", onSide);
            page.off("filechooser", onSide);
            page.off("popup", onSide);
          }
          const changed = await page
            .evaluate(
              ([f, i]) => {
                const a = document.activeElement as HTMLElement | null;
                const moved = !!a && a !== document.body && a.dataset.uxBtn !== String(i) && a.outerHTML.slice(0, 80) !== f;
                return (window as unknown as { __ux: number }).__ux + (moved ? 1 : 0);
              },
              [focusBefore, i] as const,
            )
            .catch(() => 1);
          // Language and theme switch the whole page: start the screen again as it was.
          const leftScreen = page.url() !== url || /^(Language|Theme)\b/.test(what);
          return { result: changed || side || page.url() !== url ? "alive" : "dead", what, leftScreen };
        }

        const count = await reopen();
        const baseModals = await modals();
        const baseShown = await shown();
        const suspects: number[] = [];
        for (let i = 0; i < count; i++) {
          const { result, leftScreen } = await probe(i);
          if (result === "dead") suspects.push(i);
          if (leftScreen) {
            await reopen();
            continue;
          }
          if (result !== "alive") continue;
          // Close what the click opened; reopen the screen only when it is gone.
          for (let k = 0; k < 2 && (await modals()) > baseModals; k++) {
            await page.keyboard.press("Escape");
            await page.waitForTimeout(200);
          }
          if ((await modals()) > baseModals || (await shown()) < baseShown * 0.7) await reopen();
        }
        const dead: string[] = [];
        for (const i of suspects) {
          await reopen();
          const again = await probe(i);
          if (again.result === "dead") dead.push(again.what || `#${i}`);
        }
        if (dead.length) console.log(`\n### dead buttons ${s.name} ${width}\n  ${dead.join("\n  ")}`);
        expect.soft(dead, `dead buttons on ${s.name} at ${width}`).toEqual([]);
      });
    }
  });
