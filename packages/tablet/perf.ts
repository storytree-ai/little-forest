// The frame budget, measured: builds the game and opens it in headless Chrome on the box's GPU at 1280x800 (her
// tablet's CSS viewport, at its 1.5 device pixel ratio, which the game draws at 1), with the meadow crowded to the
// research pass's target (50 animals, 300 plants) and its 2x headroom (100, 600), unthrottled and with the main thread
// CPU-throttled 4x and 6x (DevTools' stand-ins for a Galaxy Tab A9+ and A8 class CPU). Each run warms up 2 s and
// measures 8 s through the game's own ?perf reading: fps, p50/p95/p99 frame times, frames over 33.4 ms, the main
// thread's work per frame and the meadow's ticks a second. Uncapped (?fps=0), so the desktop shows what it can hold.
//
// Then the picture: the target crowd held still, screenshotted, every animal and plant counted where the meadow puts
// it (each a change in the picture against the same frame with its kind hidden) and against the drawing's own instance
// counts; and the live crowd with the ?perf overlay in its corner.
//
// And the walk (ADR-0040 D5): the target crowd, and she taps on and on toward one side, so new land is made, shaped and
// drawn all the while, at each throttling, in the sun, with the rain switched on (ADR-0043 D3), and from the moment it is
// switched off again, in the burst of sunshine that lasts some six seconds.
//
// The contracts: p95 at or under 33.4 ms at both counts, and as she walks, under 4x throttling; 60 fps unthrottled; about 10 ticks a
// second in every run, whatever the frame rate.
//
//   node packages/tablet/perf.ts [out dir] [chrome path] [--counts 50:300,100:600] [--throttle 1,4,6] [--measure 8] [--gpu egl|swiftshader] [--at 565] [--joints 8] [--foxes 4] [--girl 1]
//
// --at lights every measured run as at that many seconds after the morning began (565 is full night, its moon and stars out).
//
// --joints gives every rabbit of the measured crowds that many moving parts, each turned about its joint every frame.
//
// --foxes stands that many families of foxes, each a mother and three cubs before their den, by every measured crowd.
//
// --girl 1 draws the girl Mick locked in place of the flat one, by the page's ?girl.
//
// Writes perf-results.json, perf-target.png and perf-overlay.png, prints a table, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium, type Page } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { BUTTERFLY, HUNGRY, LEAVING } from "@little-forest/animals/bees";
import { BUTTERFLY_HEIGHT, FLY_HEIGHT, HUNGRY_HEIGHT } from "@little-forest/look-and-sound/bees";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { FOREST_SIZE } from "@little-forest/meadow/meadow";

import { pixelsOf } from "./pixels.ts";
import { FRAME_BUDGET_MS, type FrameReading } from "./src/frame-stats.ts";

const WIDTH = 1280;
const HEIGHT = 800;
const flag = (name: string, fallback: string): string => {
  const at = process.argv.indexOf(`--${name}`);
  return at > 0 ? process.argv[at + 1]! : fallback;
};
const positional = process.argv.slice(2).filter((arg, k, all) => !arg.startsWith("--") && !all[k - 1]?.startsWith("--"));
const out = positional[0] ?? ".";
const chrome = positional[1] ?? "/usr/bin/google-chrome";
const counts = flag("counts", "50:300,100:600").split(",").map((count) => count.split(":").map(Number) as [number, number]);
const throttles = flag("throttle", "1,4,6").split(",").map(Number);
const measure = Number(flag("measure", "8"));
const WARMUP = 2;
const litAt = flag("at", "");
const joints = flag("joints", "0");
const foxes = flag("foxes", "0");
// --swamp 1 adds a full swamp's lilies, frogs and fish to the crowd, and a heron.
const swamp = flag("swamp", "0") === "1" ? "&swamp" : "";
const girl = flag("girl", "0") === "1" ? "&girl" : "";

