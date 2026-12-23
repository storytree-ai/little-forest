// Her dances and her rain as seen (ADR-0040 D2, ADR-0041 D4): builds the game, opens it at 1280x800 on a fixed seed with
// the meadow held still, and plays it through Chrome's touch input. She walks to one side of the screen and dances for
// rain: it shoots the rain falling round her, reads which cells it wets, and checks the picture against the clear sky's:
// changed near her, and not on the far side. The spell over, the sun comes back out there. She lowers a dip, dances for
// rain beside it, and it fills. Then for each of her powers it taps its picture (and, but for rain, the forest), holds
// the clock as she begins to dance and steps her through half the dance, a picture each step, in one strip a dance; it
// reads the land move and the ground green as she dances.
//
//   node packages/tablet/seen-dances.ts [out dir] [chrome path] [rain|dances]
//
// The last runs one half alone, so the two can run side by side.
//
// Writes dances-*.png, and exits non-zero if a check fails.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { DANCE_SECONDS, type Dance } from "@little-forest/hands/spirit";
import { createTray, type Control } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { MEADOW_SIZE, SHOWER_REACH, SPELL_SECONDS } from "@little-forest/meadow/meadow";
import { FLOODED } from "@little-forest/meadow/water";

const WIDTH = 1280;
const HEIGHT = 800;
const SPELL = SPELL_SECONDS * TICK_HZ;
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";
const half = process.argv[4];
mkdirSync(out, { recursive: true });

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-dances-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

type Point = { x: number; y: number };
type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  spirit: import("@little-forest/hands/spirit").Spirit;
  advance(ticks: number): void;
  freeze(held: boolean): void;
};
const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const buttons = createTray().layout(WIDTH, HEIGHT);
const middleOf = (control: Control): Point => {
  const b = buttons.find((button) => button.control === control)!;
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
};

const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--ignore-gpu-blocklist", "--use-gl=angle"] });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
const touch = await page.context().newCDPSession(page);
await page.goto(`${url}?map=48&seed=7&ticks=60`);
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await page.waitForTimeout(800);

const game = <T>(read: string): Promise<T> => page.evaluate((body) => new Function("g", body)((window as unknown as { littleForest: Game }).littleForest), read) as Promise<T>;
async function tap(at: Point): Promise<void> {
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
  await page.waitForTimeout(80);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(300);
}
const settled = () => page.waitForFunction(() => {
  const { spirit } = (window as unknown as { littleForest: Game }).littleForest;
  return !spirit.travelling && spirit.dancing < 0;
}, null, { timeout: 30_000 });
// Where a point of the meadow shows on the screen, on its ground.
const screen = async (x: number, y: number): Promise<Point> => {
  const p = new Vector3(x - MEADOW_SIZE / 2, await game<number>(`return g.meadow.heightAt(${x}, ${y})`), y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const her = async (): Promise<Point> => game<Point>("return { x: g.spirit.x, y: g.spirit.y }");
const shot = async (name: string): Promise<Buffer> => {
  const png = await page.screenshot();
  writeFileSync(path.join(out, `dances-${name}.png`), png);
  return png;
};
const advance = async (ticks: number): Promise<void> => {
  await game(`g.advance(${ticks})`);
  await page.waitForTimeout(300);
};
const lit = () => page.evaluate(() => document.querySelector<HTMLElement>("[data-weather=rain]")?.dataset.chosen);

const decode = (png: Buffer) =>
  page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
  }, png.toString("base64"));
