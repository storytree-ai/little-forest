// Collision and placement, as seen (Mick's voice note, 2026-12-17: rabbits "running into things and walking through
// things", flowers "growing in the middle of other items"): builds the game, opens it at 1280x800 on a fixed seed with
// the meadow held still, and makes a busy forest. Through Chrome's touch input, with green chosen, it taps on rocks,
// logs and bushes by the glade and on a pond (holes dug and rain poured into them, as water comes since
// ADR-0038 D5), and the spirit greens standing on the free ground beside each, never in it (no tap plants anything:
// ADR-0039); then many plants sown all over the glade through the game's own state among the water, all grown full.
// It moves the meadow on seven minutes, a tick at a time, while the rabbits come in by the gap and graze among it all,
// checking after every tick that no rabbit stands inside a solid thing, and at the end that no footprint overlaps
// another. It shoots the busy forest as she sees it, and close.
//
//   node packages/tablet/seen-collision.ts [out dir] [chrome path]
//
// Writes collision-*.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { createTray } from "@little-forest/hands/tray";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { footprint, sceneryPieces } from "@little-forest/look-and-sound/scenery";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, glade, MEADOW_SIZE, PLANT_SPREAD } from "@little-forest/meadow/meadow";

const WIDTH = 1280;
const HEIGHT = 800;
const SEED = 7;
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
async function tap(at: Point, settle = 3500): Promise<void> {
  await touch.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ ...at, id: 1, radiusX: 6, radiusY: 6 }] });
  await page.waitForTimeout(80);
  await touch.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await page.waitForTimeout(settle);
}
// Her taps green once green is chosen on the right-hand panel (ADR-0038 D2); a tap with walk chosen only walks.
const greenButton = createTray().layout(WIDTH, HEIGHT).find((button) => button.control === "green")!;
await tap({ x: greenButton.x + greenButton.width / 2, y: greenButton.y + greenButton.height / 2 }, 300);
// Runs a function body in the page with the game as g and the given value as a.
const game = <T>(body: string, a: unknown = null): Promise<T> =>
  page.evaluate(([text, arg]) => new Function("g", "a", text)((window as unknown as { littleForest: unknown }).littleForest, arg), [body, a] as const) as Promise<T>;

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
// The same land, here: things stand on it as it rises and falls, so each is looked for at its height there; where the
// check has dug, the height is the game's own.
const land = createMeadow({ seed: SEED });
const screen = (x: number, y: number, height = land.heightAt(x, y)): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, height, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};
const onScreen = (at: Point, margin: number) => at.x > margin && at.y > margin + 120 && at.x < WIDTH - margin - 140 && at.y < HEIGHT - margin;

// Taps on the forest's still things nearest the glade's middle, on screen: the spirit greens standing beside each.
const { min, max } = glade(MEADOW_SIZE);
const middle = (min + max) / 2;
const pieces = sceneryPieces(MEADOW_SIZE)
  .filter((piece) => piece.kind !== "pine" && onScreen(screen(piece.x, piece.y), 60))
  .sort((a, b) => Math.hypot(a.x - middle, a.y - middle) - Math.hypot(b.x - middle, b.y - middle))
  .slice(0, 4);
for (const piece of pieces) {
  const before = await game<number>("return g.meadow.greened");
  await tap(screen(piece.x, piece.y));
  const [sx, sy] = await game<[number, number]>("return [g.spirit.x, g.spirit.y]");
  const apart = Math.hypot(sx - piece.x, sy - piece.y);
  check((await game<number>("return g.meadow.greened")) === before + 1, `a tap on a ${piece.kind} greened`);
  check(apart >= footprint(piece).radius, `standing beside the ${piece.kind}, not in it (${apart.toFixed(2)} cells from it)`);
}

// Water in the glade, as it comes now (ADR-0038 D5, ADR-0039): holes dug through the game's own state and rain
// poured over each runs down into them; then a tap on a pond: the spirit greens standing on its shore.
const holes = [[min + 3, min + 3], [min + 4, min + 3], [min + 6.5, min + 4], [max - 3, max - 3.5]];
const dug = await game<number>(`
  let dug = 0;
  for (const [x, y] of a) for (let k = 0; k < 3; k += 1) dug += g.meadow.lower(x, y) ? 1 : 0;
  for (const [x, y] of a) for (let k = 0; k < 3; k += 1) g.meadow.rain(x, y);
  g.advance(${10 * TICK_HZ});
  return dug;
`, holes);
const filled = await game<number>("return a.filter(([x, y]) => g.meadow.open[Math.floor(y) * g.meadow.size + Math.floor(x)] === 1).length", holes);
check(dug === 3 * holes.length && filled === holes.length, `holes dug in the glade and filled by the rain (${dug} digs, ${filled} of ${holes.length} holes holding water, ${await game<number>("return g.meadow.pools.length")} cells of water in all)`);
{
  const before = await game<number>("return g.meadow.greened");
  await tap(screen(min + 3.5, min + 3.5, await game<number>("return g.meadow.heightAt(a, a)", min + 3.5)));
  const shore = await game<number>("return g.meadow.nearestWater(g.spirit.x, g.spirit.y).distance");
  check((await game<number>("return g.meadow.greened")) === before + 1 && shore > 0, `a tap on the pond greened, standing on its shore (${shore.toFixed(2)} cells from the water)`);
}

