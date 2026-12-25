// Plants growing as seen (ADR-0032 D3): builds the game, opens it at 1280x800 on a fixed seed with the meadow held
// still, and plays it through Chrome's touch input. No tap plants anything any more (ADR-0038, ADR-0039): flowers open
// by themselves where her green grows lush, and shrubs and trees come up there too. So with green chosen it taps free,
// comfortable ground near the middle of the screen and shoots the spirit running there, dancing its gesture, and
// the ground greened; then sows a flower, a shrub and a sapling beside it through the game's own state
// (g.meadow.plant(x, y, kind)). Then it moves the meadow on, a few seconds at a time (window.littleForest.advance), and
// shoots each of the three close up from its first sprout to full size, set in a strip, and the three together, full
// grown. It checks the meadow (the kinds, their stages in order, each full grown) and the spirit (the gesture before
// the ground greens).
//
//   node packages/tablet/seen-planting.ts [out dir] [chrome path]
//
// Writes planting-*.png (planting-grow-<kind>.png the strips), and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { EMBLEM_AT } from "@little-forest/look-and-sound/emblem-tree";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, FLOWER, FLOWER_SUN_BAND, FLOWER_WATER_BAND, GROWTH_SECONDS, MEADOW_SIZE, SHRUB, TREE } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
const HELD = 60;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
const NAMES = ["flower", "shrub", "tree"] as const;

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-planting-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const touch = await page.context().newCDPSession(page);
await page.goto(`${url}?map=48&seed=${SEED}&ticks=${HELD}`);
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await page.waitForTimeout(800);

type Point = { x: number; y: number };
type Game = { meadow: import("@little-forest/meadow/meadow").Meadow; spirit: import("@little-forest/hands/spirit").Spirit; advance(ticks: number): void; freeze(held: boolean): void };
const game = <T>(read: string): Promise<T> => page.evaluate((body) => new Function("g", `return ${body}`)((window as unknown as { littleForest: Game }).littleForest), read) as Promise<T>;
async function press(at: Point): Promise<void> {
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
  await page.waitForTimeout(80);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
}
const advance = async (ticks: number): Promise<void> => {
  await page.evaluate((n) => (window as unknown as { littleForest: Game }).littleForest.advance(n), ticks);
  await page.waitForTimeout(300);
};

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

// Where each point of the meadow shows on the screen, through the game's own camera.
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const screen = (x: number, y: number, lift = 0): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, meadow.heightAt(x, y) + lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const box = (x: number, y: number, width: number, height: number, lift = 0) => {
  const at = screen(x, y, lift);
  return { x: Math.round(Math.min(WIDTH - width, Math.max(0, at.x - width / 2))), y: Math.round(Math.min(HEIGHT - height, Math.max(0, at.y - height / 2))), width, height };
};
const tray = createTray().layout(WIDTH, HEIGHT);
// Clear of the weather in the top-left corner and of her actions down the right-hand edge.
const corner = Math.max(...tray.filter((button) => button.y === 0).map((button) => button.x + button.width));
const panel = Math.min(...tray.filter((button) => button.y > 0).map((button) => button.x));

// The same meadow, here: free ground near the middle of the screen, clear of the forest's still things by a tree's
// width, its water and sun in the plants' comfortable band, so what is sown there grows.
const meadow = createMeadow({ seed: SEED });
for (let tick = 0; tick < HELD; tick += 1) meadow.tick();
const still = [...sceneryPieces(MEADOW_SIZE), EMBLEM_AT];
const comfortable = (x: number, y: number): boolean => {
  const cell = Math.floor(y) * MEADOW_SIZE + Math.floor(x);
  const [water, sun] = [meadow.restWater[cell]!, meadow.sun[cell]!];
  return water > FLOWER_WATER_BAND[0] + 0.05 && water < FLOWER_WATER_BAND[1] - 0.05 && sun > FLOWER_SUN_BAND[0] + 0.05 && sun < FLOWER_SUN_BAND[1] - 0.05;
};
const spots: [number, number][] = [];
for (let y = 6.5; y < MEADOW_SIZE - 6; y += 0.5) for (let x = 6.5; x < MEADOW_SIZE - 6; x += 0.5) spots.push([x, y]);
const free = spots
  .filter(([x, y]) => still.every((piece) => Math.hypot(piece.x - x, piece.y - y) > 2.6) && comfortable(x, y))
  .filter(([x, y]) => {
    const at = screen(x, y);
    return at.x > corner + 120 && at.x < panel - 60 && at.y > 260 && at.y < HEIGHT - 140;
  })
  .sort(([ax, ay], [bx, by]) => Math.hypot(screen(ax, ay).x - WIDTH / 2, screen(ax, ay).y - HEIGHT / 2) - Math.hypot(screen(bx, by).x - WIDTH / 2, screen(bx, by).y - HEIGHT / 2));
