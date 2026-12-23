// The living ground as seen (ADR-0032): builds the game, opens it at 1280x800 on a fixed seed with the meadow held
// still, and plays it through Chrome's touch input. It shoots the fresh forest, its dirt patches among the grass; taps a
// dirt patch and shoots the spirit having greened it; then moves the meadow on, minute by minute with no rain
// (window.littleForest.advance), and shoots the driest corner in sight browning. It checks the meadow's ground where she
// tapped and in the dry corner, and the pictures: the tapped patch greener on screen than before, the dry corner browner
// on screen at each step.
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
import { createMeadow, DIRT_GROUND, MEADOW_SIZE } from "@little-forest/meadow/meadow";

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
// Her taps plant once plant is chosen on the right-hand panel (ADR-0038 D2); a tap with nothing chosen only walks.
const plantButton = createTray().layout(WIDTH, HEIGHT).find((button) => button.control === "green")!;
await tap({ x: plantButton.x + plantButton.width / 2, y: plantButton.y + plantButton.height / 2 }, 300);
type Game = { meadow: import("@little-forest/meadow/meadow").Meadow; advance(ticks: number): void; showPlants(shown: boolean): void };
const game = <T>(read: string): Promise<T> => page.evaluate((body) => new Function("g", `return ${body}`)((window as unknown as { littleForest: Game }).littleForest), read) as Promise<T>;
const groundAt = (cell: number) => game<number>(`g.meadow.ground[${cell}]`);
const advance = async (ticks: number): Promise<void> => {
  await page.evaluate((n) => (window as unknown as { littleForest: Game }).littleForest.advance(n), ticks);
  await page.waitForTimeout(400);
};
// Shoots the game as she sees it, and returns the ground alone (no tufts, flowers, animals, spirit or scenery over it)
// for its colours to be read.
const shot = async (name: string): Promise<number[]> => {
  writeFileSync(path.join(out, `ground-${name}.png`), await page.screenshot());
  const shown = async (on: boolean) => {
    await page.evaluate((visible) => (window as unknown as { littleForest: Game }).littleForest.showPlants(visible), on);
    await page.waitForTimeout(300);
  };
  await shown(false);
  const png = await page.screenshot();
  await shown(true);
  return page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
  }, png.toString("base64"));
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
const screen = (x: number, y: number): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, 0, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const [rain] = createTray().layout(WIDTH, HEIGHT);
const clear = (at: Point, margin: number) =>
  at.x > margin && at.y > margin && at.x < WIDTH - margin && at.y < HEIGHT - margin && !(at.x < rain!.x + rain!.width * 2.5 + margin && at.y < rain!.y + rain!.height + margin);

// How green the ground looks in a disc of the screen: green's share of its colour, over the pixels there.
const greenness = (pixels: number[], at: Point, radius: number): number => {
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
const middleOf = (cell: number) => screen((cell % MEADOW_SIZE) + 0.5, Math.floor(cell / MEADOW_SIZE) + 0.5);
// A dirt patch near the middle of the screen, a cell of dirt among dirt, for her to tap.
const patch = cells
  .filter((cell) => meadow.ground[cell]! < DIRT_GROUND + 0.02 && clear(middleOf(cell), 200))
  .filter((cell) => [1, -1, MEADOW_SIZE, -MEADOW_SIZE].filter((step) => meadow.ground[cell + step]! < DIRT_GROUND + 0.05).length >= 2)
  .sort((a, b) => Math.hypot(middleOf(a).x - WIDTH / 2, middleOf(a).y - HEIGHT / 2) - Math.hypot(middleOf(b).x - WIDTH / 2, middleOf(b).y - HEIGHT / 2))[0]!;
// The driest green ground in sight, well off from the patch: a corner of the forest left with no rain.
const corner = cells
  .filter((cell) => meadow.ground[cell]! > 0.95 && clear(middleOf(cell), 120) && Math.hypot(middleOf(cell).x - middleOf(patch).x, middleOf(cell).y - middleOf(patch).y) > 300)
  .sort((a, b) => meadow.restWater[a]! - meadow.restWater[b]!)[0]!;
console.log(`the dirt patch at cell ${patch} (${JSON.stringify(middleOf(patch))}); the dry corner at cell ${corner} (${JSON.stringify(middleOf(corner))}), its water resting at ${meadow.restWater[corner]!.toFixed(2)}`);

const fresh = await shot("fresh");
check((await groundAt(patch)) < DIRT_GROUND + 0.02, `a fresh forest has brown dirt patches (${(await groundAt(patch)).toFixed(2)} at the one she will tap)`);

// Her tap on the dirt patch: the spirit runs there, plants, and greens it.
const tapped = middleOf(patch);
await tap(tapped);
check((await game<number>("g.meadow.flowerCount")) === 1, "her tap planted there");
check((await groundAt(patch)) === 1, `and greened the ground she tapped (${(await groundAt(patch)).toFixed(2)})`);
const greened = await shot("greened");
const [before, after] = [greenness(fresh, tapped, 40), greenness(greened, tapped, 40)];
check(after > before + 0.015, `the patch she tapped looks green now (${before.toFixed(3)} → ${after.toFixed(3)} green's share)`);
await page.screenshot({ path: path.join(out, "ground-greened-close.png"), clip: { x: tapped.x - 160, y: tapped.y - 110, width: 320, height: 220 } });
await advance(MINUTE);
await page.screenshot({ path: path.join(out, "ground-greened-close-a-minute-on.png"), clip: { x: tapped.x - 160, y: tapped.y - 110, width: 320, height: 220 } });

// The dry corner, left with no rain, minute after minute.
const dry = middleOf(corner);
let [lastGround, lastLook] = [await groundAt(corner), greenness(fresh, dry, 70)];
const start = lastGround;
for (const minutes of [2, 4, 6, 8]) {
  await advance(minutes === 2 ? MINUTE : 2 * MINUTE);
  const ground = await groundAt(corner);
  const look = greenness(await shot(`dry-${minutes}min`), dry, 70);
  check(ground < lastGround, `${minutes} minutes dry, the corner's ground is browner (${ground.toFixed(2)})`);
  check(look < lastLook + 0.002, `and looks it (${look.toFixed(3)} green's share)`);
  [lastGround, lastLook] = [ground, look];
}
check(start - lastGround > 0.4, `over eight minutes the dry corner browns well (${start.toFixed(2)} → ${lastGround.toFixed(2)})`);
check(lastLook < greenness(fresh, dry, 70) - 0.01, "and plainly looks browner than it did");
await page.screenshot({ path: path.join(out, "ground-dry-close.png"), clip: { x: Math.max(0, dry.x - 200), y: Math.max(0, dry.y - 140), width: 400, height: 280 } });

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
