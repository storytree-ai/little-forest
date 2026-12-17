// Rain and sun as seen: builds the game, opens it at 1280x800 on a fixed seed with the meadow held still, and plays a
// scripted flood and a scripted drought through Chrome's touch input. It plants seedlings in two spots and one more
// well away, chooses rain from the tray and rains on the first spot again and again, chooses sun and shines on the
// second again and again, then moves the meadow on (window.littleForest.advance) so the water is held there a while.
// It screenshots the rain falling, the sun shining, the warning (puddle and cracked ground, plants drooping and
// wilting) with the ground alone beside it, and the end. It checks the pictures against the game's own state: every
// puddle cell and only those shows water and every cracked cell and only those shows baked earth, cell by cell
// against the meadow's puddle and cracked arrays (themselves held against its water array); a plant losing health
// shows its harm's colour and a healthy one does not; the drowned and the dried are gone at the end and the one in
// good ground is not; the tray shows rain, then sun, as chosen, and seed again once left idle.
//
//   node packages/tablet/seen-weather.ts [out dir] [chrome path]
//
// Writes weather-*.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { islandEdge, RIM_CELLS } from "@little-forest/look-and-sound/island";
import { buildMeadowStage, GROUND_CELLS } from "@little-forest/look-and-sound/meadow-stage";
import { CRACK_BELOW, CRACK_GONE, DROWNING, MEADOW_SIZE, PUDDLE_ABOVE, PUDDLE_GONE, WILTING } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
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
await page.goto(`${url}?seed=7&ticks=60`);
// The game is ready once it has fetched and laid out its pictures; then a moment to draw.
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await page.waitForTimeout(500);

type Point = { x: number; y: number };
async function tap(at: Point, settle = 2200): Promise<void> {
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
  await page.waitForTimeout(80);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(settle);
}
const chosen = () => page.evaluate(() => document.querySelector<HTMLElement>("[data-chosen=true]")?.dataset.tool);
interface Seen {
  water: number[];
  puddle: number[];
  cracked: number[];
  flowers: { x: number; y: number; health: number; harm: number }[];
}
const state = (): Promise<Seen> =>
  page.evaluate(() => {
    const { meadow } = (window as unknown as { littleForest: { meadow: import("@little-forest/meadow/meadow").Meadow } }).littleForest;
    return {
      water: Array.from(meadow.water),
      puddle: Array.from(meadow.puddle),
      cracked: Array.from(meadow.cracked),
      flowers: Array.from({ length: meadow.flowerCount }, (_, k) => ({ x: meadow.flowerX[k]!, y: meadow.flowerY[k]!, health: meadow.flowerHealth[k]!, harm: meadow.harm(k) })),
    };
  });
const advance = async (ticks: number): Promise<void> => {
  await page.evaluate((n) => (window as unknown as { littleForest: { advance(n: number): void } }).littleForest.advance(n), ticks);
  await page.waitForTimeout(300);
};
const showPlants = async (shown: boolean): Promise<void> => {
  await page.evaluate((on) => (window as unknown as { littleForest: { showPlants(on: boolean): void } }).littleForest.showPlants(on), shown);
  await page.waitForTimeout(300);
};

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

// Where the tray's buttons are, as the game lays them out.
const [, rainButton, sunButton] = createTray().layout(WIDTH, HEIGHT).map((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }));
// Rain and sun fall just above the seedlings on screen, so the spirit, standing where it acted, hides none of them.
const FLOOD = { x: 420, y: 300 };
const DROUGHT = { x: 830, y: 300 };
const GOOD = { x: 620, y: 600 };
for (const at of [
  { x: FLOOD.x - 50, y: FLOOD.y + 45 },
  { x: FLOOD.x + 50, y: FLOOD.y + 65 },
  { x: DROUGHT.x - 50, y: DROUGHT.y + 45 },
  { x: DROUGHT.x + 50, y: DROUGHT.y + 65 },
  GOOD,
])
  await tap(at);
