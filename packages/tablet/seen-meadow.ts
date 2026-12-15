// The meadow as seen: builds the game, opens it at 1280x800 on a fixed seed after a fixed number of ticks, screenshots
// it, and checks each visible ground cell's colour on screen against the grass biomass of the same meadow, grown here
// headlessly from the same seed (the simulation is deterministic, so they are the same state).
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
import { Color, Vector3 } from "three";
import { build, preview } from "vite";

import { buildMeadowStage, GROUND_CELLS, grassColour } from "@little-forest/look-and-sound/meadow-stage";
import { createMeadow } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
// Six seconds in, the meadow is still filling in, so its cells wear several bands and a wrong state would show.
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
  await page.goto(`${url}?${query}`);
  await page.waitForTimeout(1000);
  return page.screenshot();
}

for (const ticks of [0, TICKS, 150, 600]) writeFileSync(path.join(out, `meadow-${ticks}.png`), await shoot(`seed=${SEED}&ticks=${ticks}`));
const ground = await shoot(`seed=${SEED}&ticks=${TICKS}&plants=0`);
writeFileSync(path.join(out, `meadow-ground-${TICKS}.png`), ground);

// Every pixel of the ground-only screenshot, decoded by the browser.
const pixels = await page.evaluate(async (png) => {
  const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
  const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
  const context = canvas.getContext("2d")!;
  context.drawImage(bitmap, 0, 0);
  return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
}, ground.toString("base64"));
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

// The same meadow, grown here, and where each cell's two triangles land on the screen.
const meadow = createMeadow({ seed: SEED });
for (let tick = 0; tick < TICKS; tick += 1) meadow.tick();
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();

// Lighting scales a colour's brightness, so compare the share each channel has of it (in linear light).
const ladder = [...new Set(Array.from({ length: 101 }, (_, step) => grassColour(step / 100).getHex()))].map((hex) => new Color(hex));
const share = (c: Color): [number, number] => [c.r / (c.r + c.g + c.b), c.g / (c.r + c.g + c.b)];
const ladderShares = ladder.map(share);
function nearestBand(colour: Color): number {
  const [r, g] = share(colour);
  let best = 0;
  ladderShares.forEach(([lr, lg], band) => {
    if ((lr - r) ** 2 + (lg - g) ** 2 < (ladderShares[best]![0] - r) ** 2 + (ladderShares[best]![1] - g) ** 2) best = band;
  });
  return best;
}

let checked = 0;
let exact = 0;
let worst = 0;
const offset = GROUND_CELLS / 2;
for (let j = 0; j < GROUND_CELLS; j += 1) {
  for (let i = 0; i < GROUND_CELLS; i += 1) {
    const expected = ladder.findIndex((c) => c.equals(grassColour(meadow.grass[j * GROUND_CELLS + i]!)));
    for (const [u, v] of [[1 / 3, 1 / 3], [2 / 3, 2 / 3]] as const) {
      const screen = new Vector3(i + u - offset, 0, j + v - offset).project(stage.camera);
      const x = Math.round(((screen.x + 1) / 2) * WIDTH);
      const y = Math.round(((1 - screen.y) / 2) * HEIGHT);
      if (x < 2 || y < 2 || x >= WIDTH - 2 || y >= HEIGHT - 2) continue;
      const at = (y * WIDTH + x) * 4;
      const seen = new Color().setRGB(pixels[at]! / 255, pixels[at + 1]! / 255, pixels[at + 2]! / 255, "srgb");
      const band = nearestBand(seen);
      checked += 1;
      if (band === expected) exact += 1;
      worst = Math.max(worst, Math.abs(band - expected));
    }
  }
}

console.log(`seed ${SEED}, ${TICKS} ticks: ${checked} on-screen triangles checked, ${exact} (${((100 * exact) / checked).toFixed(1)}%) wear their cell's biomass band, the furthest is ${worst} band(s) off`);
const bands = new Set(Array.from(meadow.grass, (grass) => grassColour(grass).getHex()));
console.log(`the meadow wears ${bands.size} bands`);
if (checked < 200 || bands.size < 4 || exact / checked < 0.98 || worst > 1) process.exit(1);
