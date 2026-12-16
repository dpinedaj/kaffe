import type { MessageKey } from "../../i18n/en";
import { translate, type Locale } from "../../i18n/translate";
import { REPO_URL } from "../../shared/lib/sponsor";
import { BREW_METHODS, formatBrewTime, techniquesFor, type BrewMethod, type BrewRecipe } from "./brewCatalogue";
import { recommendBrew } from "./brewRecommend";
import { cardLink } from "./shareRecipe";

/**
 * Static recipe pages (KAF-36): one page per built-in and community recipe, a /recipes/ index,
 * Open Graph images, sitemap.xml and robots.txt. Everything here is a pure function; vite/recipe-pages.ts
 * loads this module, writes the files at build time and rasterises the SVG cards to PNG.
 *
 * Layout under the site root: recipes/<method>/<id>/ (English), es/recipes/<method>/<id>/ (Spanish),
 * recipes/<method>/<id>/og.png (shared by both languages: the card holds only a name and numbers).
 */

export const DEFAULT_SITE_URL = "https://dpinedaj.github.io/kaffe/";
export const DOCS_REFERENCES_URL = `${REPO_URL}/blob/main/docs/BREW.md#references`;
export const LOCALES_RENDERED: Locale[] = ["en", "es"];

export interface PageRecipe {
  method: BrewMethod;
  methodName: string;
  /** Technique id, or "standard" for a method whose card has no named recipe. */
  id: string;
  name: string;
  blurb: string;
  card: BrewRecipe;
  community: boolean;
  contributor?: string;
  /** Where the numbers come from: the contributor's link, or the docs reference list. */
  sourceUrl: string;
  /** Credit line ("WBrC 2024 · Jane Doe"). */
  credit: string;
}

type Tr = (key: MessageKey, vars?: Record<string, string | number>) => string;
const tr = (locale: Locale): Tr => (key, vars) => translate(locale, key, vars);

/** Every recipe that gets a page, with its card built the way the Brew screen builds it (medium roast, rested, sea level). */
export function collectRecipes(locale: Locale = "en"): PageRecipe[] {
  const out: PageRecipe[] = [];
  for (const info of BREW_METHODS) {
    const techs = techniquesFor(info.id, locale);
    const list = techs.length ? techs : [undefined];
    for (const tech of list) {
      const card = recommendBrew({
        method: info.id,
        roastStyle: "medium",
        drinkPlan: "rest",
        daysSinceRoast: 10,
        technique: tech?.id,
        locale,
      });
      out.push({
        method: info.id,
        methodName: info.name,
        id: tech?.id ?? "standard",
        name: tech ? tech.name : info.name,
        blurb: tech ? tech.blurb : info.blurb,
        card,
        community: Boolean(tech?.community),
        contributor: tech?.contributor,
        sourceUrl: tech?.sourceUrl ?? DOCS_REFERENCES_URL,
        credit: card.origin ?? "Kaffe",
      });
    }
  }
  return out;
}

export function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}

/** JSON for a <script type="application/ld+json">: "<" is escaped so the data can never close the tag. */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, "\\u003c");
}

const ensureSlash = (url: string) => (url.endsWith("/") ? url : `${url}/`);

/** Path of a recipe page from the site root, with a trailing slash. */
export function recipePath(r: Pick<PageRecipe, "method" | "id">, locale: Locale): string {
  return `${locale === "es" ? "es/" : ""}recipes/${r.method}/${r.id}/`;
}

export const indexPath = (locale: Locale) => `${locale === "es" ? "es/" : ""}recipes/`;
export const ogImagePath = (r: Pick<PageRecipe, "method" | "id">) => `recipes/${r.method}/${r.id}/og.png`;

/** "PT2M30S" */
export function isoDuration(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return `PT${h ? `${h}H` : ""}${m ? `${m}M` : ""}${sec || (!h && !m) ? `${sec}S` : ""}`;
}

