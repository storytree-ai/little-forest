// The game's first download, and whether making its files smaller shows: takes two built games, before and after, says
// how much each fetches before its first view (as GitHub Pages sends it), and pictures both held still at the same
// moments, at 1280x800 and at her tablet's 1.5 device pixels, setting them against each other pixel by pixel.
//
//   node packages/tablet/seen-download.ts <before's built folder> <after's built folder> [out dir] [chrome path]
//
// Writes download.json, and of each moment <size>-<moment>.png: before above, after below, a crop at its true size round
// where they differ most. The first build is also pictured twice, for how far two pictures of one game differ.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";

import type { Page } from "playwright";

import { openChrome } from "@little-forest/look-and-sound/capture-chrome";

import { pixelsOf } from "./pixels.ts";
import { serveFaultily } from "./src/faulty-server.ts";

const [before, after, out = ".", chrome = "/usr/bin/google-chrome"] = process.argv.slice(2);
if (before === undefined || after === undefined) throw new Error("name the two built games");
const WIDTH = 1280;
const HEIGHT = 800;
const SIZES = { desktop: { deviceScaleFactor: 1 }, tablet: { deviceScaleFactor: 1.5, hasTouch: true } } as const;
const MOMENTS = { fresh: "ticks=0", "a-minute-on": "ticks=600" } as const;
const FRAMES = 60;
const CROP = [480, 300] as const;

const browser = await openChrome(chrome);

async function shots(folder: string): Promise<{ pictures: Map<string, Buffer>; bytes: Record<string, number> }> {
  const server = await serveFaultily(folder);
  const pictures = new Map<string, Buffer>();
  let bytes: Record<string, number> = {};
  for (const [size, options] of Object.entries(SIZES)) {
    for (const [moment, query] of Object.entries(MOMENTS)) {
      const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, ...options });
      const page = await context.newPage();
      // The same moment every time: the page's clock goes by its frames, and stops after this many; chance is dealt the same.
      await page.addInitScript((frames) => {
        let frame = 0;
        performance.now = () => Math.min(frame, frames) * 16;
        const ask = window.requestAnimationFrame.bind(window);
        window.requestAnimationFrame = (then) =>
          ask(() => {
            if ("littleForest" in window) Object.assign(window, { frame: (frame += 1) });
            then(performance.now());
          });
        let chance = 1;
        Math.random = () => (chance = (chance * 48271) % 2147483647) / 2147483647;
      }, FRAMES);
      const from = server.asked.length;
      await page.goto(`${server.url}?seed=7&${query}`);
      await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
      if (pictures.size === 0) bytes = sent(folder, server.asked.slice(from));
      await page.waitForFunction((frames) => (window as unknown as { frame?: number }).frame! > frames + 2, FRAMES, { timeout: 60_000 });
      pictures.set(`${size}-${moment}`, await page.screenshot());
      await context.close();
    }
  }
  await server.close();
  return { pictures, bytes };
}

// By kind of file, the sounds left out: they come after the first view.
function sent(folder: string, asked: readonly string[]): Record<string, number> {
  const sum: Record<string, number> = { all: 0 };
  for (const file of new Set(asked)) {
    const kind = path.extname(file).slice(1);
    if (!["js", "glb", "png", "webp"].includes(kind)) continue;
    const body = readFileSync(path.join(folder, "assets", file));
    const size = kind === "js" || kind === "glb" ? gzipSync(body).length : body.length;
    sum[kind] = (sum[kind] ?? 0) + size;
    sum.all! += size;
  }
  return sum;
}

// How far two pictures differ, of 255: on average, and the share of pixels past what an eye can find (8, in any colour);
// and the crop's place where they differ most.
function apart(a: Buffer, b: Buffer, width: number): { mean: number; over8: number; most: number; at: [number, number] } {
  const height = a.length / 4 / width;
  const tiles = new Map<number, number>();
  let [sum, over, most] = [0, 0, 0];
  for (let k = 0; k < a.length; k += 4) {
    const far = Math.max(Math.abs(a[k]! - b[k]!), Math.abs(a[k + 1]! - b[k + 1]!), Math.abs(a[k + 2]! - b[k + 2]!));
    sum += far;
    most = Math.max(most, far);
    if (far > 8) over += 1;
    const [x, y] = [(k / 4) % width, Math.floor(k / 4 / width)];
    const tile = Math.floor(y / 100) * 1000 + Math.floor(x / 100);
    tiles.set(tile, (tiles.get(tile) ?? 0) + far);
  }
  const [worst] = [...tiles].sort((p, q) => q[1] - p[1])[0]!;
  const place = (middle: number, size: number, room: number): number => Math.round(Math.min(Math.max(middle - size / 2, 0), room - size));
  const pixels = a.length / 4;
  return { mean: Number((sum / pixels).toFixed(3)), over8: Number((over / pixels).toFixed(5)), most, at: [place((worst % 1000) * 100 + 50, CROP[0], width), place(Math.floor(worst / 1000) * 100 + 50, CROP[1], height)] };
}

async function pair(page: Page, one: Buffer, two: Buffer, [x, y]: readonly [number, number]): Promise<Buffer> {
  await page.setViewportSize({ width: CROP[0], height: CROP[1] * 2 + 4 });
  const crop = (png: Buffer): string => `<div style="width:${CROP[0]}px;height:${CROP[1]}px;margin-bottom:4px;background:url(data:image/png;base64,${png.toString("base64")}) -${x}px -${y}px"></div>`;
  await page.setContent(`<body style="margin:0;background:#fff">${crop(one)}${crop(two)}`);
  return page.screenshot();
}

const [first, again, second] = await Promise.all([shots(before), shots(before), shots(after)]);
const page = await browser.newPage();
const pictures: Record<string, unknown> = {};
for (const [name, was] of first.pictures) {
  const width = WIDTH * SIZES[name.split("-")[0] as keyof typeof SIZES].deviceScaleFactor;
  const [a, b, c] = [await pixelsOf(page, was), await pixelsOf(page, again.pictures.get(name)!), await pixelsOf(page, second.pictures.get(name)!)];
  const changed = apart(a, c, width);
  pictures[name] = { sameGameTwice: apart(a, b, width).mean, ...changed };
  writeFileSync(path.join(out, `${name}.png`), await pair(page, was, second.pictures.get(name)!, changed.at));
}
await browser.close();
const result = { bytesBeforeTheFirstView: { before: first.bytes, after: second.bytes }, pictures };
writeFileSync(path.join(out, "download.json"), `${JSON.stringify(result, null, 2)}\n`);
console.log(JSON.stringify(result, null, 2));
