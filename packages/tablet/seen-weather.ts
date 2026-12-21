// Whole-forest weather as seen: builds the game, opens it at 1280x800 on a fixed seed with the meadow held still, and
// plays it through Chrome's touch input. It shoots the forest under a clear sky with the weather controls in the
// top-left corner; taps rain there and shoots the rain falling, then moves the meadow on a spell
// (window.littleForest.advance) and reads the water risen in every corner of the forest in sight, not one spot; taps
// sun and does the same for the sun's warmth and drying; with green chosen, taps the forest under rain and sees the
// ground greened, the weather controls never greening (no tap plants anything: ADR-0039); and keeps the rain up spell
// after spell until the forest floods, then leaves it to soak away. It checks the pictures against the clear sky's,
// quarter by quarter of the screen: rain and sun change every quarter.
//
//   node packages/tablet/seen-weather.ts [out dir] [chrome path]
//
// Writes weather-*.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { createAim } from "@little-forest/hands/aim";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { createMeadow, SPELL_SECONDS, SPELL_WATER } from "@little-forest/meadow/meadow";
import { TICK_HZ } from "@little-forest/meadow/clock";

const WIDTH = 1280;
const HEIGHT = 800;
const SPELL = SPELL_SECONDS * TICK_HZ;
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
await page.waitForTimeout(800);

type Point = { x: number; y: number };
async function tap(at: Point, settle = 2200): Promise<void> {
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
  await page.waitForTimeout(80);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(settle);
}
// Her taps green once green is chosen on the right-hand panel (ADR-0038 D2); a tap with walk chosen only walks.
const greenButton = createTray().layout(WIDTH, HEIGHT).find((button) => button.control === "green")!;
await tap({ x: greenButton.x + greenButton.width / 2, y: greenButton.y + greenButton.height / 2 }, 300);
// A tap on the forest sends the spirit to run there and kneel to green the ground, and only her newest tap acts. The
// spirit moves by the drawing's frames, at most a tenth of a second each: on a slow headless frame rate that takes
// longer than her eye would see, so wait until it has done what she sent it to before the next tap.
async function tapForest(at: Point): Promise<void> {
  await tap(at, 300);
  await page.waitForFunction(() => {
    const { spirit } = (window as unknown as { littleForest: { spirit: { travelling: boolean; planting: number } } }).littleForest;
    return !spirit.travelling && spirit.planting < 0;
  }, null, { timeout: 30_000 });
}
type Game = { meadow: import("@little-forest/meadow/meadow").Meadow; advance(ticks: number): void };
const game = <T>(read: string): Promise<T> => page.evaluate((body) => new Function("g", `return ${body}`)((window as unknown as { littleForest: Game }).littleForest), read) as Promise<T>;
const lit = () => page.evaluate(() => document.querySelector<HTMLElement>("[data-chosen=true]")?.dataset.weather ?? "none");
const water = () => game<number[]>("Array.from(g.meadow.water)");
const advance = async (ticks: number): Promise<void> => {
  await page.evaluate((n) => (window as unknown as { littleForest: Game }).littleForest.advance(n), ticks);
  await page.waitForTimeout(300);
};
const shot = async (name: string): Promise<Buffer> => {
  const png = await page.screenshot();
  writeFileSync(path.join(out, `weather-${name}.png`), png);
  return png;
};

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

// The cells of the forest in sight: the middle and a point well into each corner of the screen.
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const aim = createAim(stage.camera, createMeadow({ seed: 7 }));
const SIGHTS: Point[] = [
  { x: 640, y: 400 },
  { x: 260, y: 260 },
  { x: 1100, y: 160 },
  { x: 160, y: 700 },
  { x: 1120, y: 680 },
];
const cells = SIGHTS.map((at) => {
  const cell = aim(at.x, at.y, WIDTH, HEIGHT)!;
  return Math.floor(cell.y) * 48 + Math.floor(cell.x);
});

// The controls: two pictures in the top-left corner, nothing lit under a clear sky.
const [rainButton, sunButton] = createTray().layout(WIDTH, HEIGHT).map((b) => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 }));
const boxes = await page.evaluate(() =>
  Array.from(document.querySelectorAll<HTMLElement>("[data-weather]"), (el) => ({ weather: el.dataset.weather, ...el.getBoundingClientRect().toJSON() })),
);
check(boxes.length === 2 && boxes.every((b) => b.top === 0 && b.left < WIDTH / 4), `two weather controls, in the top-left corner (${JSON.stringify(boxes.map((b) => [b.weather, b.left, b.top]))})`);
check((await page.evaluate(() => document.querySelectorAll("button, input, select, a, [data-tool]").length)) === 0, "and nothing else on the page to steer by");
check((await lit()) === "none", "under a clear sky, neither is lit");
const clear = await shot("clear");

