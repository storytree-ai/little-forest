// Her hands as seen: builds the game, opens it at 1280x800 on a fixed seed with the meadow held still, screenshots it,
// plays a scripted run of touches through Chrome's touch input (a tap, a held tap, a double tap, a drag, a touch on
// the bottom strip, a second finger while one is down, a last tap) with green chosen, screenshots it again, and checks
// the pictures against the meadow's count of her greenings and where the spirit stood for each in the game's own
// state: every touch that should green did, once, in the cell she touched, and nothing else did; every greened cell
// shows the ground changed; the spirit stands at the last tap. No tap plants anything (ADR-0039), so green is the
// action her touches are checked by.
//
//   node packages/tablet/seen-hands.ts [out dir] [chrome path]
//
// Writes hands-before.png and hands-after.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { createAim } from "@little-forest/hands/aim";
import { createTray } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { createMeadow, MEADOW_SIZE } from "@little-forest/meadow/meadow";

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
await page.goto(`${url}?map=48&seed=7&ticks=60`);
// The game is ready once it has fetched and laid out its pictures; then a moment to draw.
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await page.waitForTimeout(500);
const before = await page.screenshot();

type Point = { x: number; y: number };
const fingertip = { radiusX: 6, radiusY: 6 };
async function touches(type: "touchStart" | "touchMove" | "touchEnd", points: (Point & { id: number })[]): Promise<void> {
  await touch.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((p) => ({ ...p, ...fingertip })) });
}
// The spirit has done what she sent it to: it is neither running nor in its gesture.
const idle = () =>
  page.waitForFunction(() => {
    const { spirit } = (window as unknown as { littleForest: { spirit: { travelling: boolean; dancing: number } } }).littleForest;
    return !spirit.travelling && spirit.dancing < 0;
  }, null, { timeout: 30_000 });
// A finger down at a point, held, wandering to another, lifted; then a moment, and, unless another touch follows at
// once, time for the spirit to run there and green. Its run and gesture take up to three seconds (spirit.ts), and it
// moves by the drawing's frames, at most a tenth of a second each, so on a slow headless frame rate longer: wait until
// it has done what she sent it to rather than for a fixed time.
async function tap(at: Point, { hold = 80, to = at, settle = 300, wait = true } = {}): Promise<void> {
  await touches("touchStart", [{ id: 1, ...at }]);
  await page.waitForTimeout(hold / 2);
  await touches("touchMove", [{ id: 1, ...to }]);
  await page.waitForTimeout(hold / 2);
  await touches("touchEnd", []);
  await page.waitForTimeout(settle);
  if (wait) await idle();
}

const A = { x: 420, y: 300 };
const B = { x: 860, y: 360 };
// C on bare dirt, clear of the green the forest opens with round the middle, so its greening shows.
const C = { x: 200, y: 400 };
const D = { x: 980, y: 360 };
const E = { x: 700, y: 190 };
// Green chosen first on the right-hand panel: a tap with walk chosen only walks (ADR-0038 D2).
const greenButton = createTray().layout(WIDTH, HEIGHT).find((button) => button.control === "green")!;
await tap({ x: greenButton.x + greenButton.width / 2, y: greenButton.y + greenButton.height / 2 }, { settle: 300 });
// After each touch, how many times she has greened and where the spirit stands: it stays where it greened.
const read = () =>
  page.evaluate(() => {
    const { meadow, spirit } = (window as unknown as { littleForest: { meadow: { greened: number }; spirit: { x: number; y: number } } }).littleForest;
    return { greened: meadow.greened, spirit: { x: spirit.x, y: spirit.y } };
  });