const planted = (await state()).flowers.length;
check(planted === 5, `five seedlings planted (${planted})`);

await tap(rainButton!, 300);
check((await chosen()) === "rain", "the tray shows rain chosen");
for (let k = 0; k < 4; k += 1) await tap(FLOOD);
await tap(FLOOD, 1300);
const raining = await page.screenshot();
writeFileSync(path.join(out, "weather-raining.png"), raining);
await page.waitForTimeout(1500);
await tap(sunButton!, 300);
check((await chosen()) === "sun", "the tray shows sun chosen");
for (let k = 0; k < 4; k += 1) await tap(DROUGHT);
await tap(DROUGHT, 1300);
writeFileSync(path.join(out, "weather-shining.png"), await page.screenshot());
const lastUse = Date.now();
// The sun's moment passes before the meadow moves on, so its warm light lies on nothing being checked.
await page.waitForTimeout(2000);

// Fifteen seconds of the meadow on: long enough for puddles to form and the ground to crack, and the plants there to
// start drooping and wilting, not long enough for any to die.
await advance(150);
const warned = await state();
const warning = await page.screenshot();
writeFileSync(path.join(out, "weather-warning.png"), warning);
await showPlants(false);
const groundOnly = await page.screenshot();
writeFileSync(path.join(out, "weather-warning-ground.png"), groundOnly);
await showPlants(true);

// Forty more seconds: the drowned and the dried are gone.
await advance(400);
const ended = await state();
const end = await page.screenshot();
writeFileSync(path.join(out, "weather-end.png"), end);
await page.waitForTimeout(Math.max(0, 10_500 - (Date.now() - lastUse)));
check((await chosen()) === "seed", "left idle, the tray is back to seed");

const decode = (png: Buffer) =>
  page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
  }, png.toString("base64"));
const [ground, plants, last] = [await decode(groundOnly), await decode(warning), await decode(end)];
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const screen = (x: number, y: number, lift = 0): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
type Rgb = [number, number, number];
const pixel = (pixels: number[], x: number, y: number): Rgb => {
  const at = (Math.round(y) * WIDTH + Math.round(x)) * 4;
  return [pixels[at]!, pixels[at + 1]!, pixels[at + 2]!];
};
// Water is blue; baked earth pale, warm and bright; the drowning violet; the dried autumn brown.
const water = ([r, g, b]: Rgb) => b > g + 15 && g > r + 15;
const baked = ([r, g, b]: Rgb) => r + g + b > 580 && b < g && b > 0.66 * r;
const violet = ([r, g, b]: Rgb) => b > r + 15 && r > g + 5;
const rust = ([r, g, b]: Rgb) => r > 70 && g < 0.47 * r && b < 0.35 * r;

// The game's own state holds together: a puddle stands only on water held high, cracks only on water held low.
const puddles = warned.puddle.flatMap((p, cell) => (p === 1 ? [cell] : []));
const cracks = warned.cracked.flatMap((c, cell) => (c === 1 ? [cell] : []));
check(puddles.length >= 3 && cracks.length >= 3, `the flood made puddles (${puddles.length} cells) and the drought cracked ground (${cracks.length} cells)`);
check(puddles.every((cell) => warned.water[cell]! >= PUDDLE_GONE), `every puddle stands on high water (above ${PUDDLE_GONE}; it forms above ${PUDDLE_ABOVE})`);
check(cracks.every((cell) => warned.water[cell]! <= CRACK_GONE), `every crack on low water (below ${CRACK_GONE}; it forms below ${CRACK_BELOW})`);

