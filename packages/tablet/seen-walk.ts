// The bigger map as walked (ADR-0040 D5): builds the game, opens it at 1280x800 on a fixed seed, and has her walk off
// one way by tapping toward the screen's edge, several screens, then back, then off another way. Checks that the camera
// comes to rest on the spirit; that the ground is there in every picture, right to the screen's corners, on the way as
// well as at rest; that a tap held while the view moves lands on what was under her finger as she touched; and that what
// she dug far off, and greened where she started, is there when she comes back.
//
//   node packages/tablet/seen-walk.ts [out dir] [chrome path]
//
// Writes walk-start.png, walk-moving.png, walk-east.png, walk-back.png and walk-west.png, and exits non-zero if a check
// fails. About half a minute.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";

const [WIDTH, HEIGHT] = [1280, 800];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-seen-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"] });
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.goto(`${url}?seed=7&ticks=300`);
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await page.waitForTimeout(500);

const failures: string[] = [];
const check = (ok: boolean, said: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

interface Point {
  x: number;
  y: number;
}
const game = <T>(read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; return ${read}; })()`) as Promise<T>;
const spirit = () => game<Point>("({ x: g.spirit.x, y: g.spirit.y })");
const looking = () => game<Point>("({ x: g.follow.x, y: g.follow.y })");
const apart = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
const size = await game<number>("g.meadow.size");
// The spirit has done what she sent it to, and the camera has come to rest on it.
const settled = async (): Promise<void> => {
  await page.waitForFunction("!window.littleForest.spirit.travelling && window.littleForest.spirit.dancing < 0", null, { timeout: 30_000 });
  await page.waitForFunction("Math.hypot(window.littleForest.follow.x - window.littleForest.spirit.x, window.littleForest.follow.y - window.littleForest.spirit.y) < 0.01", null, { timeout: 30_000 });
  await page.waitForTimeout(150);
};
// Where a point of the forest shows on the screen when the camera looks at `from`, through the game's own camera.
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
const screen = async (at: Point, from: Point): Promise<Point> => {
  const height = await game<number>(`g.meadow.heightAt(${at.x}, ${at.y})`);
  stage.look(from.x - size / 2, from.y - size / 2);
  const p = new Vector3(at.x - size / 2, height, at.y - size / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const buttons = createTray().layout(WIDTH, HEIGHT);
const choose = async (action: string): Promise<void> => {
  const { x, y, width, height } = buttons.find((button) => button.control === action)!;
  await page.mouse.click(x + width / 2, y + height / 2);
  await page.waitForTimeout(450);
};
// A picture, with every one of its edges looked over for the bare backdrop past the land.
async function picture(name: string): Promise<void> {
  const shot = await page.screenshot();
  writeFileSync(path.join(out, `walk-${name}.png`), shot);
  const pixels = await page.evaluate(async (data) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${data}`)).blob());
    const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext("2d")!;
    context.drawImage(bitmap, 0, 0);
    const { data: all } = context.getImageData(0, 0, bitmap.width, bitmap.height);
    const edge: number[][] = [];
    const at = (x: number, y: number): number => edge.push([...all.slice((y * bitmap.width + x) * 4, (y * bitmap.width + x) * 4 + 3)]);
    for (let x = 0; x < bitmap.width; x += 1) at(x, 0), at(x, bitmap.height - 1);
    for (let y = 0; y < bitmap.height; y += 1) at(0, y), at(bitmap.width - 1, y);
    return edge;
  }, shot.toString("base64"));
  // The longest run along the edges of one exact colour: the painted ground never holds one long; an empty backdrop does.
  let [run, longest] = [0, 0];
  for (let k = 4; k < pixels.length; k += 1) {
    run = pixels[k]!.every((v, c) => v === pixels[k - 2]![c]) ? run + 1 : 0;
    longest = Math.max(longest, run);
  }
  check(longest < 60, `${name}: the land runs right to the picture's edges (at most ${longest} pixels alike along them)`);
}

