import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { COLOUR_STYLES, installFiles } from "./theme";

const file = (path: string) => new URL(`../../../public/${path.replace(/^\.\//, "").replace(/\?.*$/, "")}`, import.meta.url);
const read = (path: string) => readFileSync(file(path));

interface Manifest {
  id: string;
  icons: { src: string; sizes: string; type: string; purpose?: string }[];
  related_applications: { platform: string; url: string; id: string }[];
  [key: string]: unknown;
}
const manifests = COLOUR_STYLES.map((style) => JSON.parse(read(installFiles(style).manifest).toString()) as Manifest);

/** RGBA pixels of an 8-bit RGBA PNG without interlacing (what the icon renderer writes). */
function pixels(png: Buffer): Uint8Array {
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  expect([png[24], png[25], png[28]]).toEqual([8, 6, 0]);
  const data: Buffer[] = [];
  for (let at = 8; at < png.length; at += 12 + png.readUInt32BE(at)) {
    if (png.toString("latin1", at + 4, at + 8) === "IDAT") data.push(png.subarray(at + 8, at + 8 + png.readUInt32BE(at)));
  }
  const raw = inflateSync(Buffer.concat(data));
  const row = width * 4;
  const out = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const i = y * row + x;
      const a = x >= 4 ? out[i - 4] : 0;
      const b = y > 0 ? out[i - row] : 0;
      const c = x >= 4 && y > 0 ? out[i - row - 4] : 0;
      const [pa, pb, pc] = [Math.abs(b - c), Math.abs(a - c), Math.abs(a + b - 2 * c)];
      const predicted = [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
      out[i] = raw[y * (row + 1) + 1 + x] + predicted;
    }
  }
  return out;
}

/** Chrome's WebApkUpdateManager.imageDiffValue: the mean difference over all pixels and the 4 channels, in %. */
function difference(a: Uint8Array, b: Uint8Array): number {
  expect(a.length).toBe(b.length);
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += Math.abs(a[i] - b[i]);
  return (100 * sum) / 255 / a.length;
}

const LATTE = ["d6857ccf89d4d18d", "1354fd95199baec0", "5a52d91d9d01bc69", "d6749ee2a583944d", "0a125d43e511c890"];

describe("the installed icon", () => {
  const kinds = manifests[0].icons.filter((i) => i.type === "image/png");

  it("covers every file a browser can pick", () => {
    expect(kinds.map((i) => `${i.sizes} ${i.purpose ?? "any"}`)).toEqual(["192x192 any", "512x512 any", "512x512 maskable"]);
  });

  // Chrome on Android silently drops a change of 11 % or more, Chrome on a computer asks from 10 % (ADR.md D6).
  // The iPhone and iPad touch icon is held to the same limit, so the bean keeps one size and place.
  const sets = [
    ...kinds.map((k, n) => [`${k.sizes} ${k.purpose ?? "any"}`, manifests.map((m) => m.icons.filter((i) => i.type === "image/png")[n].src)] as const),
    ["apple-touch", COLOUR_STYLES.map((style) => installFiles(style).touchIcon)] as const,
  ];

  it.each(sets)("%s: every pair of styles differs by 9 %% or less", (_, srcs) => {
    const images = srcs.map((src) => pixels(read(src)));
    for (let i = 0; i < images.length; i++) {
      for (let j = i + 1; j < images.length; j++) {
        const diff = difference(images[i], images[j]);
        expect(diff, `${COLOUR_STYLES[i]} and ${COLOUR_STYLES[j]}`).toBeGreaterThan(0);
        expect(diff, `${COLOUR_STYLES[i]} and ${COLOUR_STYLES[j]}`).toBeLessThanOrEqual(9);
      }
    }
  });

  it("is the same app in every style: only the icons differ", () => {
    const rest = ({ icons: _, ...m }: Manifest) => m;
    for (const m of manifests) {
      expect(rest(m)).toEqual(rest(manifests[0]));
      expect([m.id, m.start_url, m.scope]).toEqual(["/kaffe/", "./", "./"]);
      for (const icon of m.icons) expect(existsSync(file(icon.src)), icon.src).toBe(true);
    }
    for (const style of COLOUR_STYLES) expect(existsSync(file(installFiles(style).touchIcon))).toBe(true);
    expect(new Set(manifests.flatMap((m) => m.icons.map((i) => i.src))).size).toBe(manifests.length * manifests[0].icons.length);
  });

  it("lists every style's manifest as the installed app, within the 3 that Android reads", () => {
    const listed = manifests[0].related_applications.map((a) => a.url);
    expect(listed).toEqual(COLOUR_STYLES.map((s) => `https://dpinedaj.github.io/kaffe/${installFiles(s).manifest.slice(2)}`));
    expect(listed.length).toBeLessThanOrEqual(3);
  });

  it("Honey latte is the approved icon, byte for byte", () => {
    const sha = (path: string) => createHash("sha256").update(read(path)).digest("hex").slice(0, 16);
    expect(manifests[0].icons.map((i) => i.src)).toEqual(
      ["icon-192.png", "icon-512.png", "maskable-512.png", "icon.svg"].map((f) => `icons/${f}?v=3`),
    );
    expect(["icon-192.png", "icon-512.png", "maskable-512.png", "icon.svg", "apple-touch-icon.png"].map((f) => sha(`icons/${f}`))).toEqual(LATTE);
  });
});