const root = fileURLToPath(new URL(".", import.meta.url));
const dist = mkdtempSync(path.join(tmpdir(), "little-forest-perf-"));
await build({ root, logLevel: "silent", build: { outDir: dist, emptyOutDir: true } });
const server = await preview({ root, logLevel: "silent", build: { outDir: dist }, preview: { port: 0 } });
const url = server.resolvedUrls?.local[0];
if (url === undefined) throw new Error("the preview server has no address");

// The EGL path draws on the box's GPU (the spike's flags); --gpu swiftshader draws in software, far slower than a
// tablet's GPU, a pessimistic bound on the pixels filled.
const gpu = flag("gpu", "egl");
const browser = await chromium.launch({
  executablePath: chrome,
  headless: true,
  args: gpu === "swiftshader" ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] : ["--enable-gpu", "--ignore-gpu-blocklist", "--use-gl=angle", "--use-angle=gl-egl"],
});

const failures: string[] = [];
const check = (ok: boolean, said: string): void => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

interface Counts {
  bees: number;
  rabbits: number;
  plants: number;
  ticks: number;
}

interface Run {
  animals: number;
  plants: number;
  throttle: number;
  renderer: string;
  pixels: [number, number];
  before: Counts;
  after: Counts;
  reading: FrameReading;
}
const runs: Run[] = [];

for (const throttle of throttles) {
  for (const [animals, plants] of counts) {
    const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1.5 });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
    await page.goto(`${url}?seed=7&crowd=${animals}:${plants}&joints=${joints}&foxes=${foxes}${swamp}${girl}&perf&fps=0`);
    await page.waitForFunction(() => "littleForestPerf" in window, null, { timeout: 120_000 });
    if (litAt !== "") await page.evaluate((seconds) => (window as unknown as { littleForestPerf: { lightAt(seconds: number): void } }).littleForestPerf.lightAt(seconds), Number(litAt));
    await page.waitForTimeout(WARMUP * 1000);
    const before = await page.evaluate(() => {
      const perf = (window as unknown as { littleForestPerf: { reset(): void; counts(): unknown } }).littleForestPerf;
      perf.reset();
      return perf.counts();
    }) as Counts;
    await page.waitForTimeout(measure * 1000);
    const { reading, after } = await page.evaluate(() => {
      const perf = (window as unknown as { littleForestPerf: { reading(): unknown; counts(): unknown } }).littleForestPerf;
      return { reading: perf.reading(), after: perf.counts() };
    }) as { reading: FrameReading; after: Counts };
    const { renderer, pixels } = await page.evaluate(() => {
      const canvas = document.querySelector("canvas")!;
      const gl = document.createElement("canvas").getContext("webgl2");
      const info = gl?.getExtension("WEBGL_debug_renderer_info");
      return { renderer: info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : "unknown", pixels: [canvas.width, canvas.height] as [number, number] };
    });
    const run = { animals, plants, throttle, renderer, pixels, before, after, reading };
    console.log(JSON.stringify(run));
    runs.push(run);
    await context.close();
  }
}