const start = await spirit();
check(apart(start, { x: size / 2, y: size / 2 }) < 1e-6, "she starts in the map's middle");
await picture("start");
await choose("green");
await page.mouse.click(720, 330);
await settled();
const greened = await spirit();
const green = await game<number>(`g.meadow.ground[${Math.floor(greened.y) * size + Math.floor(greened.x)}]`);
await choose("walk");

// Off to the right, on and on, each tap before the last walk is done.
for (let tap = 0; tap < 7; tap += 1) {
  await page.mouse.click(WIDTH * 0.84, HEIGHT * 0.5);
  if (tap === 2) {
    await page.waitForTimeout(700);
    await picture("moving");
  }
  await page.waitForTimeout(1900);
}
await settled();
const east = await spirit();
check(apart(east, start) > 44, `she walked ${apart(east, start).toFixed(1)} cells that way, more than two screens`);
check(apart(await looking(), east) < 0.02, "with the camera at rest on her");

// A touch held while the view still moves means what was under her finger as it touched.
await page.mouse.click(WIDTH * 0.8, HEIGHT * 0.3);
await page.waitForTimeout(700);
const under = { x: WIDTH * 0.35, y: HEIGHT * 0.45 };
await page.mouse.move(under.x, under.y);
const before = await looking();
await page.mouse.down();
await page.waitForTimeout(500);
const after = await looking();
await page.mouse.up();
await settled();
const landed = await spirit();
const meant = await screen(landed, before);
check(apart(before, after) > 1.5, `the view moved ${apart(before, after).toFixed(1)} cells while she held her finger down`);
// The view goes on moving for the frame or two between reading where it looked and her touch.
check(Math.hypot(meant.x - under.x, meant.y - under.y) < 45, `and she went to what was under it as it touched (${Math.hypot(meant.x - under.x, meant.y - under.y).toFixed(0)} px off)`);

// She digs there, and it is seen.
await choose("dig");
const at = await spirit();
const hole = await screen({ x: at.x + 1.5, y: at.y - 3 }, at);
await page.mouse.click(hole.x, hole.y);
await settled();
const holes = `Array.from(g.meadow.height).reduce((sum, height, cell) => sum + Math.max(0, g.meadow.natural[cell] - height), 0)`;
const dug = await game<number>(holes);
check(dug > 0.5, `she digs a hollow there (${dug.toFixed(2)} cells of ground moved)`);
await game("g.advance(50)");
await page.waitForTimeout(200);
await picture("east");

// Back to where she started, and on the other way.
await choose("walk");
const toward = async (to: Point, taps: number): Promise<void> => {
  for (let tap = 0; tap < taps && apart(await spirit(), to) > 0.5; tap += 1) {
    const from = await looking();
    const p = await screen(to, from);
    const reach = Math.min(1, 420 / Math.abs(p.x - WIDTH / 2 || 1), 210 / Math.abs(p.y - HEIGHT / 2 || 1));
    await page.mouse.click(WIDTH / 2 + (p.x - WIDTH / 2) * reach, HEIGHT / 2 + (p.y - HEIGHT / 2) * reach);
    await settled();
  }
};
await toward(start, 14);
check(apart(await spirit(), start) < 1.5, "she finds her way back to where she started");
check((await game<number>(`g.meadow.ground[${Math.floor(greened.y) * size + Math.floor(greened.x)}]`)) >= green - 0.05, "and her green is there");
check((await game<number>(holes)) >= dug - 1e-3, "and her hollow is still there, far off");
await picture("back");
for (let tap = 0; tap < 6; tap += 1) {
  await page.mouse.click(WIDTH * 0.16, HEIGHT * 0.45);
  await page.waitForTimeout(1900);
}
await settled();
const west = await spirit();
check(apart(west, east) > 80, `and off the other way, ${apart(west, east).toFixed(1)} cells from there`);
await picture("west");

await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