function numbers(r: PageRecipe) {
  const c = r.card;
  return {
    dose: `${c.coffeeG} g`,
    water: `${c.waterG} g`,
    ratio: c.ratio,
    temp: `${c.kettleC} °C`,
    time: formatBrewTime(c.timeS),
  };
}

export function recipeDescription(r: PageRecipe, locale: Locale): string {
  const n = numbers(r);
  return tr(locale)("recipePage.metaDesc", {
    name: r.name,
    method: r.methodName,
    dose: n.dose,
    water: n.water,
    ratio: n.ratio,
    temp: n.temp,
    time: n.time,
  });
}

/** schema.org Recipe. */
export function recipeJsonLd(r: PageRecipe, locale: Locale, siteUrl: string): Record<string, unknown> {
  const t = tr(locale);
  const base = ensureSlash(siteUrl);
  const c = r.card;
  const ingredients = [
    t("recipePage.ingGround", { g: c.coffeeG }),
    t("recipePage.ingWater", { g: c.waterG, c: c.kettleC }),
  ];
  if (c.bypassG) ingredients.push(t("recipePage.ingBypass", { g: c.bypassG }));
  return {
    "@context": "https://schema.org",
    "@type": "Recipe",
    name: `${r.name} · ${r.methodName}`,
    description: recipeDescription(r, locale),
    inLanguage: locale,
    image: [`${base}${ogImagePath(r)}`],
    url: `${base}${recipePath(r, locale)}`,
    author: r.community && r.contributor
      ? { "@type": "Person", name: r.contributor, url: `https://github.com/${r.contributor}` }
      : { "@type": "Organization", name: "Kaffe", url: base },
    isBasedOn: r.sourceUrl,
    recipeCategory: "Coffee",
    recipeCuisine: "Specialty coffee",
    keywords: `${r.methodName}, ${r.name}, coffee recipe`,
    recipeYield: t("recipePage.yield"),
    totalTime: isoDuration(c.timeS),
    cookTime: isoDuration(c.timeS),
    recipeIngredient: ingredients,
    tool: [{ "@type": "HowToTool", name: r.methodName }],
    recipeInstructions: c.steps.map((s, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      name: `${s.at} ${s.title}`.trim(),
      text: s.detail || s.title,
    })),
  };
}

const CSS = `*{box-sizing:border-box}body{margin:0;background:#060a09;color:#ecf3ef;font:16px/1.5 -apple-system,BlinkMacSystemFont,"Segoe UI",Inter,Roboto,sans-serif}main{max-width:42rem;margin:0 auto;padding:1.5rem 1rem 4rem}a{color:#6fe0b8}h1{font-size:1.9rem;line-height:1.2;margin:.2rem 0 .4rem}h2{font-size:1.1rem;margin:2rem 0 .6rem}.muted{color:#93a49e}.crumbs{font-size:.9rem}dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(8rem,1fr));gap:.6rem;margin:1rem 0}dl div{background:#111816;border-radius:.9rem;padding:.7rem .9rem}dt{font-size:.75rem;color:#93a49e;text-transform:uppercase;letter-spacing:.04em}dd{margin:.1rem 0 0;font-size:1.25rem;font-weight:600}ol{padding-left:1.2rem}li{margin:.5rem 0}.cta{display:inline-block;margin:1rem 0;padding:.75rem 1.2rem;border-radius:.9rem;background:#f7a35c;color:#2b1400;font-weight:600;text-decoration:none}ul.list{list-style:none;padding:0}ul.list li{margin:.3rem 0}footer{margin-top:3rem;font-size:.85rem}`;

interface PageHead {
  locale: Locale;
  title: string;
  description: string;
  canonical: string;
  image: string;
  alternates: { locale: Locale; url: string }[];
  jsonLd?: Record<string, unknown>;
  type: "article" | "website";
}

