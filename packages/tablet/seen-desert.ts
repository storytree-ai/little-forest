// Land left without water, turning to desert and brought back, as seen (ADR-0040 D3, ADR-0041 D5): builds the game and
// opens it on a fixed seed at 1280x800 on the desktop and at her tablet's size (1.5 device pixel ratio, touch). The
// land where she starts is greened wide and grows its flowers and bushes; then it is left. It
// shoots each stage: green, the warning (straw and browning), cracked with its plants wilting, and desert; with her rain
// danced at the warning over one part of it, which is saved. Then she dances for rain in the desert and greens it, by her
// own taps. And it shoots the whole land gone to desert, as a forest left alone goes.
//
//   node packages/tablet/seen-desert.ts [out dir] [chrome path]
//
// Writes desert-*.jpg (with -tablet for the tablet's) and exits non-zero if a check fails. About a minute.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { CRACKS_FROM, DESERT_SECONDS, DRY_AFTER } from "@little-forest/meadow/meadow";

const [WIDTH, HEIGHT] = [1280, 800];
const out = process.argv[2] ?? ".";
const chrome = process.argv[3] ?? "/usr/bin/google-chrome";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-desert-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");
const browser = await chromium.launch({ executablePath: chrome, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"] });

const failures: string[] = [];
const check = (ok: boolean, said: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};
interface Point {
  x: number;
  y: number;
}
const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
const buttons = createTray().layout(WIDTH, HEIGHT);

async function seen(name: string, tablet: boolean): Promise<void> {
  const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: tablet ? 1.5 : 1, hasTouch: tablet, isMobile: tablet });
  await page.goto(`${url}?seed=7&ticks=1`);
  await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
  await page.waitForTimeout(500);
  const game = <T>(read: string): Promise<T> => page.evaluate(`(() => { const g = window.littleForest; return ${read}; })()`) as Promise<T>;
  const size = await game<number>("g.meadow.size");
  const press = async (at: Point): Promise<void> => {
    if (tablet) await page.touchscreen.tap(at.x, at.y);
    else await page.mouse.click(at.x, at.y);
    await page.waitForTimeout(450);
  };
  const choose = async (control: string): Promise<void> => {
    const { x, y, width, height } = buttons.find((button) => button.control === control)!;
    await press({ x: x + width / 2, y: y + height / 2 });
  };
  const settled = async (): Promise<void> => {
    await page.waitForFunction("!window.littleForest.spirit.travelling && window.littleForest.spirit.dancing < 0", null, { timeout: 30_000 });
    await page.waitForFunction("Math.hypot(window.littleForest.follow.x - window.littleForest.spirit.x, window.littleForest.follow.y - window.littleForest.spirit.y) < 0.01", null, { timeout: 30_000 });
    await page.waitForTimeout(200);
  };
  const tapAt = async (at: Point): Promise<void> => {
    const height = await game<number>(`g.meadow.heightAt(${at.x}, ${at.y})`);
    const from = await game<Point>("({ x: g.follow.x, y: g.follow.y })");
    stage.look(from.x - size / 2, from.y - size / 2);
    const p = new Vector3(at.x - size / 2, height, at.y - size / 2).project(stage.camera);
    await press({ x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT });
    await settled();
  };
  const advance = async (seconds: number): Promise<void> => {
    for (let left = Math.round(seconds * TICK_HZ); left > 0; left -= 600) await game(`g.advance(${Math.min(600, left)})`);
  };
  const picture = async (stageName: string): Promise<void> => {
    await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(out, `desert-${stageName}${name}.jpg`), type: "jpeg", quality: 85 });
  };
  // The share of the unfed land (or of all of it, with `fed`) within `reach` of a point of which this holds.
  const share = (at: Point, reach: number, holds: string, fed = false): Promise<number> =>
    game<number>(`(() => { const m = g.meadow; let [n, all] = [0, 0]; for (let c = 0; c < m.desert.length; c += 1) { if ((!${fed} && m.fed[c] > 0) || m.open[c] === 1 || Math.hypot((c % m.size) + 0.5 - ${at.x}, Math.floor(c / m.size) + 0.5 - ${at.y}) > ${reach}) continue; all += 1; if (${holds}) n += 1; } return n / all; })()`);

  // Where she is: free ground by where she starts.
  const at = await game<Point>("g.meadow.room(g.meadow.size / 2 + 0.5, g.meadow.size / 2 + 0.5, 0.4)");
  await choose("walk");
  await tapAt(at);
  await game(`(() => { for (let dy = -12; dy <= 12; dy += 2) for (let dx = -12; dx <= 12; dx += 2) g.meadow.green(${at.x} + dx, ${at.y} + dy); })()`);
  await advance(120);
  await game(`g.meadow.green(${at.x}, ${at.y})`);
  await advance(120);
  await game(`g.meadow.green(${at.x}, ${at.y})`);
  await picture("1-green");
  const plants = await game<number>("g.meadow.flowerCount");
  check((await share(at, 8, "m.grass[c] > 0.5")) > 0.8, `tended, the land round her is lush, ${plants} plants in it`);

  await advance(DRY_AFTER + 190);
  await picture("2-warning");
  check((await share(at, 8, "m.ground[c] < 0.8")) > 0.6 && (await share(at, 8, "m.desert[c] > 0")) === 0, `left without water it browns (${((await share(at, 8, "m.ground[c] < 0.8")) * 100).toFixed(0)}%), and no sand yet (${((await share(at, 8, "m.desert[c] > 0")) * 100).toFixed(0)}%)`);

  // Her rain, danced where she stands, by her own tap on its picture.
  await choose("rain");
  await settled();
  await advance(12);
  await advance(CRACKS_FROM - DRY_AFTER - 190 + 55);
  await picture("3-cracked");
  check((await share(at, 14, "m.cracked[c] === 1")) > 0.3, "beyond her rain the ground cracks and its plants wilt");
  await advance(DESERT_SECONDS - CRACKS_FROM + 60);
  await picture("4-desert");
  check((await share(at, 2.5, "m.desert[c] > 0")) === 0, "her rain saved the land it fell on");
  check((await game<number>(`(() => { const m = g.meadow; let [n, all] = [0, 0]; for (let c = 0; c < m.desert.length; c += 1) { const d = Math.hypot((c % m.size) + 0.5 - ${at.x}, Math.floor(c / m.size) + 0.5 - ${at.y}); if (m.fed[c] > 0 || d < 7 || d > 12) continue; all += 1; if (m.desert[c] > 0.9) n += 1; } return n / all; })()`)) > 0.9, "all round it is desert");
  check((await game<number>("g.meadow.desert.reduce((most, d, c) => (g.meadow.fed[c] > 0 ? Math.max(most, d) : most), 0)")) === 0, "none by standing water");

  // She brings some of it back: walks out into it, dances for rain, greens it.
  const sand = await game<Point>(`(() => { const m = g.meadow;
    for (const room of [2, 1.6, 1.2, 0.8, 0.4]) { let best, most = -1;
      for (const off of [7.5, 8.5, 9.5]) for (let turn = 0; turn < 64; turn += 1) { const x = ${at.x} + Math.cos(turn / 10.2) * off, y = ${at.y} + Math.sin(turn / 10.2) * off, away = m.nearestWater(x, y)?.distance ?? 99;
        if (away > most && m.fits(x, y, room) && m.desert[Math.floor(y) * m.size + Math.floor(x)] === 1) [best, most] = [{ x, y }, away]; }
      if (best) return best; } })()`);
  await tapAt(sand);
  await picture("5-in-the-desert");
  await choose("rain");
  await settled();
  await advance(9);
  await picture("6-rained");
  check((await share(sand, 2.5, "m.desert[c] > 0")) === 0, "rain turns the sand to earth");
  await choose("green");
  for (const [dx, dy] of [[0, 0], [2, 0], [0, 2], [-2, 0], [0, -2]] as const) await tapAt({ x: sand.x + dx, y: sand.y + dy });
  // At its best as it grows: the rabbits come and graze it down again.
  let lush = 0;
  for (let waited = 0; waited < 100; waited += 5) {
    await advance(5);
    lush = Math.max(lush, await share(sand, 2.5, "m.ground[c] > 0.8 && m.grass[c] > 0.4", true));
  }
  await picture("7-brought-back");
  check(lush > 0.9, `and greened, it grows lush again (${(lush * 100).toFixed(0)}%)`);

  // Left to itself a long while: the look over the whole land.
  await advance(1.5 * DESERT_SECONDS);
  await picture("8-left-alone");
  // A pond her rain left in a hollow keeps its own green till it dries.
  const left = await share(at, 14, "m.desert[c] === 1");
  check(left > 0.7, `left a long while, the land no water reaches is desert, but where a pond of her rain only now dried (${(left * 100).toFixed(0)}%)`);
  check(!(await game<boolean>("g.health.collapsed")), "and the forest has not ended: she can go on");
  await page.close();
}

await Promise.all([seen("", false), seen("-tablet", true)]);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");