// Rain, over the whole forest.
let before = await water();
await tap(rainButton!, 1500);
check((await lit()) === "rain", "a tap on rain lights it");
check((await game<string>("g.meadow.weather")) === "rain", "and it rains over the forest");
const raining = await shot("raining");
await advance(SPELL);
let after = await water();
check(cells.every((cell) => after[cell]! > before[cell]! + SPELL_WATER * 0.5), `a spell of rain wets the forest everywhere in sight (${cells.map((c) => `${before[c]!.toFixed(2)}→${after[c]!.toFixed(2)}`).join(", ")})`);
check((await game<string>("g.meadow.weather")) === "clear", "then the sky clears");
await page.waitForTimeout(1200);
check((await lit()) === "none", "and the rain control goes back to rest");

// Sun, over the whole forest.
before = await water();
await tap(sunButton!, 1500);
check((await lit()) === "sun", "a tap on sun lights it");
const shining = await shot("shining");
await advance(SPELL);
after = await water();
check(cells.every((cell) => after[cell]! < before[cell]! - SPELL_WATER * 0.5), `a spell of sun dries the forest everywhere in sight (${cells.map((c) => `${before[c]!.toFixed(2)}→${after[c]!.toFixed(2)}`).join(", ")})`);
await page.waitForTimeout(1200);

// A tap on the forest still greens, rain or no rain, and plants nothing; the weather controls never green.
const greened = () => game<number>("g.meadow.greened");
const flowers = () => game<number>("g.meadow.flowerCount");
const [greenedBefore, flowersBefore] = [await greened(), await flowers()];
await tap(rainButton!, 400);
await tap(sunButton!, 400);
await tap(rainButton!, 400);
check((await greened()) === greenedBefore, "taps on the weather controls green nothing");
await tapForest({ x: 600, y: 520 });
await tapForest({ x: 760, y: 470 });
check((await greened()) === greenedBefore + 2, `a tap on the forest, in the rain, still greens (${greenedBefore} to ${await greened()})`);
check((await flowers()) === flowersBefore, `and plants nothing (${flowersBefore} plants, ${await flowers()} after)`);
await shot("greening-in-rain");

// Rain kept up spell after spell floods the forest; left alone, it soaks away again, slowly.
const puddles = () => game<number>("Array.from(g.meadow.puddle).filter((p) => p === 1).length");
let spells = 0;
while ((await puddles()) < 400 && spells < 12) {
  await tap(rainButton!, 200);
  await advance(SPELL);
  spells += 1;
}
await page.waitForTimeout(1500);
const flooded = await puddles();
check(flooded >= 400 && spells >= 3, `kept up for ${spells} spells, rain floods the forest (${flooded} puddle cells)`);
await shot("flooded");
await advance(600);
const soaking = await puddles();
await advance(2400);
const left = await puddles();
check(soaking > flooded / 4 && left < flooded / 4, `left alone under a clear sky it soaks away, slowly: ${flooded} puddle cells, ${soaking} a minute on, ${left} after five`);
await shot("soaked-away");

const decode = (png: Buffer) =>
  page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
  }, png.toString("base64"));
const [sky, rain, sun] = [await decode(clear), await decode(raining), await decode(shining)];
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

// How many pixels in each quarter of the screen (below the controls) differ from the clear sky's.
function changed(pixels: number[]): number[] {
  const quarters = [0, 0, 0, 0];
  for (let y = 120; y < HEIGHT; y += 2) {
    for (let x = 0; x < WIDTH; x += 2) {
      const at = (y * WIDTH + x) * 4;
      const off = Math.abs(pixels[at]! - sky[at]!) + Math.abs(pixels[at + 1]! - sky[at + 1]!) + Math.abs(pixels[at + 2]! - sky[at + 2]!);
      if (off > 40) quarters[(y < HEIGHT / 2 ? 0 : 2) + (x < WIDTH / 2 ? 0 : 1)]! += 1;
    }
  }
  return quarters;
}
const rainy = changed(rain);
const sunny = changed(sun);
check(rainy.every((n) => n > 300), `the rain shows in every quarter of the screen (${rainy.join(", ")} changed points)`);
check(sunny.every((n) => n > 2000), `the sun's warmth shows in every quarter of the screen (${sunny.join(", ")} changed points)`);
if (failures.length > 0) process.exit(1);