function head(h: PageHead): string {
  const ogLocale = h.locale === "es" ? "es_419" : "en_US";
  const alt = h.alternates
    .map((a) => `<link rel="alternate" hreflang="${a.locale}" href="${escapeHtml(a.url)}">`)
    .join("\n");
  const xdef = h.alternates.find((a) => a.locale === "en");
  return `<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#060a09">
<title>${escapeHtml(h.title)}</title>
<meta name="description" content="${escapeHtml(h.description)}">
<link rel="canonical" href="${escapeHtml(h.canonical)}">
${alt}
${xdef ? `<link rel="alternate" hreflang="x-default" href="${escapeHtml(xdef.url)}">` : ""}
<meta property="og:type" content="${h.type}">
<meta property="og:site_name" content="Kaffe">
<meta property="og:locale" content="${ogLocale}">
<meta property="og:title" content="${escapeHtml(h.title)}">
<meta property="og:description" content="${escapeHtml(h.description)}">
<meta property="og:url" content="${escapeHtml(h.canonical)}">
<meta property="og:image" content="${escapeHtml(h.image)}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${escapeHtml(h.title)}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${escapeHtml(h.title)}">
<meta name="twitter:description" content="${escapeHtml(h.description)}">
<meta name="twitter:image" content="${escapeHtml(h.image)}">${h.jsonLd ? `\n<script type="application/ld+json">${jsonForScript(h.jsonLd)}</script>` : ""}`;
}

/** Relative path from a page at `path` back up to the site root: "../../../". */
export function rootFrom(path: string): string {
  return "../".repeat(path.split("/").filter(Boolean).length);
}

function alternatesFor(path: (l: Locale) => string, base: string) {
  return LOCALES_RENDERED.map((l) => ({ locale: l, url: `${base}${path(l)}` }));
}

export function renderRecipePage(r: PageRecipe, locale: Locale, siteUrl: string): string {
  const t = tr(locale);
  const base = ensureSlash(siteUrl);
  const n = numbers(r);
  const c = r.card;
  const path = recipePath(r, locale);
  const root = rootFrom(path);
  const appLink = cardLink(c, root);
  const other: Locale = locale === "en" ? "es" : "en";
  const sourceLabel = r.community ? t("recipePage.communityBy", { user: r.contributor ?? "" }) : t("recipePage.sourceDocs");
  const facts: [string, string][] = [
    [t("recipePage.dose"), n.dose],
    [t("recipePage.water"), n.water],
    [t("recipePage.ratio"), n.ratio],
    [t("recipePage.temp"), n.temp],
    [t("recipePage.time"), n.time],
    [t("recipePage.grind"), t(`grind.${c.grind}` as MessageKey)],
  ];
  if (c.bypassG) facts.splice(2, 0, [t("recipePage.bypass"), `${c.bypassG} g`]);
  const steps = c.steps
    .map((s) => `<li><strong>${escapeHtml(`${s.at} ${s.title}`.trim())}</strong>${s.detail ? ` — ${escapeHtml(s.detail)}` : ""}</li>`)
    .join("\n");
  const title = t("recipePage.metaTitle", { name: r.name, method: r.methodName });
  const headHtml = head({
    locale,
    title,
    description: recipeDescription(r, locale),
    canonical: `${base}${path}`,
    image: `${base}${ogImagePath(r)}`,
    alternates: alternatesFor((l) => recipePath(r, l), base),
    jsonLd: recipeJsonLd(r, locale, base),
    type: "article",
  });
  return `<!doctype html>
<html lang="${locale}">
<head>
${headHtml}
<style>${CSS}</style>
</head>
<body>
<main>
<p class="crumbs"><a href="${root}${indexPath(locale)}">${escapeHtml(t("recipePage.all"))}</a> · <a href="${root}${recipePath(r, other)}" hreflang="${other}" lang="${other}">${escapeHtml(t("recipePage.altLang"))}</a></p>
<p class="muted">${escapeHtml(r.methodName)}${r.community ? ` · ${escapeHtml(t("recipePage.community"))}` : ""}</p>
<h1>${escapeHtml(r.name)}</h1>
<p>${escapeHtml(r.blurb)}</p>
<dl>
${facts.map(([k, v]) => `<div><dt>${escapeHtml(k)}</dt><dd>${escapeHtml(v)}</dd></div>`).join("\n")}
</dl>
<a class="cta" href="${escapeHtml(appLink)}">${escapeHtml(t("recipePage.open"))}</a>
<h2>${escapeHtml(t("recipePage.steps"))}</h2>
<ol>
${steps}
</ol>
<h2>${escapeHtml(t("recipePage.source"))}</h2>
<p>${escapeHtml(r.credit)} · <a href="${escapeHtml(r.sourceUrl)}" rel="noopener">${escapeHtml(sourceLabel)}</a></p>
<footer class="muted">${escapeHtml(t("recipePage.footer"))}</footer>
</main>
</body>
</html>
`;
}

