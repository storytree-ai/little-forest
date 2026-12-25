// The meadow's look against Mick's two pictures of storytree 0.2's pine-kit forest (ADR-0030, ADR-0031): builds the
// game, opens it at 1280x800 on a fixed seed and screenshots it fresh, and lush with bees and rabbits after a dozen
// flowers have bloomed in the glade, and close on a rabbit, at the 1.5 device pixel ratio of her tablet's panel, as
// big as it is drawn there, so its face can be judged.
//
//   node packages/tablet/seen-look.ts [out dir] [chrome path]
//
// Writes look-fresh.png, look-lush.png, look-lush-tablet.png and look-rabbit.png (a crop of the tablet's picture round
// a rabbit turned toward her); docs/seen/look holds them. It exits non-zero unless the lush meadow holds bees and
// rabbits.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { createMeadow, MEADOW_SIZE } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-look-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  bees: import("@little-forest/animals/bees").Bees;
  rabbits: import("@little-forest/animals/rabbits").Rabbits;
  advance(ticks: number): void;
  freeze(held: boolean): void;
};

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });

// The meadow fresh, then grown lush: a dozen blooms in the glade, moved on until bees and rabbits are at work.
async function lush(page: Page): Promise<{ bees: number; rabbits: { x: number; y: number; heading: number }[]; flowers: { x: number; y: number }[] }> {
  await page.goto(`${url}?map=48&seed=7&ticks=300`);
  // The game is ready once it has fetched and laid out its pictures; then a moment to draw.
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  const seen = await page.evaluate(() => {
    const { meadow, bees, rabbits, advance } = (window as unknown as { littleForest: Game }).littleForest;
    // Greened where they stand first: a rabbit comes only once she has greened.
    for (let k = 0; k < 12; k += 1) meadow.green(20.6 + (k % 4) * 2.1, 21 + Math.floor(k / 4) * 2.2);
    for (let k = 0; k < 12; k += 1) meadow.flowerGrowth[meadow.plant(20.6 + (k % 4) * 2.1, 21 + Math.floor(k / 4) * 2.2, 0 /* a flower */)] = 1;
    for (let tick = 0; tick < 1200 && (bees.count < 3 || rabbits.count < 4); tick += 1) advance(1);
    advance(40);
    return {
      bees: bees.count,
      rabbits: Array.from({ length: rabbits.count }, (_, k) => ({ x: rabbits.x[k]!, y: rabbits.y[k]!, heading: rabbits.heading[k]! })),
      flowers: Array.from({ length: meadow.flowerCount }, (_, k) => ({ x: meadow.flowerX[k]!, y: meadow.flowerY[k]! })),
    };
  });
  await page.waitForTimeout(800);
  await page.evaluate(() => (window as unknown as { littleForest: Game }).littleForest.freeze(true));
  await page.waitForTimeout(300);
  return seen;
}

const desktop = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await desktop.goto(`${url}?map=48&seed=7&ticks=0`);
// The game is ready once it has fetched and laid out its pictures; then a moment to draw.
await desktop.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await desktop.waitForTimeout(500);
writeFileSync(path.join(out, "look-fresh.png"), await desktop.screenshot());
const grown = await lush(desktop);
writeFileSync(path.join(out, "look-lush.png"), await desktop.screenshot());

// Her tablet's panel: 1280x800 CSS px at 1.5 device pixels each, the game drawn at the device's pixels.
const tablet = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1.5, hasTouch: true });
const held = await lush(tablet);
writeFileSync(path.join(out, "look-lush-tablet.png"), await tablet.screenshot());
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
// The rabbit to look at: one turned toward her (the camera stands toward the meadow's +x and +y), with no flower in
// front of it, nearest the middle of the screen; any rabbit if none is.
const facing = held.rabbits.filter(
  (rabbit) => Math.cos(rabbit.heading) + Math.sin(rabbit.heading) > 1.1 && held.flowers.every((flower) => Math.hypot(flower.x - rabbit.x, flower.y - rabbit.y) > 1),
);
// On the land as it rises and falls.
const land = createMeadow({ seed: 7 });
const onScreen = (facing.length > 0 ? facing : held.rabbits).map((rabbit) => new Vector3(rabbit.x - MEADOW_SIZE / 2, land.heightAt(rabbit.x, rabbit.y) + 0.3, rabbit.y - MEADOW_SIZE / 2).project(stage.camera));
const nearest = onScreen.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
if (nearest !== undefined) {
  const [cx, cy] = [((nearest.x + 1) / 2) * WIDTH, ((1 - nearest.y) / 2) * HEIGHT];
  const clip = { x: Math.max(0, cx - 160), y: Math.max(0, cy - 100), width: 320, height: 200 };
  writeFileSync(path.join(out, "look-rabbit.png"), await tablet.screenshot({ clip }));
}
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

console.log(`lush: ${grown.bees} bees and ${grown.rabbits.length} rabbits on the desktop; ${held.bees} and ${held.rabbits.length} on the tablet`);
if (grown.bees < 1 || grown.rabbits.length < 1 || nearest === undefined) process.exit(1);
