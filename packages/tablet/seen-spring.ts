// The stream and its spring, played (ADR-0040 D6, ADR-0041 D3): builds the game, opens it at 1280x800 on a fixed seed, and
// has her walk up the stream to its spring; then, back by where it ends, lower a dip beside it, which fills into a pond;
// then lead a channel off it, which turns it. No rain ever falls. Checks what the meadow holds at each, and that a long
// time after, the water stands just where it did.
//
//   node packages/tablet/seen-spring.ts [out dir] [chrome path]
//
// Writes spring-*.png and exits non-zero if a check fails. Under a minute.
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
const picture = async (name: string): Promise<void> => {
  await page.waitForTimeout(250);
  writeFileSync(path.join(out, `spring-${name}.png`), await page.screenshot());
};
const advance = async (seconds: number): Promise<void> => {
  await game(`g.advance(${Math.round(seconds * TICK_HZ)})`);
};
// A tap on this point of the forest, walking nearer first if it is off the screen's middle.
const tapAt = async (at: Point): Promise<void> => {
  const p = await screen(at, await looking());
  await page.mouse.click(p.x, p.y);
  await settled();
};
const toward = async (to: Point): Promise<void> => {
  for (let tap = 0; tap < 8 && apart(await spirit(), to) > 1; tap += 1) {
    const p = await screen(to, await looking());
    const reach = Math.min(1, 420 / Math.abs(p.x - WIDTH / 2 || 1), 210 / Math.abs(p.y - HEIGHT / 2 || 1));
    await page.mouse.click(WIDTH / 2 + (p.x - WIDTH / 2) * reach, HEIGHT / 2 + (p.y - HEIGHT / 2) * reach);
    await settled();
  }
};
const course = () => game<number[]>("g.meadow.stream.points");
const wet = () => game<number>("g.meadow.open.reduce((sum, open) => sum + open, 0)");
const first = await course();
const spring = { x: first[0]!, y: first[1]! };
// A point off the stream's first course, `away` cells to one side, from this share of the way along it.
const beside = (share: number, away: number): Point => {
  const k = 2 * Math.floor((share * first.length) / 2);
  const [dx, dy] = [first[k + 4]! - first[k]!, first[k + 5]! - first[k + 1]!];
  const length = Math.hypot(dx, dy);
  return { x: first[k]! - (dy * away) / length, y: first[k + 1]! + (dx * away) / length };
};
const lowered = async (at: Point): Promise<void> => {
  const land = await game<number>("g.meadow.landChanges");
  for (let dance = 0; dance < 3; dance += 1) await tapAt(at);
  check((await game<number>("g.meadow.landChanges")) > land, `she lowers the land at ${at.x.toFixed(0)}, ${at.y.toFixed(0)}`);
};

await picture("start");
await toward({ x: spring.x + 2, y: spring.y - 1.5 });
check(apart(await spirit(), spring) < 6, "she walks up the stream to its spring");
await picture("hill");
const close = await screen(spring, await looking());
writeFileSync(path.join(out, "spring-close.png"), await page.screenshot({ clip: { x: Math.max(0, close.x - 210), y: Math.max(0, close.y - 150), width: 420, height: 300 } }));

// Halfway down: a dip beside it.
await toward(beside(0.62, -2.5));
await picture("before");
check((await wet()) === 0, "no water stands anywhere off the stream");
await choose("dig");
await lowered(beside(0.45, 2));
await advance(20);
const pond = await wet();
check(pond > 3, `the dip beside it fills into a pond (${pond} cells)`);
check((await course()).join() === first.join(), "and the stream runs on in its course");
await picture("pond");

// And a channel off its other side, a spot at a time.
for (const away of [-2, -4, -6, -8]) await lowered(beside(0.75, away));
await advance(5);
await picture("turning");
await advance(40);
const turned = await course();
const tip = { x: turned.at(-2)!, y: turned.at(-1)! };
check(apart(tip, beside(0.75, -8)) < 3, "the stream is turned: it runs down her channel to its end");
check((await game<number>(`g.meadow.depth[${Math.floor(first.at(-1)!) * size + Math.floor(first.at(-2)!)}]`)) === 0, "and its old end is dry");
await picture("turned");
const held = await wet();
for (let minute = 0; minute < 15; minute += 1) await advance(60);
check((await wet()) === held, `a quarter of an hour on with no rain, the same ${held} cells stand under water, pond and channel, and no more`);
await picture("later");

await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