export function renderIndexPage(recipes: PageRecipe[], locale: Locale, siteUrl: string): string {
  const t = tr(locale);
  const base = ensureSlash(siteUrl);
  const path = indexPath(locale);
  const root = rootFrom(path);
  const other: Locale = locale === "en" ? "es" : "en";
  const groups = BREW_METHODS.map((m) => ({ m, list: recipes.filter((r) => r.method === m.id) })).filter((g) => g.list.length);
  const body = groups
    .map(
      (g) => `<h2>${escapeHtml(g.m.name)}</h2>
<ul class="list">
${g.list
  .map((r) => `<li><a href="${root}${recipePath(r, locale)}">${escapeHtml(r.name)}</a>${r.community ? ` <span class="muted">· ${escapeHtml(t("recipePage.community"))}</span>` : ""}</li>`)
  .join("\n")}
</ul>`,
    )
    .join("\n");
  const headHtml = head({
    locale,
    title: t("recipePage.indexTitle"),
    description: t("recipePage.indexDesc", { n: recipes.length }),
    canonical: `${base}${path}`,
    image: `${base}og.png`,
    alternates: alternatesFor(indexPath, base),
    type: "website",
  });
  return `<!doctype html>
<html lang="${locale}">
<head>
${headHtml}
<style>${CSS}</style>
</head>
<body>
<main>
<p class="crumbs"><a href="${root}">Kaffe</a> · <a href="${root}${indexPath(other)}" hreflang="${other}" lang="${other}">${escapeHtml(t("recipePage.altLang"))}</a></p>
<h1>${escapeHtml(t("recipePage.indexH1"))}</h1>
<p>${escapeHtml(t("recipePage.indexIntro"))}</p>
<a class="cta" href="${root}">${escapeHtml(t("recipePage.open"))}</a>
${body}
<footer class="muted">${escapeHtml(t("recipePage.footer"))}</footer>
</main>
</body>
</html>
`;
}