// The walk: a tap toward the screen's right every so often, each before the last is done, so she never stands still: standing, she
// would take a moment to notice each (ADR-0051 D2), and walk less land than a screen.
interface Walk {
  throttle: number;
  weather: "sun" | "rain" | "sunshine";
  cells: number;
  reading: FrameReading;
}
const walks: Walk[] = [];
const TAP_EVERY_MS = 1400;
// The girl Mick locked goes at a child's pace (ADR-0061), and is given longer to cross the same land.
const walkFor = girl === "" ? measure : measure * 1.5;
// How long the shafts of sunlight are drawn after the rain, in seconds.
const SUNSHINE = 5.6;
for (const throttle of throttles) for (const weather of ["sun", "rain", "sunshine"] as const) {
  const [animals, plants] = counts[0]!;
  const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1.5 });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: throttle });
  await page.goto(`${url}?seed=7&crowd=${animals}:${plants}&joints=${joints}&foxes=${foxes}${swamp}${girl}&perf&fps=0`);
  await page.waitForFunction(() => "littleForestPerf" in window, null, { timeout: 120_000 });
  if (litAt !== "") await page.evaluate((seconds) => (window as unknown as { littleForestPerf: { lightAt(seconds: number): void } }).littleForestPerf.lightAt(seconds), Number(litAt));
  if (weather !== "sun") await page.mouse.click(40, 40);
  await page.waitForTimeout(WARMUP * 1000);
  if (weather === "sunshine") await page.mouse.click(40, 40);
  type Perf = { littleForestPerf: { reset(): void; reading(): FrameReading; at(): { x: number; y: number } } };
  const from = await page.evaluate(() => ((window as unknown as Perf).littleForestPerf.reset(), (window as unknown as Perf).littleForestPerf.at()));
  const seconds = weather === "sunshine" ? Math.min(measure, SUNSHINE) : walkFor;
  for (let tap = 0; tap < (seconds * 1000) / TAP_EVERY_MS; tap += 1) {
    await page.mouse.click(WIDTH * 0.8, HEIGHT * (tap % 2 === 0 ? 0.4 : 0.6));
    await page.waitForTimeout(TAP_EVERY_MS);
  }
  const { reading, at } = await page.evaluate(() => ({ reading: (window as unknown as Perf).littleForestPerf.reading(), at: (window as unknown as Perf).littleForestPerf.at() }));
  walks.push({ throttle, weather, cells: Math.hypot(at.x - from.x, at.y - from.y), reading });
  await context.close();
}

const fixed = (value: number): string => value.toFixed(1);
console.log("\n| animals:plants | CPU throttle | fps | frame p50 / p95 / p99 ms | frames over 33.4 ms | work mean / p95 ms | ticks/s | animals and plants after |");
console.log("|---|---|---|---|---|---|---|---|");
for (const { animals, plants, throttle, reading: r, after } of runs) {
  console.log(
    `| ${animals}:${plants} | ${throttle}x | ${fixed(r.fps)} | ${fixed(r.p50)} / ${fixed(r.p95)} / ${fixed(r.p99)} | ${r.over} of ${r.frames} | ${fixed(r.workMean)} / ${fixed(r.workP95)} | ${fixed(r.ticksPerSecond)} | ${after.bees + after.rabbits}:${after.plants} |`,
  );
}
console.log("\n| walking, CPU throttle, weather | cells walked | fps | frame p50 / p95 / p99 ms | frames over 33.4 ms | work mean / p95 ms | ticks/s |");
console.log("|---|---|---|---|---|---|---|");
for (const { throttle, weather, cells, reading: r } of walks) {
  console.log(`| ${throttle}x, ${weather} | ${fixed(cells)} | ${fixed(r.fps)} | ${fixed(r.p50)} / ${fixed(r.p95)} / ${fixed(r.p99)} | ${r.over} of ${r.frames} | ${fixed(r.workMean)} / ${fixed(r.workP95)} | ${fixed(r.ticksPerSecond)} |`);
}
console.log(`\nDrawn by ${runs[0]?.renderer} into a ${runs[0]?.pixels.join("x")} buffer.\n`);

for (const { animals, plants, throttle, before, after, reading } of runs) {
  const name = `${animals}:${plants} at ${throttle}x`;
  check(before.bees + before.rabbits === animals && before.plants === plants, `${name}: the meadow held ${before.bees + before.rabbits} animals and ${before.plants} plants as the measuring began`);
  check(after.bees + after.rabbits === animals && after.plants === plants, `${name}: and ${after.bees + after.rabbits} and ${after.plants} as it ended`);
  check(Math.abs(reading.ticksPerSecond - TICK_HZ) <= 0.5, `${name}: the meadow ticked ${fixed(reading.ticksPerSecond)} times a second at ${fixed(reading.fps)} fps`);
  if (throttle === 4) check(reading.p95 <= FRAME_BUDGET_MS, `${name}: p95 frame ${fixed(reading.p95)} ms, at or under ${FRAME_BUDGET_MS}`);
  if (throttle === 1) check(reading.fps >= 59, `${name}: ${fixed(reading.fps)} fps unthrottled, 60 on the box`);
}

