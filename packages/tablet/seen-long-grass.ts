// Long grass as short, tall and long, as seen (increment_5807ed55b053, ADR-0045 D1): builds the game, opens it on a fixed
// seed with the meadow held still, and stands in it a row of clumps over grass, another over bare dirt, and three full
// grown ones with a rabbit in the first, one just behind the second and one beside the third, to see what cover it makes.
// It shoots them in the game at 1280x800 and at her tablet's 1.5 device pixel ratio, and cuts the rows out three times as big.
//
//   node packages/tablet/seen-long-grass.ts [out dir] [chrome path]
//
// Writes long-grass-game.jpg and long-grass-near.jpg, both again with -tablet; exits non-zero if a clump does not stand as asked.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { FOREST_SIZE, LONG_GRASS } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const [WIDE, HIGH] = [480, 150];
const [out = ".", chrome = "/usr/bin/google-chrome"] = process.argv.slice(2);

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).setY(0).normalize();
const near = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 2).setY(0).normalize();
const half = FOREST_SIZE / 2;

interface Stood { x: number; y: number; growth: number }
const at = (across: number, down: number, growth: number): Stood => {
  const spot = right.clone().multiplyScalar(across).addScaledVector(near, down);
  return { x: half + spot.x, y: half + spot.z, growth };
};
const seenAt = ({ x, y }: { x: number; y: number }, land: number): { x: number; y: number } => {
  const spot = new Vector3(x - half, land + 0.4, y - half).project(stage.camera);
  return { x: ((spot.x + 1) / 2) * WIDTH, y: ((1 - spot.y) / 2) * HEIGHT };
};

// Short, tall and long clumps in a row; and three long ones, a rabbit by each: in it, behind it and beside it.
const GROWTHS = [0.05, 0.4, 0.6, 0.74, 1, 1];
const row = (down: number): Stood[] => GROWTHS.map((growth, k) => at((k - 2.5) * 1.35, down, growth));
const COVER = -5;
const cover = [-2.4, 0, 2.4].map((across) => at(across, COVER, 1));
const rabbits = [at(-2.4, COVER, 1), at(0, COVER - 0.5, 1), at(3.3, COVER, 1)];
const groups = [row(-2.4), row(2.9), cover];
const clumps = groups.flat();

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
  // How high the land is under each clump, or -99 for one that does not stand.
  const heights = await page.evaluate(
    ([wanted, hiding, half, nearX, nearZ, kind]) => {
      type Game = { meadow: import("@little-forest/meadow/meadow").Meadow; rabbits: import("@little-forest/animals/rabbits").Rabbits; advance(ticks: number): void };
      const { meadow: m, rabbits, advance } = (window as unknown as { littleForest: Game }).littleForest;
      for (let y = 0; y < m.size; y += 1) {
        for (let x = 0; x < m.size; x += 1) {
          const lush = (x - half) * nearX + (y - half) * nearZ < 0;
          m.grass[y * m.size + x] = lush ? 0.6 : 0;
          m.ground[y * m.size + x] = lush ? 1 : 0;
        }
      }
      const plants = wanted.map((clump) => m.crowdIn(clump.x, clump.y, kind));
      wanted.forEach((clump, k) => plants[k]! >= 0 && (m.flowerGrowth[plants[k]!] = clump.growth));
      for (const rabbit of hiding) rabbits.crowdIn(rabbit.x, rabbit.y);
      advance(1);
      return wanted.map((clump, k) => (plants[k]! < 0 ? -99 : m.heightAt(clump.x, clump.y)));
    },
    [clumps, rabbits, half, near.x, near.z, LONG_GRASS] as const,
  );
  heights.forEach((height, k) => height === -99 && failures.push(`clump ${k} does not stand${name}`));
  await page.waitForTimeout(1300);
  writeFileSync(path.join(out, `long-grass-game${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 90 }));
  const spots = clumps.map((clump, k) => seenAt(clump, heights[k]!));
  const middles = [spots.slice(0, GROWTHS.length), spots.slice(GROWTHS.length, 2 * GROWTHS.length), spots.slice(2 * GROWTHS.length)].map((of) => ({
    x: of.reduce((sum, p) => sum + p.x, 0) / of.length,
    y: of.reduce((sum, p) => sum + p.y, 0) / of.length,
  }));
  const pictures: string[] = [];
  for (const { x, y } of middles) {
    const clip = { x: Math.max(0, Math.min(WIDTH - WIDE, x - WIDE / 2)), y: Math.max(0, Math.min(HEIGHT - HIGH, y - HIGH / 2)), width: WIDE, height: HIGH };
    pictures.push((await page.screenshot({ clip })).toString("base64"));
  }
  const big = await browser.newPage({ viewport: { width: WIDE * 3, height: HIGH * 9 } });
  await big.setContent(`<style>body{margin:0}img{display:block;width:100vw;image-rendering:pixelated}</style>${pictures.map((data) => `<img src="data:image/png;base64,${data}">`).join("")}`);
  writeFileSync(path.join(out, `long-grass-near${name}.jpg`), await big.screenshot({ type: "jpeg", quality: 88 }));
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
