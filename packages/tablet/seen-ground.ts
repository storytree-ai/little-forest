// The living ground as seen (ADR-0032): builds the game, opens it at 1280x800 on a fixed seed with the meadow held
// still, and plays it through Chrome's touch input. It shoots the fresh forest, its dirt patches among the grass; taps a
// dirt patch with green chosen and shoots the spirit having greened it, nothing planted (ADR-0039); then moves the meadow
// on with no rain (window.littleForest.advance) and shoots the driest green in sight that no water feeds (the stream's own
// green never dries): still green while land goes without unseen, then browning, minute by minute (ADR-0041 D5). It checks
// the meadow's ground where she tapped and there, and the pictures: the tapped patch greener on screen than before, the dry
// green as it was at first and then browner at each step.
//
//   node packages/tablet/seen-ground.ts [out dir] [chrome path]
//
// Writes ground-*.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, DIRT_GROUND, DRY_AFTER, MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { pixelsOf } from "./pixels.ts";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const MINUTE = 60 * TICK_HZ;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const touch = await page.context().newCDPSession(page);
await page.goto(`${url}?map=48&seed=${SEED}&ticks=60`);
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await page.waitForTimeout(800);

type Point = { x: number; y: number };
async function tap(at: Point, settle = 3000): Promise<void> {
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
  await page.waitForTimeout(80);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(settle);
}
// Her taps green once green is chosen on the right-hand panel (ADR-0038 D2); a tap with nothing chosen only walks.
const greenButton = createTray().layout(WIDTH, HEIGHT).find((button) => button.control === "green")!;
await tap({ x: greenButton.x + greenButton.width / 2, y: greenButton.y + greenButton.height / 2 }, 300);
type Game = { meadow: import("@little-forest/meadow/meadow").Meadow; advance(ticks: number): void; showPlants(shown: boolean): void };
const game = <T>(read: string): Promise<T> => page.evaluate((body) => new Function("g", `return ${body}`)((window as unknown as { littleForest: Game }).littleForest), read) as Promise<T>;
const groundAt = (cell: number) => game<number>(`g.meadow.ground[${cell}]`);
const advance = async (ticks: number): Promise<void> => {
  await page.evaluate((n) => (window as unknown as { littleForest: Game }).littleForest.advance(n), ticks);
  await page.waitForTimeout(400);
};
// Shoots the game as she sees it, and returns the ground alone (no tufts, flowers, animals, spirit or scenery over it)
// for its colours to be read.
const shot = async (name: string): Promise<Buffer> => {
  writeFileSync(path.join(out, `ground-${name}.png`), await page.screenshot());
  const shown = async (on: boolean) => {
    await page.evaluate((visible) => (window as unknown as { littleForest: Game }).littleForest.showPlants(visible), on);
    await page.waitForTimeout(300);
  };
  await shown(false);
  const png = await page.screenshot();
  await shown(true);
  return pixelsOf(page, png);
};

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

// Where each cell of the meadow shows on the screen, through the game's own camera.
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const screen = (x: number, y: number, height: number): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, height, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const [rain] = createTray().layout(WIDTH, HEIGHT);
const clear = (at: Point, margin: number) =>
  at.x > margin && at.y > margin && at.x < WIDTH - margin && at.y < HEIGHT - margin && !(at.x < rain!.x + rain!.width * 2.5 + margin && at.y < rain!.y + rain!.height + margin);

// How green the ground looks in a disc of the screen: green's share of its colour, over the pixels there.
const greenness = (pixels: Buffer, at: Point, radius: number): number => {
  let [sum, n] = [0, 0];
  for (let y = Math.round(at.y - radius); y <= at.y + radius; y += 1) {
    for (let x = Math.round(at.x - radius); x <= at.x + radius; x += 1) {
      if ((x - at.x) ** 2 + (y - at.y) ** 2 > radius * radius) continue;
      const k = (y * WIDTH + x) * 4;
      sum += pixels[k + 1]! / (pixels[k]! + pixels[k + 1]! + pixels[k + 2]! + 1);
      n += 1;
    }
  }
  return sum / n;
};