for (const { throttle, weather, cells, reading } of walks) {
  const name = `walking in the ${weather} at ${throttle}x`;
  if (weather !== "sunshine") check(cells > 22, `${name}: she walked ${fixed(cells)} cells, past a whole screen of new land`);
  check(Math.abs(reading.ticksPerSecond - TICK_HZ) <= 0.5, `${name}: the meadow ticked ${fixed(reading.ticksPerSecond)} times a second`);
  if (throttle === 4) check(reading.p95 <= FRAME_BUDGET_MS, `${name}: p95 frame ${fixed(reading.p95)} ms, at or under ${FRAME_BUDGET_MS}`);
  if (throttle === 1) check(reading.fps >= 59, `${name}: ${fixed(reading.fps)} fps unthrottled, 60 on the box`);
}

// The picture: the target crowd held still, each kind counted where the meadow puts it.
const [animals, plants] = counts[0]!;
const context = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
const page = await context.newPage();
await page.goto(`${url}?seed=7&crowd=${animals}:${plants}&ticks=0`);
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 120_000 });
await page.waitForTimeout(1500);
await seenAtCount(page);
await context.close();

// And the live crowd with the parent's overlay, at the box's own speed.
const live = await browser.newContext({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1.5 });
const overlaid = await live.newPage();
await overlaid.goto(`${url}?seed=7&crowd=${animals}:${plants}&joints=${joints}&foxes=${foxes}${swamp}${girl}&perf&fps=0`);
await overlaid.waitForFunction(() => "littleForestPerf" in window, null, { timeout: 120_000 });
await overlaid.waitForTimeout(5000);
await overlaid.screenshot({ path: path.join(out, "perf-overlay.png") });
await live.close();

writeFileSync(path.join(out, "perf-results.json"), `${JSON.stringify({ crowds: runs, walks }, null, 2)}\n`);
await browser.close();
await server.close();
rmSync(dist, { recursive: true, force: true });
if (failures.length > 0) {
  console.log(`\n${failures.length} check(s) failed`);
  process.exit(1);
}
console.log("\nevery check passed");