async function rainNearHer(): Promise<void> {
// 1. She walks to the left of the screen, and dances for rain there.
await tap(middleOf("walk"));
await tap({ x: 400, y: 460 });
await settled();
const place = await her();
const clear = await shot("clear");
const before = await game<number[]>("return Array.from(g.meadow.water)");
await tap(middleOf("rain"));
await settled();
await page.waitForTimeout(700);
check((await game<string>("return g.meadow.weather")) === "rain" && (await lit()) === "true", "she has danced, and it rains");
const raining = await shot("raining");
await advance(SPELL);
const after = await game<number[]>("return Array.from(g.meadow.water)");
const fed = await game<number[]>("return Array.from(g.meadow.fed)");
const wetted = after.flatMap((water, cell) => (water > before[cell]! + 0.01 && fed[cell] === 0 ? [Math.hypot((cell % MEADOW_SIZE) + 0.5 - place.x, Math.floor(cell / MEADOW_SIZE) + 0.5 - place.y)] : []));
check(wetted.length > 12 && Math.max(...wetted) < SHOWER_REACH, `it wets the ground near her and nowhere else (${wetted.length} cells, the furthest ${Math.max(...wetted).toFixed(1)} from her)`);
check((await game<string>("return g.meadow.weather")) === "clear", "then the sky clears");
await page.waitForTimeout(1200);
check((await lit()) !== "true", "and the rain picture goes back to rest");
await shot("sun-after-rain");
const flooded = await game<number>(`return Array.from(g.meadow.depth).filter((d, cell) => g.meadow.bed[cell] === 0 && d > ${FLOODED}).length`);
check(flooded === 0, "and one dance floods nothing");

// 2. A dip lowered, and rain danced for beside it, fills.
const dip = { x: 28.5, y: 25.5 };
await tap(middleOf("dig"));
for (let k = 0; k < 2; k += 1) {
  await tap(await screen(dip.x, dip.y));
  await settled();
}
const dipCell = Math.floor(dip.y) * MEADOW_SIZE + Math.floor(dip.x);
await shot("dip-dry");
const dry = await game<number>(`return g.meadow.open[${dipCell}]`);
await tap(middleOf("rain"));
await settled();
await advance(SPELL + 20);
check(dry === 0 && (await game<number>(`return g.meadow.open[${dipCell}]`)) === 1, "one rain dance beside a dip she lowered fills it with water");
await page.waitForTimeout(400);
await shot("dip-filled");

const [sky, rain] = [await decode(clear), await decode(raining)];
const middle = await screen(place.x, place.y);
// What share of the screen's points between these distances across from her differ from the clear sky's.
function changed(from: number, to: number): number {
  let [differ, all] = [0, 0];
  for (let y = 130; y < HEIGHT; y += 2) {
    for (let x = 0; x < WIDTH - 130; x += 2) {
      const across = Math.abs(x - middle.x);
      if (across < from || across >= to || Math.abs(y - middle.y) > 200) continue;
      const at = (y * WIDTH + x) * 4;
      all += 1;
      if (Math.abs(rain[at]! - sky[at]!) + Math.abs(rain[at + 1]! - sky[at + 1]!) + Math.abs(rain[at + 2]! - sky[at + 2]!) > 24) differ += 1;
    }
  }
  return differ / all;
}
// A cell is 1280 / 22 = 58 px across the screen.
const [near, far] = [changed(0, 170), changed(400, WIDTH)];
check(near > 0.6 && far < 0.03, `on the screen the rain is round her, and the rest lies in the sun as before (${(near * 100).toFixed(0)}% changed near her, ${(far * 100).toFixed(1)}% far off)`);
}

async function eachDance(): Promise<void> {
// 3. Each dance, held and stepped through its first two beats.
const STEPS = 8;
const strips: { dance: Dance; frames: Buffer[] }[] = [];
const spots: Record<Dance, Point> = { green: { x: 27, y: 22 }, dig: { x: 21, y: 25 }, raise: { x: 25, y: 28 }, rain: { x: 24, y: 24 } };
for (const dance of ["green", "dig", "raise", "rain"] as const) {
  await tap(middleOf(dance === "rain" ? "walk" : dance));
  const spot = spots[dance];
  await tap(await screen(spot.x, spot.y));
  if (dance === "rain") {
    await settled();
    await tap(middleOf("rain"));
  }
  await page.waitForFunction((wanted) => {
    const g = (window as unknown as { littleForest: Game }).littleForest;
    if (g.spirit.dance !== wanted) return false;
    g.freeze(true);
    return true;
  }, dance, { timeout: 30_000, polling: "raf" });
  if (dance === "rain") check((await lit()) === "true", "the rain picture lights as she begins to dance for it");
  const at = await her();
  const seen = await screen(at.x, at.y);
  const cell = Math.floor(at.y) * MEADOW_SIZE + Math.floor(at.x);
  const read = () => game<{ height: number; ground: number }>(`return { height: g.meadow.height[${cell}], ground: g.meadow.ground[${cell}] }`);
  const before = await read();
  const frames: Buffer[] = [];
  let through = await game<number>("return g.spirit.dancing");
  for (let k = 0; k < STEPS; k += 1) {
    const next = (k + 0.5) / (STEPS * 2);
    if (next > through) await game(`g.spirit.step(${(next - through) * DANCE_SECONDS})`);
    through = Math.max(through, next);
    await page.waitForTimeout(120);
    frames.push(await page.screenshot({ clip: { x: Math.round(seen.x - 70), y: Math.round(seen.y - 100), width: 140, height: 140 } }));
  }
  const during = await read();
  check(await game<boolean>(`return g.spirit.dance === "${dance}"`), `${dance}: still dancing half way`);
  if (dance === "dig") check(during.height < before.height, `the land goes down as she dances (${before.height.toFixed(2)} to ${during.height.toFixed(2)})`);
  if (dance === "raise") check(during.height > before.height, `the land rises as she dances (${before.height.toFixed(2)} to ${during.height.toFixed(2)})`);
  if (dance === "green") check(during.ground === 1, "the ground greens as she dances");
  strips.push({ dance, frames });
  await game("g.freeze(false)");
  await settled();
}
// Every dance's strip, one above the next.
const sheet = await browser.newPage({ viewport: { width: 60 + STEPS * 150, height: strips.length * 150 }, deviceScaleFactor: 1 });
await sheet.setContent(
  `<style>body{margin:0;background:#222;font:14px sans-serif;color:#eee}div{display:flex;align-items:center;height:150px}span{width:60px;text-align:center}img{margin:5px}</style>${strips
    .map(({ dance, frames }) => `<div><span>${dance}</span>${frames.map((frame) => `<img src="data:image/png;base64,${frame.toString("base64")}">`).join("")}</div>`)
    .join("")}`,
);
await sheet.screenshot({ path: path.join(out, "dances-frames.png") });

}

if (half !== "dances") await rainNearHer();
if (half !== "rain") await eachDance();
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

if (failures.length > 0) process.exit(1);