check(free.length > 0, `free, comfortable ground near the middle of the screen (${free.length} spots)`);
// Spots three cells apart, so a grown tree's crown never hides its neighbour.
const chosen: [number, number][] = [];
for (const spot of free) if (chosen.every(([x, y]) => Math.hypot(x - spot[0], y - spot[1]) >= 3)) chosen.push(spot);

// Her tap, a few cells from where the spirit stands at the meadow's middle: shoot it on its way, then dancing its
// gesture, then the ground greened.
const first = chosen.findIndex(([x, y]) => Math.hypot(x - MEADOW_SIZE / 2, y - MEADOW_SIZE / 2) > 4);
chosen.unshift(...chosen.splice(first, 1));
const [fx, fy] = chosen[0]!;
// Green chosen first on the right-hand panel: a tap with walk chosen only walks (ADR-0038 D2).
const greenButton = tray.find((button) => button.control === "green")!;
await press({ x: greenButton.x + greenButton.width / 2, y: greenButton.y + greenButton.height / 2 });
await page.waitForTimeout(300);
console.log(`the tap at (${fx}, ${fy}), on screen (${screen(fx, fy).x.toFixed(0)}, ${screen(fx, fy).y.toFixed(0)})`);
await press(screen(fx, fy));
await page.waitForTimeout(250);
await page.screenshot({ path: path.join(out, "planting-1-running.png") });
// Its clock held still midway through the gesture, for the pictures.
await page.waitForFunction(
  () => {
    const g = (window as unknown as { littleForest: Game }).littleForest;
    if (g.spirit.dancing < 0.2) return false;
    g.freeze(true);
    return true;
  },
  null,
  { timeout: 5000 },
);
await page.waitForTimeout(300);
check((await game<number>("g.meadow.greened")) === 0, `the spirit dances its greening dance (${(await game<number>("g.spirit.dancing")).toFixed(2)} through), and the ground is not greened yet`);
await page.screenshot({ path: path.join(out, "planting-2-dancing.png") });
await page.screenshot({ path: path.join(out, "planting-2-dancing-close.png"), clip: box(fx, fy, 360, 240, 0.4) });
await game("g.freeze(false)");
// The ground greens as she dances (ADR-0040 D2): waited for till her dance is over too.
await page.waitForFunction(() => {
  const { meadow, spirit } = (window as unknown as { littleForest: Game }).littleForest;
  return meadow.greened === 1 && spirit.dancing < 0;
}, null, { timeout: 5000 });
check((await game<number>("g.spirit.dancing")) === -1 && (await game<number>("g.meadow.flowerCount")) === 0, "the gesture over, the ground is greened, and nothing is planted");
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(out, "planting-3-sprout.png") });
await page.screenshot({ path: path.join(out, "planting-3-sprout-close.png"), clip: box(fx, fy, 360, 240, 0.4) });

