import { describe, expect, it } from "vitest";
import { BREW_METHODS } from "./brewCatalogue";
import {
  DEFAULT_SITE_URL,
  collectRecipes,
  escapeHtml,
  isoDuration,
  jsonForScript,
  recipeJsonLd,
  recipePath,
  renderIndexPage,
  renderOgSvg,
  renderRecipePage,
  renderRobots,
  renderSite,
  rootFrom,
  wrapText,
  type PageRecipe,
} from "./recipePages";

const recipes = collectRecipes("en");
const hedrick = recipes.find((r) => r.method === "v60" && r.id === "hedrick")!;

describe("recipe pages", () => {
  it("has a page for every method and unique paths", () => {
    expect(recipes.length).toBeGreaterThan(BREW_METHODS.length);
    for (const m of BREW_METHODS) expect(recipes.some((r) => r.method === m.id), m.id).toBe(true);
    const paths = recipes.map((r) => recipePath(r, "en"));
    expect(new Set(paths).size).toBe(paths.length);
  });

  it("renders title, numbers, canonical, hreflang, Open Graph, Twitter and JSON-LD", () => {
    const html = renderRecipePage(hedrick, "en", DEFAULT_SITE_URL);
    expect(html).toContain("<title>Double bloom + one pour · V60 recipe | Kaffe</title>");
    expect(html).toContain(`<link rel="canonical" href="${DEFAULT_SITE_URL}recipes/v60/hedrick/">`);
    expect(html).toContain(`hreflang="es" href="${DEFAULT_SITE_URL}es/recipes/v60/hedrick/"`);
    expect(html).toContain(`property="og:image" content="${DEFAULT_SITE_URL}recipes/v60/hedrick/og.png"`);
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
    expect(html).toContain("15 g");
    expect(html).toContain('"@type":"Recipe"');
    expect(html).toContain('href="../../../#r=c.v60~hedrick~');
  });

  it("renders Spanish pages with Spanish strings and the shared image", () => {
    const es = collectRecipes("es").find((r) => r.id === "hedrick" && r.method === "v60")!;
    const html = renderRecipePage(es, "es", DEFAULT_SITE_URL);
    expect(html).toContain('<html lang="es">');
    expect(html).toContain("Abrir en Kaffe");
    expect(html).toContain(`href="${DEFAULT_SITE_URL}es/recipes/v60/hedrick/"`);
    expect(html).toContain("../../../../#r=c.v60~hedrick~");
    expect(html).toContain("/recipes/v60/hedrick/og.png");
  });

  it("links to the contributor's source for a community recipe", () => {
    const community: PageRecipe = {
      ...hedrick,
      community: true,
      contributor: "jane-doe",
      sourceUrl: "https://example.com/a?b=1&c=2",
    };
    const html = renderRecipePage(community, "en", DEFAULT_SITE_URL);
    expect(html).toContain('href="https://example.com/a?b=1&amp;c=2"');
    expect(html).toContain("@jane-doe");
    expect(recipeJsonLd(community, "en", DEFAULT_SITE_URL).author).toMatchObject({ "@type": "Person", name: "jane-doe" });
  });

  it("escapes HTML and keeps JSON-LD from closing its script tag", () => {
    expect(escapeHtml(`<a href="x">&'`)).toBe("&lt;a href=&quot;x&quot;&gt;&amp;&#39;");
    expect(jsonForScript({ a: "</script><b>" })).not.toContain("</script>");
    const evil: PageRecipe = { ...hedrick, name: "<img src=x onerror=alert(1)>" };
    expect(renderRecipePage(evil, "en", DEFAULT_SITE_URL)).not.toContain("<img src=x");
    expect(renderOgSvg(evil)).not.toContain("<img");
  });

  it("builds ISO durations and relative roots", () => {
    expect(isoDuration(150)).toBe("PT2M30S");
    expect(isoDuration(3600)).toBe("PT1H");
    expect(isoDuration(0)).toBe("PT0S");
    expect(rootFrom("recipes/v60/hedrick/")).toBe("../../../");
    expect(rootFrom("es/recipes/")).toBe("../../");
  });

  it("wraps long titles for the share card", () => {
    const lines = wrapText("A very long recipe name that keeps going and going well past two lines of text", 24, 2);
    expect(lines).toHaveLength(2);
    expect(lines[1].endsWith("…")).toBe(true);
    const svg = renderOgSvg(hedrick);
    expect(svg).toContain('width="1200" height="630"');
    expect(svg).toContain("251 g");
  });

  it("renders the index, sitemap and robots", () => {
    const index = renderIndexPage(recipes, "en", DEFAULT_SITE_URL);
    expect(index).toContain('href="../recipes/v60/hedrick/"');
    expect(renderRobots(DEFAULT_SITE_URL)).toContain(`Sitemap: ${DEFAULT_SITE_URL}sitemap.xml`);
    const site = renderSite(DEFAULT_SITE_URL);
    expect(site.pages).toBe(recipes.length * 2 + 2);
    expect(site.svgs).toHaveLength(recipes.length);
    const sitemap = site.files.find((f) => f.path === "sitemap.xml")!.content;
    expect(sitemap).toContain(`<loc>${DEFAULT_SITE_URL}recipes/v60/hedrick/</loc>`);
    expect(sitemap).toContain(`<loc>${DEFAULT_SITE_URL}es/recipes/v60/hedrick/</loc>`);
    expect(site.files.some((f) => f.path === "es/recipes/v60/hedrick/index.html")).toBe(true);
  });
});
