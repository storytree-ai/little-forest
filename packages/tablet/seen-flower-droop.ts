// The flower from seedling to bloom to drooping, as seen (increment_7a33d175d97c, ADR-0045 D1): builds the game, opens it
// on a fixed seed with the meadow held still, and stands in it, over grass and over bare dirt, a seedling, a bud and the
// three blooms, well, and then the same five drooping as their land dries. It shoots them in the game at 1280x800 and at
// her tablet's 1.5 device pixel ratio, cuts the flowers out three times as big, and lays each one out close up in a strip,
// from well to nearly gone.
//
//   node packages/tablet/seen-flower-droop.ts [out dir] [chrome path]
//
// Writes flower-game.jpg, flower-near.jpg, both again with -tablet, and flower-droop.jpg; exits non-zero if a flower does
// not stand as asked.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { FLOWER, FOREST_SIZE, WILTING } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const [out = ".", chrome = "/usr/bin/google-chrome"] = process.argv.slice(2);
// The strips are cut from a screen this many times bigger, which shows the same forest, only nearer.
const NEARER = 4;
const SIDE = 78;

// The five of them: how far grown, and which of the bloom's three colourways (src/meadow-plants.ts fixes it by where a
// flower stands, so each is stood where it takes its own).
const KINDS: { name: string; growth: number; colour: number }[] = [
  { name: "seedling", growth: 0.4, colour: 0 },
  { name: "bud", growth: 0.75, colour: 0 },
  { name: "white", growth: 1, colour: 0 },
  { name: "pink", growth: 1, colour: 1 },
  { name: "violet", growth: 1, colour: 2 },
];
const colourAt = (x: number, y: number): number => {
  const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return Math.floor((hash - Math.floor(hash)) * 3) % 3;
};
const DROOPING = [1, 0.97, 0.92, 0.86, 0.78, 0.65, 0.45, 0.2];

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).setY(0).normalize();
const near = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 2).setY(0).normalize();
const half = FOREST_SIZE / 2;

interface Stood { x: number; y: number; growth: number; health: number; name: string }
function stood(kind: (typeof KINDS)[number], across: number, down: number, health: number): Stood {
  const at = right.clone().multiplyScalar(across).addScaledVector(near, down);
  let [x, y] = [Math.fround(half + at.x), Math.fround(half + at.z)];
  while (colourAt(x, y) !== kind.colour) x = Math.fround(x + 0.004);
  return { x, y, growth: kind.growth, health, name: kind.name };
}

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=vulkan"] });
const failures: string[] = [];