// Many plants all over the glade, sown at random through the game's own state, all grown full, and the glade's grass
// lush and greened often enough (RABBIT_GREENINGS) that the rabbits come, one a minute or so after another.
await game(`
  const [min, max] = a;
  let seed = 11;
  const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 45; k += 1) g.meadow.plant(min + next() * (max - min), min + next() * (max - min));
  for (let k = 0; k < 24; k += 1) g.meadow.green(min + next() * (max - min), min + next() * (max - min));
  for (let k = 0; k < g.meadow.flowerCount; k += 1) g.meadow.flowerGrowth[k] = 1;
  g.meadow.water.fill(0.6);
  g.meadow.restWater.fill(0.6);
  g.meadow.ground.fill(1);
  for (let cell = 0; cell < g.meadow.grass.length; cell += 1) g.meadow.grass[cell] = g.meadow.capacity(cell);
`, [min, max]);
console.log(`a busy forest: ${await game<number>("return g.meadow.flowerCount")} plants, ${await game<number>("return g.meadow.pools.length")} cells of standing water`);

// The meadow moved on a tick at a time; after each, every rabbit is checked against every solid thing.
const SOLID = `
  const [spread, ticks] = a;
  const m = g.meadow;
  const r = g.rabbits;
  const problems = [];
  let travelled = 0;
  for (let t = 0; t < ticks; t += 1) {
    g.advance(1);
    for (let k = 0; k < r.count; k += 1) {
      const [x, y] = [r.x[k], r.y[k]];
      travelled += Math.hypot(x - r.lastX[k], y - r.lastY[k]);
      for (const s of m.still) if (s.solid !== false && Math.hypot(s.x - x, s.y - y) < s.radius) problems.push("a rabbit in a still thing at " + s.x.toFixed(1) + ", " + s.y.toFixed(1));
      for (let p = 0; p < m.flowerCount; p += 1) if (m.flowerKind[p] !== 0 && Math.hypot(m.flowerX[p] - x, m.flowerY[p] - y) < spread[m.flowerKind[p]]) problems.push("a rabbit in a shrub or tree at " + m.flowerX[p].toFixed(1) + ", " + m.flowerY[p].toFixed(1));
      const wet = m.nearestWater(x, y);
      if (wet !== undefined && wet.distance < 0) problems.push("a rabbit in the water at " + x.toFixed(1) + ", " + y.toFixed(1));
    }
  }
  return { problems: [...new Set(problems)].slice(0, 8), rabbits: r.count, travelled };
`;
let seen = 0;
let travelled = 0;
for (const minutes of [1, 2, 3, 4, 5, 6, 7]) {
  const run = await game<{ problems: string[]; rabbits: number; travelled: number }>(SOLID, [PLANT_SPREAD, 60 * TICK_HZ]);
  seen = Math.max(seen, run.rabbits);
  travelled += run.travelled;
  check(run.problems.length === 0, `minute ${minutes}: no rabbit inside a solid thing${run.problems.length > 0 ? `: ${run.problems.join("; ")}` : ""} (${run.rabbits} rabbits)`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(out, `collision-busy-${minutes}min.png`) });
}
check(seen >= 3, `rabbits came and grazed among it all (${seen} at once, ${travelled.toFixed(0)} cells hopped)`);

// Nothing stands inside anything: the plants sown, the flowers spread from theirs, the still things and the water.
const overlaps = await game<string[]>(`
  const spread = a;
  const m = g.meadow;
  const things = [...m.still.map((s) => ({ x: s.x, y: s.y, r: s.radius, what: "a still thing" }))];
  for (let p = 0; p < m.flowerCount; p += 1) things.push({ x: m.flowerX[p], y: m.flowerY[p], r: spread[m.flowerKind[p]], what: "plant " + p, plant: true });
  const problems = [];
  things.forEach((t, i) => {
    const wet = m.nearestWater(t.x, t.y);
    if (t.plant && wet !== undefined && wet.distance < t.r - 1e-4) problems.push(t.what + " is in the water");
    for (const o of things.slice(i + 1)) if (Math.hypot(t.x - o.x, t.y - o.y) < t.r + o.r - 1e-4) problems.push(t.what + " and " + o.what + " overlap");
  });
  return problems;
`, PLANT_SPREAD);
check(overlaps.length === 0, `no footprint overlaps another${overlaps.length > 0 ? `: ${overlaps.slice(0, 8).join("; ")}` : ""}`);

const focus = screen(middle, middle);
await page.screenshot({ path: path.join(out, "collision-close.png"), clip: { x: Math.max(0, focus.x - 330), y: Math.max(0, focus.y - 210), width: 660, height: 420 } });

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`${failures.length} check(s) failed`);
  process.exit(1);
}