/** Splits text into at most `maxLines` lines of about `maxChars`, ending the last with an ellipsis if cut. */
export function wrapText(text: string, maxChars: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    if (cur && cur.length + 1 + w.length > maxChars) {
      lines.push(cur);
      cur = w;
    } else cur = cur ? `${cur} ${w}` : w;
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].replace(/[\s,.;:]+$/, "").slice(0, maxChars - 1)}…`;
    return kept;
  }
  return lines;
}

/** 1200 × 630 share card, language-neutral (a name and numbers) so one image serves both languages. Fonts are generic families: the PNG step uses whatever the build machine has. */
export function renderOgSvg(r: PageRecipe): string {
  const n = numbers(r);
  const titleLines = wrapText(r.name, 24, 2);
  const tiles = [n.dose, n.water, n.ratio, n.temp, n.time];
  const tileW = 200;
  const gap = 20;
  const x0 = 80;
  const tileSvg = tiles
    .map((v, i) => {
      const x = x0 + i * (tileW + gap);
      return `<rect x="${x}" y="400" width="${tileW}" height="110" rx="22" fill="#111816"/><text x="${x + tileW / 2}" y="470" font-size="42" font-weight="700" text-anchor="middle" fill="#ecf3ef">${escapeHtml(v)}</text>`;
    })
    .join("");
  const titleSvg = titleLines
    .map((l, i) => `<text x="80" y="${215 + i * 78}" font-size="68" font-weight="700" fill="#ffffff">${escapeHtml(l)}</text>`)
    .join("");
  const sub = escapeHtml(`${r.methodName}${r.community && r.contributor ? ` · @${r.contributor}` : ""}`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="Inter, Helvetica, Arial, sans-serif">
<rect width="1200" height="630" fill="#060a09"/>
<rect x="0" y="0" width="1200" height="8" fill="#6fe0b8"/>
<text x="80" y="100" font-size="34" font-weight="700" fill="#6fe0b8">Kaffe</text>
<text x="80" y="150" font-size="30" fill="#93a49e">${sub}</text>
${titleSvg}
${tileSvg}
<text x="80" y="590" font-size="22" fill="#93a49e">${escapeHtml(r.credit.slice(0, 80))}</text>
</svg>
`;
}

/** One page in every language it exists in: path per locale. */
export type SitemapEntry = Record<Locale, string>;

export function renderSitemap(entries: SitemapEntry[], siteUrl: string): string {
  const base = ensureSlash(siteUrl);
  const urls = entries
    .flatMap((e) => {
      const alts = LOCALES_RENDERED.map(
        (l) => `<xhtml:link rel="alternate" hreflang="${l}" href="${escapeHtml(base + e[l])}"/>`,
      ).join("");
      return LOCALES_RENDERED.map((l) => `<url><loc>${escapeHtml(base + e[l])}</loc>${alts}</url>`);
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
<url><loc>${escapeHtml(base)}</loc></url>
${urls}
</urlset>
`;
}

export function renderRobots(siteUrl: string): string {
  return `User-agent: *\nAllow: /\n\nSitemap: ${ensureSlash(siteUrl)}sitemap.xml\n`;
}

export interface RenderedFile {
  /** Path from the dist root. */
  path: string;
  content: string;
}

/** Every text file the plugin writes, plus the og SVGs (path ends in .svg: rasterised to .png by the plugin). */
export function renderSite(siteUrl: string): { files: RenderedFile[]; svgs: RenderedFile[]; pages: number } {
  const files: RenderedFile[] = [];
  const svgs: RenderedFile[] = [];
  const entries: SitemapEntry[] = [];
  const byLocale = new Map<Locale, PageRecipe[]>(LOCALES_RENDERED.map((l) => [l, collectRecipes(l)]));
  for (const locale of LOCALES_RENDERED) {
    const recipes = byLocale.get(locale)!;
    files.push({ path: `${indexPath(locale)}index.html`, content: renderIndexPage(recipes, locale, siteUrl) });
    for (const r of recipes) files.push({ path: `${recipePath(r, locale)}index.html`, content: renderRecipePage(r, locale, siteUrl) });
  }
  for (const r of byLocale.get("en")!) {
    svgs.push({ path: ogImagePath(r).replace(/\.png$/, ".svg"), content: renderOgSvg(r) });
    entries.push({ en: recipePath(r, "en"), es: recipePath(r, "es") });
  }
  entries.unshift({ en: indexPath("en"), es: indexPath("es") });
  files.push({ path: "sitemap.xml", content: renderSitemap(entries, siteUrl) });
  files.push({ path: "robots.txt", content: renderRobots(siteUrl) });
  return { files, svgs, pages: files.filter((f) => f.path.endsWith("index.html")).length };
}