async function open(scale: number, nearer: number, touch: boolean): Promise<Page> {
  const page = await browser.newPage({ viewport: { width: WIDTH * nearer, height: HEIGHT * nearer }, deviceScaleFactor: scale, hasTouch: touch, isMobile: touch });
  await page.goto(`${url}?seed=7&ticks=0`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(800);
  return page;
}

// Stands the flowers there, over grass behind her and dirt before her, and says how high the land is under each.
async function stand(page: Page, flowers: Stood[]): Promise<number[]> {
  const heights = await page.evaluate(
    ([wanted, half, nearX, nearZ, kind, harm]) => {
      const { meadow: m, advance } = (window as unknown as { littleForest: { meadow: import("@little-forest/meadow/meadow").Meadow; advance(ticks: number): void } }).littleForest;
      for (let y = 0; y < m.size; y += 1) {
        for (let x = 0; x < m.size; x += 1) {
          const lush = (x - half) * nearX + (y - half) * nearZ < 0;
          m.grass[y * m.size + x] = lush ? 0.6 : 0;
          m.ground[y * m.size + x] = lush ? 1 : 0;
        }
      }
      const plants = wanted.map((flower) => m.crowdIn(flower.x, flower.y, kind));
      const cells = wanted.map((flower) => Math.floor(flower.y) * m.size + Math.floor(flower.x));
      // The land's harm falls on those in trouble, and is then taken away again, for a picture without its cracks.
      wanted.forEach((flower, k) => {
        if (plants[k]! < 0) return;
        m.flowerGrowth[plants[k]!] = flower.growth;
        if (flower.health === 1) return;
        m.water[cells[k]!] = 0;
        m.cracked[cells[k]!] = 1;
      });
      advance(1);
      wanted.forEach((flower, k) => {
        m.cracked[cells[k]!] = 0;
        if (plants[k]! >= 0) m.flowerHealth[plants[k]!] = flower.health;
      });
      advance(1);
      return wanted.map((flower, k) => (plants[k]! < 0 || (flower.health < 1 && m.harm(plants[k]!) !== harm) ? -99 : m.heightAt(flower.x, flower.y)));
    },
    [flowers, half, near.x, near.z, FLOWER, WILTING] as const,
  );
  heights.forEach((height, k) => height === -99 && failures.push(`the ${flowers[k]!.name} at health ${flowers[k]!.health} does not stand as asked`));
  await page.waitForTimeout(1300);
  return heights;
}

const seenAt = (flower: Stood, land: number): { x: number; y: number } => {
  const at = new Vector3(flower.x - half, land + 0.36, flower.y - half).project(stage.camera);
  return { x: ((at.x + 1) / 2) * WIDTH, y: ((1 - at.y) / 2) * HEIGHT };
};

async function shootGame(name: string, scale: number, touch: boolean): Promise<void> {
  const page = await open(scale, 1, touch);
  const flowers = [-2.4, 2.9].flatMap((down) =>
    [1, 0.72].flatMap((health, h) => KINDS.map((kind, k) => stood(kind, (h * KINDS.length + k - (2 * KINDS.length - 1) / 2) * 1.05 + 0.9, down, health))),
  );
  const heights = await stand(page, flowers);
  writeFileSync(path.join(out, `flower-game${name}.jpg`), await page.screenshot({ type: "jpeg", quality: 90 }));
  const at = flowers.map((flower, k) => seenAt(flower, heights[k]!));
  const rows = [at.slice(0, 2 * KINDS.length), at.slice(2 * KINDS.length)];
  const pictures: string[] = [];
  const [wide, high] = [660, 92];
  for (const row of rows) {
    const middle = { x: row.reduce((sum, p) => sum + p.x, 0) / row.length, y: row.reduce((sum, p) => sum + p.y, 0) / row.length };
    pictures.push((await page.screenshot({ clip: { x: middle.x - wide / 2, y: middle.y - high / 2, width: wide, height: high } })).toString("base64"));
  }
  const big = await browser.newPage({ viewport: { width: wide * 3, height: high * 6 } });
  await big.setContent(`<style>body{margin:0}img{display:block;width:100vw;image-rendering:pixelated}</style>${pictures.map((data) => `<img src="data:image/png;base64,${data}">`).join("")}`);
  writeFileSync(path.join(out, `flower-near${name}.jpg`), await big.screenshot({ type: "jpeg", quality: 88 }));
  await big.close();
  await page.close();
}

// Each of the five close up, from well to nearly gone.
async function shootDroop(): Promise<void> {
  const page = await open(1, NEARER, false);
  const flowers = KINDS.flatMap((kind, row) => DROOPING.map((health, k) => stood(kind, (k - (DROOPING.length - 1) / 2) * 1.3 - 0.9, row * 1.3 - 6.7, health)));
  const heights = await stand(page, flowers);
  const shot = (await page.screenshot({ type: "jpeg", quality: 92 })).toString("base64");
  await page.close();
  const side = 170;
  const sheet = await browser.newPage({ viewport: { width: DROOPING.length * side, height: KINDS.length * side } });
  const cells = flowers.map((flower, k) => {
    const at = seenAt(flower, heights[k]!);
    const by = side / SIDE;
    return `<div style="background-size:${WIDTH * by}px;background-position:${-(at.x * by - side / 2)}px ${-(at.y * by - side / 2)}px">${Math.round(flower.health * 100)}%</div>`;
  });
  await sheet.setContent(`<style>body{margin:0;display:flex;flex-wrap:wrap}div{width:${side}px;height:${side}px;background-image:url(data:image/jpeg;base64,${shot});font:bold 13px sans-serif;color:#fff;text-shadow:0 0 4px #000}</style>${cells.join("")}`);
  await sheet.waitForTimeout(800);
  writeFileSync(path.join(out, "flower-droop.jpg"), await sheet.screenshot({ type: "jpeg", quality: 90 }));
}

await Promise.all([shootGame("", 1, false), shootGame("-tablet", 1.5, true), shootDroop()]);

await browser.close();
await new Promise<void>((resolve) => server.httpServer.close(() => resolve()));
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exit(1);
}
console.log("shot");
