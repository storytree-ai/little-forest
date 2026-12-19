// The water she makes, as seen (ADR-0032): builds the game, opens it at 1280x800 on a fixed seed with the meadow held
// still, and plays it through Chrome's touch input. It taps the water control and then the forest near the middle of
// the screen, and the spirit makes a pond there; the water control again and a tap a few cells off, and a river runs
// from the pond to it. Then it moves the meadow on, minute by minute with no rain (window.littleForest.advance), and
// shoots the ground round the water staying green while the driest corner in sight browns. It checks the meadow (a
// pond, then a river, the ground round them green, the corner brown) and the pictures (blue where the water is, the
// water's banks greener on screen than the dry corner).
//
//   node packages/tablet/seen-water.ts [out dir] [chrome path]
//
// Writes water-*.png, and exits non-zero if a check fails.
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
import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, FEED_REACH, MEADOW_SIZE } from "@little-forest/meadow/meadow";
import { POND_RADIUS } from "@little-forest/meadow/water";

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
await page.goto(`${url}?seed=${SEED}&ticks=60`);
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await page.waitForTimeout(800);

type Point = { x: number; y: number };
async function tap(at: Point, settle = 3000): Promise<void> {
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
  await page.waitForTimeout(80);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(settle);
}
type Game = { meadow: import("@little-forest/meadow/meadow").Meadow; advance(ticks: number): void };
const game = <T>(read: string): Promise<T> => page.evaluate((body) => new Function("g", `return ${body}`)((window as unknown as { littleForest: Game }).littleForest), read) as Promise<T>;
const groundAt = (cell: number) => game<number>(`g.meadow.ground[${cell}]`);
const advance = async (ticks: number): Promise<void> => {
  await page.evaluate((n) => (window as unknown as { littleForest: Game }).littleForest.advance(n), ticks);
  await page.waitForTimeout(400);
};
// Shoots the game as she sees it, and returns its pixels for their colours to be read.
const shot = async (name: string): Promise<number[]> => {
  const png = await page.screenshot();
  writeFileSync(path.join(out, `water-${name}.png`), png);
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

// Where each point of the meadow shows on the screen, through the game's own camera.
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const screen = (x: number, y: number): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, 0, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const tray = createTray().layout(WIDTH, HEIGHT);
const waterButton = tray.find((button) => button.control === "water")!;
const control: Point = { x: waterButton.x + waterButton.width / 2, y: waterButton.y + waterButton.height / 2 };
const clear = (at: Point, margin: number) =>
  at.x > margin &&
  at.y > margin &&
  at.x < WIDTH - margin &&
  at.y < HEIGHT - margin &&
  tray.every((b) => at.x < b.x - margin || at.x > b.x + b.width + margin || at.y < b.y - margin || at.y > b.y + b.height + margin);

// A colour's share of the pixels' colour in a disc of the screen.
const share = (pixels: number[], at: Point, radius: number, channel: 1 | 2): number => {
  let [sum, n] = [0, 0];
  for (let y = Math.round(at.y - radius); y <= at.y + radius; y += 1) {
    for (let x = Math.round(at.x - radius); x <= at.x + radius; x += 1) {
      if ((x - at.x) ** 2 + (y - at.y) ** 2 > radius * radius) continue;
      const k = (y * WIDTH + x) * 4;
      sum += pixels[k + channel]! / (pixels[k]! + pixels[k + 1]! + pixels[k + 2]! + 1);
      n += 1;
    }
  }
  return sum / n;
};

// The same fresh meadow, here: open green ground near the middle of the screen, away from the forest's still things,
// for a pond and a river beside it; and the driest green ground in sight well off from them, for the corner that browns.
const meadow = createMeadow({ seed: SEED });
for (let tick = 0; tick < 60; tick += 1) meadow.tick();
const still = sceneryPieces(MEADOW_SIZE);
const open = (x: number, y: number, room: number) => still.every((piece) => Math.hypot(piece.x - x, piece.y - y) > room);
const spots: [number, number][] = [];
for (let y = 4.5; y < MEADOW_SIZE - 4; y += 1) for (let x = 4.5; x < MEADOW_SIZE - 4; x += 1) spots.push([x, y]);
const cellOf = (x: number, y: number) => Math.floor(y) * MEADOW_SIZE + Math.floor(x);
// Just past how far the water feeds the ground round it.
const far = FEED_REACH + POND_RADIUS + 0.5;
const corner = spots
  .map(([x, y]) => cellOf(x, y))
  .filter((cell) => meadow.ground[cell]! > 0.95 && clear(screen((cell % MEADOW_SIZE) + 0.5, Math.floor(cell / MEADOW_SIZE) + 0.5), 80))
  .sort((a, b) => meadow.restWater[a]! - meadow.restWater[b]!)[0]!;
const [cx, cy] = [(corner % MEADOW_SIZE) + 0.5, Math.floor(corner / MEADOW_SIZE) + 0.5];
// Across her screen and a little down it, under the camera looking along the meadow's diagonal.
const RIVER: [number, number] = [4.5, -2.5];
const [pondAt] = spots
  .filter(([x, y]) => open(x, y, POND_RADIUS + 1.5) && open(x + RIVER[0] / 2, y + RIVER[1] / 2, 1.5) && open(x + RIVER[0], y + RIVER[1], 1.5))
  .filter(([x, y]) => clear(screen(x, y), 120) && clear(screen(x + RIVER[0], y + RIVER[1]), 120))
  .filter(([x, y]) => Math.hypot(x - cx, y - cy) > far && Math.hypot(x + RIVER[0] - cx, y + RIVER[1] - cy) > far)
  .sort(([ax, ay], [bx, by]) => Math.hypot(screen(ax, ay).x - WIDTH / 2, screen(ax, ay).y - HEIGHT / 2) - Math.hypot(screen(bx, by).x - WIDTH / 2, screen(bx, by).y - HEIGHT / 2));
const [px, py] = pondAt!;
const [rx, ry] = [px + RIVER[0], py + RIVER[1]];
const middleOf = (cell: number) => screen((cell % MEADOW_SIZE) + 0.5, Math.floor(cell / MEADOW_SIZE) + 0.5);
// A bank: ground a cell out from the pond's edge, on its far side from the river.
const bank = cellOf(px - POND_RADIUS - 1, py);
console.log(`the pond at (${px}, ${py}), the river to (${rx}, ${ry}); its bank at cell ${bank}; the dry corner at cell ${corner}, its water resting at ${meadow.restWater[corner]!.toFixed(2)}`);

const fresh = await shot("fresh");

// The water control, then her tap: the spirit runs there and makes a pond.
await tap(control, 400);
await tap(screen(px, py));
check((await game<number>("g.meadow.waters.length")) === 1, "the water control and a tap made water");
check((await game<number>("g.meadow.waters[0].points.length")) === 2, "a pond, where she tapped");
check((await game<number>("g.meadow.flowerCount")) === 0, "and planted nothing");
const ponded = await shot("pond");
check(share(ponded, screen(px, py), 18, 2) > share(fresh, screen(px, py), 18, 2) + 0.08, `the pond shows blue (${share(fresh, screen(px, py), 18, 2).toFixed(3)} → ${share(ponded, screen(px, py), 18, 2).toFixed(3)} blue's share)`);

// The water control again, and a tap a few cells off: a river runs from the pond to it.
await tap(control, 400);
await tap(screen(rx, ry));
check((await game<number>("g.meadow.waters.length")) === 2, "a second water tap beside her pond made more water");
check((await game<number>("g.meadow.waters[1].points.length")) > 8, "a stretch of river, running from the pond to her tap");
const rivered = await shot("river");
const riverMiddle = screen(...(await game<[number, number]>("[g.meadow.waters[1].points[Math.floor(g.meadow.waters[1].points.length / 4) * 2], g.meadow.waters[1].points[Math.floor(g.meadow.waters[1].points.length / 4) * 2 + 1]]")));
check(share(rivered, riverMiddle, 5, 2) > share(fresh, riverMiddle, 5, 2) + 0.08, "the river shows blue along its course");
const pondScreen = screen((px + rx) / 2, (py + ry) / 2);
const close = { x: Math.max(0, pondScreen.x - 260), y: Math.max(0, pondScreen.y - 170), width: 520, height: 340 };
await page.screenshot({ path: path.join(out, "water-close.png"), clip: close });

// No rain, minute after minute: the ground round the water stays green, the dry corner browns.
let last: number[] = [];
for (const minutes of [4, 8]) {
  await advance(4 * MINUTE);
  const pixels = (last = await shot(`dry-${minutes}min`));
  console.log(`  ${minutes} minutes: bank ${(await groundAt(bank)).toFixed(2)}, corner ${(await groundAt(corner)).toFixed(2)}; on screen green's share by the bank ${share(pixels, middleOf(bank), 14, 1).toFixed(3)}, in the corner ${share(pixels, middleOf(corner), 50, 1).toFixed(3)}`);
}
check((await groundAt(bank)) > 0.95, `eight minutes dry, the ground by the pond is still green (${(await groundAt(bank)).toFixed(2)})`);
check((await groundAt(corner)) < 0.6, `while the dry corner has browned (${(await groundAt(corner)).toFixed(2)})`);
check(share(last, middleOf(bank), 14, 1) > share(last, middleOf(corner), 50, 1) + 0.01, "and on screen the pond's bank is greener than the dry corner");
await page.screenshot({ path: path.join(out, "water-close-8min.png"), clip: close });
const dry = middleOf(corner);
await page.screenshot({ path: path.join(out, "water-dry-corner-8min.png"), clip: { x: Math.max(0, dry.x - 200), y: Math.max(0, dry.y - 140), width: 400, height: 280 } });

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