// A flower, a shrub and a sapling sown on the spots from her tap on, through the game's own state.
const kinds = new Map<number, number>();
for (const [k, kind] of [FLOWER, SHRUB, TREE].entries()) {
  const [x, y] = chosen[k] ?? [0, 0];
  const plant = await game<number>(`g.meadow.plant(${x}, ${y}, ${kind})`);
  if (plant >= 0 && (await game<number>(`g.meadow.flowerKind[${plant}]`)) === kind) kinds.set(kind, plant);
}
const all = await game<number[]>(`Array.from(g.meadow.flowerKind.slice(0, g.meadow.flowerCount))`);
console.log(`sown: ${all.map((kind) => NAMES[kind]).join(", ")}`);
check(kinds.size === 3, "a flower, a shrub and a sapling sown");

// The spirit steps off where she greened, so it does not stand in front of the flower (the pictures' doing, not hers).
await page.evaluate(() => {
  const { spirit } = (window as unknown as { littleForest: Game }).littleForest;
  spirit.goTo(spirit.x + 1.5, spirit.y + 2, () => {});
});
await page.waitForTimeout(2500);

// Each of the three from its first sprout to full size, a few seconds at a time.
const step = Math.round((GROWTH_SECONDS[TREE] / 12) * TICK_HZ);
const stages = new Map<number, number[]>();
const growth = new Map<number, number[]>();
const frames = new Map<number, { picture: Buffer; said: string }[]>();
const SHOWN = [0, 1, 2, 3, 4, 6, 8, 10, 13];
for (let frame = 0; frame <= 13; frame += 1) {
  for (const [kind, plant] of kinds) {
    const [x, y] = [await game<number>(`g.meadow.flowerX[${plant}]`), await game<number>(`g.meadow.flowerY[${plant}]`)];
    const lift = kind === TREE ? 1.2 : 0.4;
    const picture = await page.screenshot({ clip: box(x, y, 220, kind === TREE ? 260 : 180, lift) });
    if (SHOWN.includes(frame)) frames.set(kind, [...(frames.get(kind) ?? []), { picture, said: `${Math.round((frame * step) / TICK_HZ)} s` }]);
    stages.set(kind, [...(stages.get(kind) ?? []), await game<number>(`g.meadow.stage(${plant})`)]);
    growth.set(kind, [...(growth.get(kind) ?? []), await game<number>(`g.meadow.flowerGrowth[${plant}]`)]);
  }
  if (frame === 6) await page.screenshot({ path: path.join(out, "planting-4-growing.png") });
  await advance(step);
}
for (const [kind, seen] of stages) {
  const grew = growth.get(kind)!;
  console.log(`  ${NAMES[kind]}: stages ${seen.join(" ")}; growth ${grew.map((g) => g.toFixed(2)).join(" ")}`);
  check(seen[0] === 0 && seen.at(-1) === 2 && seen.every((s, k) => k === 0 || s >= seen[k - 1]!), `the ${NAMES[kind]} grows from its first sprout through its stages to full size`);
  check(seen.includes(1), `and is seen in its middle stage on the way`);
}
await page.screenshot({ path: path.join(out, "planting-5-grown.png") });
for (const [kind, shown] of frames) writeFileSync(path.join(out, `planting-grow-${NAMES[kind]}.png`), await strip(shown, kind === TREE ? 260 : 180));

// Pictures in a row, each with the seconds since it was sown under it, for Mick.
async function strip(items: { picture: Buffer; said: string }[], height: number): Promise<Buffer> {
  const sheet = await browser.newPage({ viewport: { width: 230 * items.length, height: height + 40 }, deviceScaleFactor: 1 });
  const cells = items.map(({ picture, said }) => `<figure><img src="data:image/png;base64,${picture.toString("base64")}"><figcaption>${said}</figcaption></figure>`).join("");
  await sheet.setContent(`<style>body{margin:0;display:flex;background:#222;font:14px sans-serif;color:#eee}figure{margin:5px;width:220px;text-align:center}img{width:220px;height:${height}px}</style>${cells}`);
  const picture = await sheet.screenshot();
  await sheet.close();
  return picture;
}

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
writeFileSync(path.join(out, "planting-kinds.json"), JSON.stringify({ seed: SEED, kinds: all.map((kind) => NAMES[kind]) }, null, 2) + "\n");
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