// The same fresh meadow, here: its dirt patches, and the driest ground in sight.
const meadow = createMeadow({ seed: SEED });
for (let tick = 0; tick < 60; tick += 1) meadow.tick();
const cells = Array.from({ length: MEADOW_SIZE * MEADOW_SIZE }, (_, cell) => cell);
// Each cell is seen on the land as it lies there.
const middleOf = (cell: number) => {
  const [x, y] = [(cell % MEADOW_SIZE) + 0.5, Math.floor(cell / MEADOW_SIZE) + 0.5];
  return screen(x, y, meadow.heightAt(x, y));
};
// A dirt patch near the middle of the screen, a cell of dirt among dirt, for her to tap.
const patch = cells
  .filter((cell) => meadow.ground[cell]! < DIRT_GROUND + 0.02 && clear(middleOf(cell), 200))
  .filter((cell) => [1, -1, MEADOW_SIZE, -MEADOW_SIZE].filter((step) => meadow.ground[cell + step]! < DIRT_GROUND + 0.05).length >= 2)
  .sort((a, b) => Math.hypot(middleOf(a).x - WIDTH / 2, middleOf(a).y - HEIGHT / 2) - Math.hypot(middleOf(b).x - WIDTH / 2, middleOf(b).y - HEIGHT / 2))[0]!;
// The driest green ground in sight that no water feeds, clear of the patch she greens: left with no rain, it dries.
const corner = cells
  .filter((cell) => meadow.ground[cell]! > 0.95 && meadow.fed[cell] === 0 && clear(middleOf(cell), 120) && Math.hypot(middleOf(cell).x - middleOf(patch).x, middleOf(cell).y - middleOf(patch).y) > 300)
  .sort((a, b) => meadow.restWater[a]! - meadow.restWater[b]!)[0]!;
console.log(`the dirt patch at cell ${patch} (${JSON.stringify(middleOf(patch))}); the dry green at cell ${corner} (${JSON.stringify(middleOf(corner))}), its water resting at ${meadow.restWater[corner]!.toFixed(2)}`);

const fresh = await shot("fresh");
check((await groundAt(patch)) < DIRT_GROUND + 0.02, `a fresh forest has brown dirt patches (${(await groundAt(patch)).toFixed(2)} at the one she will tap)`);

// Her tap on the dirt patch: the spirit runs there and greens it, and plants nothing.
const tapped = middleOf(patch);
await tap(tapped);
check((await game<number>("g.meadow.flowerCount")) === 0, "her tap planted nothing");
check((await groundAt(patch)) === 1, `it greened the ground she tapped (${(await groundAt(patch)).toFixed(2)})`);
const greened = await shot("greened");
const [before, after] = [greenness(fresh, tapped, 40), greenness(greened, tapped, 40)];
check(after > before + 0.015, `the patch she tapped looks green now (${before.toFixed(3)} → ${after.toFixed(3)} green's share)`);
await page.screenshot({ path: path.join(out, "ground-greened-close.png"), clip: { x: tapped.x - 160, y: tapped.y - 110, width: 320, height: 220 } });
await advance(MINUTE);
await page.screenshot({ path: path.join(out, "ground-greened-close-a-minute-on.png"), clip: { x: tapped.x - 160, y: tapped.y - 110, width: 320, height: 220 } });

// The dry green, left with no rain: nothing shows till it has gone DRY_AFTER without, then it browns, minute after minute.
const dry = middleOf(corner);
const RADIUS = 40;
const start = await groundAt(corner);
const startLook = greenness(greened, dry, RADIUS);
let minutesOn = 1;
const dryTo = async (minutes: number) => {
  await advance((minutes - minutesOn) * MINUTE);
  minutesOn = minutes;
  return { ground: await groundAt(corner), look: greenness(await shot(`dry-${minutes}min`), dry, RADIUS) };
};
let last = await dryTo(4);
check(last.ground === start, `4 minutes without rain, short of the ${DRY_AFTER} s land goes unharmed, it is as green (${last.ground.toFixed(2)})`);
for (const minutes of [7, 8, 9, 10]) {
  const now = await dryTo(minutes);
  check(now.ground < last.ground, `${minutes} minutes dry, its ground is browner (${last.ground.toFixed(2)} → ${now.ground.toFixed(2)})`);
  check(now.look < last.look + 0.002, `and looks it (${last.look.toFixed(3)} → ${now.look.toFixed(3)} green's share)`);
  last = now;
}
check(start - last.ground > 0.4, `over ten minutes the dry green browns well (${start.toFixed(2)} → ${last.ground.toFixed(2)})`);
check(last.look < startLook - 0.01, `and plainly looks browner than it did (${startLook.toFixed(3)} → ${last.look.toFixed(3)})`);
await page.screenshot({ path: path.join(out, "ground-dry-close.png"), clip: { x: Math.max(0, dry.x - 200), y: Math.max(0, dry.y - 140), width: 400, height: 280 } });

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