const greenings: Point[] = [];
let greenedSoFar = (await read()).greened;
async function note(): Promise<void> {
  const now = await read();
  for (let k = greenedSoFar; k < now.greened; k += 1) greenings.push(now.spirit);
  greenedSoFar = now.greened;
}
await tap(A);
await note();
await tap(B, { hold: 2000 });
await note();
await tap(C, { settle: 120, wait: false });
await tap({ x: C.x + 4, y: C.y + 3 });
await note();
await tap({ x: 260, y: 560 }, { to: { x: 420, y: 580 } });
await note();
await tap({ x: 640, y: HEIGHT - 20 });
await note();
await touches("touchStart", [{ id: 1, ...D }]);
await touches("touchStart", [{ id: 1, ...D }, { id: 2, x: 200, y: 200 }]);
await page.waitForTimeout(60);
await touches("touchEnd", [{ id: 1, ...D }]);
await page.waitForTimeout(60);
await touches("touchEnd", []);
await page.waitForTimeout(300);
await idle();
await note();
const greenedBeforeE = greenings.length;
await tap(E);
await note();
await page.waitForTimeout(500);
const after = await page.screenshot();
const state = await read();

const decode = (png: Buffer) =>
  page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
  }, png.toString("base64"));
const [was, now] = [await decode(before), await decode(after)];
await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
writeFileSync(path.join(out, "hands-before.png"), before);
writeFileSync(path.join(out, "hands-after.png"), after);

// The same camera and meadow here, to say where each touch lands on the ground and where things show on screen.
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
const aim = createAim(stage.camera, createMeadow({ seed: 7 }));
const ground = (p: Point) => aim(p.x, p.y, WIDTH, HEIGHT)!;
const screen = (x: number, y: number, lift = 0): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
// How many pixels changed between the two pictures, and how many are the spirit's violet, in a box around a point.
function around(p: Point, half: number, test: (at: number) => boolean): number {
  let count = 0;
  for (let y = Math.round(p.y - half); y <= p.y + half; y += 1) {
    for (let x = Math.round(p.x - half); x <= p.x + half; x += 1) if (x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT && test((y * WIDTH + x) * 4)) count += 1;
  }
  return count;
}
const changed = (at: number) => Math.abs(now[at]! - was[at]!) + Math.abs(now[at + 1]! - was[at + 1]!) + Math.abs(now[at + 2]! - was[at + 2]!) > 30;
// The spirit is a violet shadow-girl: bluer and redder than green, where the forest is green.
const violet = (at: number) => now[at + 2]! > 60 && now[at + 2]! > now[at + 1]! + 25 && now[at]! > now[at + 1]!;

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};
const expected = [A, B, C, D, E].map(ground);
check(greenedBeforeE === 4, `the tap, the held tap, the double tap (once) and the first of two fingers greened 4 times; the drag, the bottom strip and the second finger not at all (${greenedBeforeE})`);
check(state.greened === 5 && greenings.length === 5, `the last tap greened: 5 in all (${state.greened})`);
greenings.forEach((spot, k) => {
  const want = expected[k];
  check(want !== undefined && Math.floor(spot.x) === Math.floor(want.x) && Math.floor(spot.y) === Math.floor(want.y), `greening ${k + 1} is in the cell its touch landed in (${spot.x.toFixed(2)}, ${spot.y.toFixed(2)})`);
  const shown = around(screen(spot.x, spot.y), 10, changed);
  check(shown >= 25, `greening ${k + 1}'s cell shows the ground changed (${shown} pixels changed there)`);
});
const last = expected[4]!;
check(Math.hypot(state.spirit.x - last.x, state.spirit.y - last.y) < 0.01, `the spirit's position is the last tap's (${state.spirit.x.toFixed(2)}, ${state.spirit.y.toFixed(2)})`);
const head = around(screen(state.spirit.x, state.spirit.y, 0.5 * 1.3), 18, violet);
check(head >= 40, `the spirit is drawn standing there (${head} violet pixels of its head)`);
const start = around(screen(MEADOW_SIZE / 2, MEADOW_SIZE / 2, 0.5 * 1.3), 18, violet);
check(start < 5, `and no longer where it started (${start})`);
if (failures.length > 0) process.exit(1);