async function seenAtCount(page: Page): Promise<void> {
  type Game = {
    bees: import("@little-forest/animals/bees").Bees;
    rabbits: import("@little-forest/animals/rabbits").Rabbits;
    meadow: import("@little-forest/meadow/meadow").Meadow;
    freeze(held: boolean): void;
    showBees(shown: boolean): void;
    showRabbits(shown: boolean): void;
    showFlowers(shown: boolean): void;
    drawn(): { bees: number; rabbits: number; flowers: number };
  };
  const game = <T,>(act: (game: Game) => T): Promise<T> => page.evaluate(`(${act.toString()})(window.littleForest)`) as Promise<T>;
  await game((g) => g.freeze(true));
  await page.waitForTimeout(200);
  const state = await game((g) => ({
    bees: Array.from({ length: g.bees.count }, (_, k) => ({ x: g.bees.x[k]!, y: g.bees.y[k]!, kind: g.bees.kind[k]!, state: g.bees.state[k]!, land: g.meadow.heightAt(g.bees.x[k]!, g.bees.y[k]!) })),
    rabbits: Array.from({ length: g.rabbits.count }, (_, k) => ({ x: g.rabbits.x[k]!, y: g.rabbits.y[k]!, land: g.meadow.heightAt(g.rabbits.x[k]!, g.rabbits.y[k]!) })),
    flowers: Array.from({ length: g.meadow.flowerCount }, (_, k) => ({ x: g.meadow.flowerX[k]!, y: g.meadow.flowerY[k]!, land: g.meadow.heightAt(g.meadow.flowerX[k]!, g.meadow.flowerY[k]!) })),
    drawn: g.drawn(),
  }));
  check(state.drawn.bees === state.bees.length, `the drawing holds ${state.drawn.bees} bees for the meadow's ${state.bees.length}`);
  check(state.drawn.rabbits === state.rabbits.length, `the drawing holds ${state.drawn.rabbits} rabbits for the meadow's ${state.rabbits.length}`);
  check(state.drawn.flowers === state.flowers.length, `the drawing holds ${state.drawn.flowers} plants for the meadow's ${state.flowers.length}`);
  check(state.bees.length + state.rabbits.length === animals && state.flowers.length === plants, `the meadow holds the target: ${state.bees.length + state.rabbits.length} animals, ${state.flowers.length} plants`);

  const shot = await page.screenshot();
  writeFileSync(path.join(out, "perf-target.png"), shot);
  const full = await pixelsOf(page, shot);
  const without = async (show: "showBees" | "showRabbits" | "showFlowers"): Promise<Buffer> => {
    await page.evaluate((name) => (window as unknown as { littleForest: Record<string, (shown: boolean) => void> }).littleForest[name]!(false), show);
    await page.waitForTimeout(200);
    const pixels = await pixelsOf(page, await page.screenshot());
    await page.evaluate((name) => (window as unknown as { littleForest: Record<string, (shown: boolean) => void> }).littleForest[name]!(true), show);
    await page.waitForTimeout(200);
    return pixels;
  };

  const stage = buildMeadowStage();
  stage.resize(WIDTH, HEIGHT);
  stage.camera.updateMatrixWorld();
  const screen = (x: number, y: number, lift: number): { x: number; y: number } => {
    const p = new Vector3(x - FOREST_SIZE / 2, lift, y - FOREST_SIZE / 2).project(stage.camera);
    return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
  };
  // Whether the picture changes near where the meadow puts a thing, against the same frame with its kind hidden.
  const seenAt = (other: Buffer, at: { x: number; y: number }, reach: number): boolean => {
    for (let y = Math.max(0, Math.round(at.y - reach)); y <= Math.min(HEIGHT - 1, Math.round(at.y + reach)); y += 1) {
      for (let x = Math.max(0, Math.round(at.x - reach)); x <= Math.min(WIDTH - 1, Math.round(at.x + reach)); x += 1) {
        const i = (y * WIDTH + x) * 4;
        if (Math.abs(full[i]! - other[i]!) + Math.abs(full[i + 1]! - other[i + 1]!) + Math.abs(full[i + 2]! - other[i + 2]!) > 30) return true;
      }
    }
    return false;
  };
  // Each thing on the land where it stands (ADR-0039), and each flier at the height the drawing hangs it over the land: a
  // bee well over the blooms, a butterfly a little higher, either low when hungry or leaving.
  const flight = ({ kind, state }: { kind: number; state: number }): number =>
    state === HUNGRY || state === LEAVING ? HUNGRY_HEIGHT : kind === BUTTERFLY ? BUTTERFLY_HEIGHT : FLY_HEIGHT;
  const onScreen = ({ x, y }: { x: number; y: number }): boolean => x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT;
  const kinds = [
    { name: "bees", show: "showBees", things: state.bees.map((bee) => ({ ...bee, lift: bee.land + flight(bee) })), reach: 8 },
    { name: "rabbits", show: "showRabbits", things: state.rabbits.map((rabbit) => ({ ...rabbit, lift: rabbit.land + 0.25 })), reach: 14 },
    { name: "plants", show: "showFlowers", things: state.flowers.map((flower) => ({ ...flower, lift: flower.land + 0.7 })), reach: 8 },
  ] as const;
  for (const kind of kinds) {
    const other = await without(kind.show);
    const spots = kind.things.map((thing) => screen(thing.x, thing.y, thing.lift));
    const shown = spots.filter(onScreen).length;
    const seen = spots.filter((spot) => onScreen(spot) && seenAt(other, spot, kind.reach)).length;
    check(shown === kind.things.length, `all ${kind.things.length} ${kind.name} stand on the screen (${shown})`);
    check(seen === kind.things.length, `the picture shows ${seen} ${kind.name} where the meadow puts its ${kind.things.length}`);
  }
}
