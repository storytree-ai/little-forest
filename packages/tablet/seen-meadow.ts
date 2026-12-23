// The meadow as seen: builds the game, opens it at 1280x800 on a fixed seed after a fixed number of ticks, screenshots
// it, and checks each visible ground cell's green on screen against the grass biomass of the same meadow, grown here
// headlessly from the same seed (the simulation is deterministic, so they are the same state): ground-seen.ts.
//
//   node packages/tablet/seen-meadow.ts [out dir] [chrome path]
//
// Writes meadow-<ticks>.png (with tufts and flowers) for a few tick counts, and meadow-ground-60.png (the ground
// alone, what is checked), and exits non-zero if the colours do not match.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { buildMeadowStage, greening } from "@little-forest/look-and-sound/meadow-stage";
import { createMeadow, GRASS_FLOOR } from "@little-forest/meadow/meadow";

import { GREENING_TOLERANCE, groundAgainstGrass } from "./ground-seen.ts";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
// Six seconds in, the meadow is still filling in, so its cells wear several greens and a wrong state would show.
const TICKS = 60;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });

async function shoot(query: string): Promise<Buffer> {
  await page.goto(`${url}?map=48&${query}`);
  // The game is ready once it has fetched and laid out its pictures; then a moment to draw.
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  return page.screenshot();
}

for (const ticks of [0, TICKS, 150, 600]) writeFileSync(path.join(out, `meadow-${ticks}.png`), await shoot(`seed=${SEED}&ticks=${ticks}`));
const ground = await shoot(`seed=${SEED}&ticks=${TICKS}&plants=0`);
writeFileSync(path.join(out, `meadow-ground-${TICKS}.png`), ground);
// The same frame painted all lush and all bare: each spot of ground's own two ends (ground-seen.ts).
const paintAll = async (biomass?: number): Promise<Buffer> => {
  await page.evaluate((level) => (window as unknown as { littleForest: { paintAll(biomass?: number): void } }).littleForest.paintAll(level), biomass);
  await page.waitForTimeout(300);
  return page.screenshot();
};
const [lush, bare] = [await paintAll(1), await paintAll(GRASS_FLOOR)];
await paintAll();

// Every pixel of a screenshot, decoded by the browser.
const decode = (png: Buffer): Promise<number[]> =>
  page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
  }, png.toString("base64"));
const shots = { seen: await decode(ground), lush: await decode(lush), bare: await decode(bare) };
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

// The same meadow, grown here, and the camera that drew it.
const meadow = createMeadow({ seed: SEED });
for (let tick = 0; tick < TICKS; tick += 1) meadow.tick();
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();

// Ground browned to dirt (ADR-0032) is not grass: only the cells of green ground are checked.
const seen = groundAgainstGrass(shots, WIDTH, HEIGHT, stage.camera, meadow.grass, (cell) => meadow.ground[cell]! < 0.98);
console.log(
  `seed ${SEED}, ${TICKS} ticks: ${seen.checked} on-screen cells checked, ${seen.within} (${((100 * seen.within) / seen.checked).toFixed(1)}%) as green as their grass within ${GREENING_TOLERANCE}, the furthest ${seen.worst.toFixed(3)} off`,
);
const levels = new Set(Array.from(meadow.grass, (grass) => Math.round(greening(grass) * 10)));
console.log(`the meadow's grass spans ${levels.size} tenths of its greening`);
if (seen.checked < 100 || levels.size < 4 || seen.within / seen.checked < 0.98) process.exit(1);
