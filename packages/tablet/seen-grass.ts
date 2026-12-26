// The short grass as seen (increment_42f0d03722cf, ADR-0045 D1): builds the game, opens it on a fixed seed with the meadow
// held still, and grows its grass in four bands across her screen, from grazed bare at the left to lush at the right, over
// ground gone brown at the near edge, with a flower, a clump of long grass and two rabbits standing in it. It shoots
// that in the game at 1280x800 and at her tablet's 1.5 device pixel ratio, and cuts each band's middle out three times as big.
//
//   node packages/tablet/seen-grass.ts [out dir] [chrome path]
//
// Writes grass-game.jpg and grass-near.jpg, both again with -tablet; exits non-zero if the grass does not stand as asked.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { FLOWER, FOREST_SIZE, LONG_GRASS } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const [WIDE, HIGH] = [300, 180];
const [out = ".", chrome = "/usr/bin/google-chrome"] = process.argv.slice(2);

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).setY(0).normalize();
const near = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 2).setY(0).normalize();
const half = FOREST_SIZE / 2;

// How lush each band is, left to right, each this many cells across; and where the ground goes brown, toward her.
const LUSH = [0.05, 0.35, 0.7, 1];
const BAND = 4.6;
const BROWN = 5;
const spot = (across: number, down: number): { x: number; y: number } => {
  const at = right.clone().multiplyScalar(across).addScaledVector(near, down);
  return { x: half + at.x, y: half + at.z };
};
const flower = spot(4.4, -1.6);
const clump = spot(6.6, -1.2);
const rabbits = [spot(2.6, 1.6), spot(6.2, 2)];

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=vulkan"] });
const failures: string[] = [];

async function shoot(name: string, scale: number, touch: boolean): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  await page.goto(`${url}?seed=7&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  const stood = await page.evaluate(
    ([lush, band, brown, half, right, near, flower, clump, hopping, FLOWER, LONG_GRASS]) => {
      type Game = { meadow: import("@little-forest/meadow/meadow").Meadow; rabbits: import("@little-forest/animals/rabbits").Rabbits; advance(ticks: number): void };
      const { meadow: m, rabbits, advance } = (window as unknown as { littleForest: Game }).littleForest;
      for (let y = 0; y < m.size; y += 1) {
        for (let x = 0; x < m.size; x += 1) {
          const [dx, dy] = [x + 0.5 - half, y + 0.5 - half];
          const across = Math.floor((dx * right[0]! + dy * right[1]!) / band + lush.length / 2);
          m.grass[y * m.size + x] = lush[Math.max(0, Math.min(lush.length - 1, across))]!;
          m.ground[y * m.size + x] = dx * near[0]! + dy * near[1]! < brown ? 1 : 0;
        }
      }
      const plants = [m.crowdIn(flower.x, flower.y, FLOWER), m.crowdIn(clump.x, clump.y, LONG_GRASS)];
      for (const plant of plants) if (plant >= 0) m.flowerGrowth[plant] = 1;
      for (const rabbit of hopping) rabbits.crowdIn(rabbit.x, rabbit.y);
      advance(1);
      return plants.every((plant) => plant >= 0);
    },
    [LUSH, BAND, BROWN, half, [right.x, right.z], [near.x, near.z], flower, clump, rabbits, FLOWER, LONG_GRASS] as const,
  );
  if (!stood) failures.push(`the flower or the long grass does not stand${name}`);
  await page.waitForTimeout(1300);
  writeFileSync(path.join(out, `grass-game${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 90 }));
  const pictures: string[] = [];
  for (let band = 0; band < LUSH.length; band += 1) {
    const at = right.clone().multiplyScalar((band + 0.5 - LUSH.length / 2) * BAND).project(stage.camera);
    const clip = { x: Math.max(0, Math.min(WIDTH - WIDE, ((at.x + 1) / 2) * WIDTH - WIDE / 2)), y: ((1 - at.y) / 2) * HEIGHT - HIGH / 2, width: WIDE, height: HIGH };
    pictures.push((await page.screenshot({ clip })).toString("base64"));
  }
  const big = await browser.newPage({ viewport: { width: WIDE * 6, height: HIGH * 6 } });
  await big.setContent(`<style>body{margin:0;display:grid;grid-template-columns:1fr 1fr}img{display:block;width:100%;image-rendering:pixelated}</style>${pictures.map((data) => `<img src="data:image/png;base64,${data}">`).join("")}`);
  writeFileSync(path.join(out, `grass-near${name}.jpg`), await big.screenshot({ type: "jpeg", quality: 88 }));
}

await Promise.all([shoot("", 1, false), shoot("-tablet", 1.5, true)]);

await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("shot");