// Each visible ground cell, at its middle (where the ground's field holds the cell's own state, not a blend with its
// neighbours'), against its puddle and cracked state; off the island's rim.
const counts = { puddle: [0, 0], cracked: [0, 0], other: [0, 0] };
for (let j = 0; j < GROUND_CELLS; j += 1) {
  for (let i = 0; i < GROUND_CELLS; i += 1) {
    const cell = j * GROUND_CELLS + i;
    if (islandEdge(i + 0.5 - MEADOW_SIZE / 2, j + 0.5 - MEADOW_SIZE / 2) > -RIM_CELLS - 0.5) continue;
    for (const [u, v] of [[0.5, 0.5]] as const) {
      const p = screen(i + u, j + v);
      if (p.x < 2 || p.y < 2 || p.x >= WIDTH - 2 || p.y >= HEIGHT - 2) continue;
      const seen = pixel(ground, p.x, p.y);
      if (warned.puddle[cell] === 1) counts.puddle = [counts.puddle[0]! + (water(seen) ? 1 : 0), counts.puddle[1]! + 1];
      else if (warned.cracked[cell] === 1) counts.cracked = [counts.cracked[0]! + (baked(seen) ? 1 : 0), counts.cracked[1]! + 1];
      else counts.other = [counts.other[0]! + (water(seen) || baked(seen) ? 1 : 0), counts.other[1]! + 1];
    }
  }
}
check(counts.puddle[1]! > 0 && counts.puddle[0] === counts.puddle[1], `every puddle cell on screen shows water (${counts.puddle[0]} of ${counts.puddle[1]} points)`);
check(counts.cracked[1]! > 0 && counts.cracked[0] === counts.cracked[1], `every cracked cell on screen shows baked earth (${counts.cracked[0]} of ${counts.cracked[1]} points)`);
check(counts.other[0] === 0, `no other cell shows either (${counts.other[0]} of ${counts.other[1]} points)`);

// Each plant, in a box around it, against its health and harm.
function tinted(pixels: number[], x: number, y: number, test: (rgb: Rgb) => boolean): number {
  const p = screen(x, y, 0.2);
  let count = 0;
  for (let py = Math.round(p.y - 30); py <= p.y + 30; py += 1) for (let px = Math.round(p.x - 30); px <= p.x + 30; px += 1) if (test(pixel(pixels, px, py))) count += 1;
  return count;
}
const byHarm = { [DROWNING]: violet, [WILTING]: rust } as Record<number, (rgb: Rgb) => boolean>;
warned.flowers.forEach((flower, k) => {
  const showing = { violet: tinted(plants, flower.x, flower.y, violet), rust: tinted(plants, flower.x, flower.y, rust) };
  const at = `plant ${k + 1} (health ${flower.health.toFixed(2)}, harm ${flower.harm})`;
  if (flower.health === 1) check(showing.violet < 3 && showing.rust < 3, `${at} is healthy and shows neither harm (${showing.violet}, ${showing.rust} pixels)`);
  else {
    check(flower.health < 0.8 && flower.health > 0, `${at} is losing health and still alive`);
    const own = tinted(plants, flower.x, flower.y, byHarm[flower.harm]!);
    check(own >= 15, `${at} shows ${flower.harm === DROWNING ? "drooping, soggy violet" : "wilting, dry autumn brown"} (${own} pixels)`);
  }
});
const drowned = warned.flowers.filter((f) => f.harm === DROWNING).length;
const wilted = warned.flowers.filter((f) => f.harm === WILTING).length;
check(drowned >= 1 && wilted >= 1, `the flood drowns ${drowned} and the drought wilts ${wilted}`);
check(ended.flowers.length === warned.flowers.length - drowned - wilted, `at the end they are gone and the rest stand (${ended.flowers.length})`);
check(ended.flowers.every((f) => f.health === 1), "the ones left are healthy");
const gone = warned.flowers.filter((f) => f.harm !== 0);
check(gone.every((f) => tinted(last, f.x, f.y, (rgb) => violet(rgb) || rust(rgb)) === 0), "and nothing of the drowned or dried still shows");
if (failures.length > 0) process.exit(1);
