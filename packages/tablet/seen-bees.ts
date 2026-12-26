// Bees and butterflies as seen: builds the game, opens it at 1280x800 on a fixed seed with the meadow held still, on
// land without rain's pools (?land=dry), whose banks would keep blooms through any drought, and
// grows twelve flowers to bloom in the glade through the game's own state (planting by her touch is seen-hands'
// check). It moves the meadow on (window.littleForest.advance) and screenshots it before any bee could come, as the
// first bee flies in from the forest's edge, once the bees and butterflies have come, as a wet spell lets the flowers
// spread and green a dirt patch among them, once a drought has left one hungry, and when they have all gone. Each
// held frame is set, its flowers out of the way, against the same with them hidden: what differs must be the bees and
// butterflies, each where the animal arrays put it, at the height its kind and state say (the drawing's clock frozen
// for the pair, so no sway differs) (hovering over the flowers, or low and drooping when hungry). And from the game's
// state: no bee before the blooms have held a few seconds, each one coming in from a spot on the forest's edge and
// going out by it, and the dirt among the blooms greened by the spread, just where flowers came up, while a patch away from
// any flower stays brown.
//
//   node packages/tablet/seen-bees.ts [out dir] [chrome path]
//
// Writes bees-*.png, and exits non-zero if a check fails.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { chromium } from "playwright";
import { Vector3 } from "three";
import { build, preview } from "vite";

import { ARRIVE_AFTER, BUTTERFLY, FLY_SPEED, HUNGRY, HUNGRY_AFTER, LEAVE_SPEED, LEAVING } from "@little-forest/animals/bees";
import { forestEdge } from "@little-forest/animals/edges";
import { createTray } from "@little-forest/hands/tray";
import { BUTTERFLY_HEIGHT, FLY_HEIGHT, HUNGRY_HEIGHT } from "@little-forest/look-and-sound/bees";
import { buildMeadowStage, shadowOnGround } from "@little-forest/look-and-sound/meadow-stage";
import { CRACK_AFTER, GREEN_GROUND, MEADOW_SIZE, SPREAD_WATER, SPROUT_GREEN } from "@little-forest/meadow/meadow";
import { TICK_SECONDS } from "@little-forest/meadow/clock";

import { pixelsOf } from "./pixels.ts";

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
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.goto(`${url}?map=48&seed=7&ticks=60&land=dry`);
// The game is ready once it has fetched and laid out its pictures; then a moment to draw.
await page.waitForFunction(() => "littleForest" in window, null, { timeout: 60_000 });
await page.waitForTimeout(500);

type Game = {
  meadow: import("@little-forest/meadow/meadow").Meadow;
  bees: import("@little-forest/animals/bees").Bees;
  advance(ticks: number): void;
  showBees(shown: boolean): void;
  showFlowers(shown: boolean): void;
  freeze(held: boolean): void;
};
interface Bee {
  id: number;
  x: number;
  y: number;
  state: number;
  kind: number;
  // The land's height under it: it flies over the land as it rises and falls.
  land: number;
}
const bees = (): Promise<Bee[]> =>
  page.evaluate(() => {
    const { bees, meadow } = (window as unknown as { littleForest: Game }).littleForest;
    return Array.from({ length: bees.count }, (_, k) => ({ id: bees.id[k]!, x: bees.x[k]!, y: bees.y[k]!, state: bees.state[k]!, kind: bees.kind[k]!, land: meadow.heightAt(bees.x[k]!, bees.y[k]!) }));
  });
// Moves the meadow on a tick at a time, noting each bee's every position, so comings and goings can be checked.
const edge = forestEdge(MEADOW_SIZE);
const tray = createTray().layout(WIDTH, HEIGHT);
// How far a point is from the forest's edge.
const offEdge = (at: { x: number; y: number }) => {
  const near = edge.nearest(at.x, at.y);
  return Math.hypot(near.x - at.x, near.y - at.y);
};
const trail = new Map<number, { x: number; y: number }[]>();
const gone = new Map<number, { x: number; y: number }>();
async function advance(ticks: number, until?: string): Promise<void> {
  const seen = await page.evaluate(
    ([n, stop]) => {
      const { bees, advance } = (window as unknown as { littleForest: Game }).littleForest;
      const steps: { id: number; x: number; y: number }[][] = [];
      for (let t = 0; t < n; t += 1) {
        advance(1);
        steps.push(Array.from({ length: bees.count }, (_, k) => ({ id: bees.id[k]!, x: bees.x[k]!, y: bees.y[k]! })));
        if (stop === "came" && bees.count > 0) break;
      }
      return steps;
    },
    [ticks, until ?? ""] as const,
  );
  let last = new Map<number, { x: number; y: number }>();
  for (const step of seen) {
    const now = new Map(step.map((bee) => [bee.id, { x: bee.x, y: bee.y }]));
    for (const [id, at] of now) trail.set(id, [...(trail.get(id) ?? []), at]);
    for (const [id, at] of last) if (!now.has(id)) gone.set(id, at);
    last = now;
  }
  await page.waitForTimeout(400);
}
const showBees = async (shown: boolean): Promise<void> => {
  await page.evaluate((on) => (window as unknown as { littleForest: Game }).littleForest.showBees(on), shown);
  await page.waitForTimeout(150);
};
const showFlowers = async (shown: boolean): Promise<void> => {
  await page.evaluate((on) => (window as unknown as { littleForest: Game }).littleForest.showFlowers(on), shown);
  await page.waitForTimeout(150);
};
const freeze = async (held: boolean): Promise<void> => {
  await page.evaluate((on) => (window as unknown as { littleForest: Game }).littleForest.freeze(on), held);
  await page.waitForTimeout(150);
};

const failures: string[] = [];
const check = (ok: boolean, said: string) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${said}`);
  if (!ok) failures.push(said);
};

const decode = (png: Buffer) => pixelsOf(page, png);

const stage = buildMeadowStage();
stage.resize(WIDTH, HEIGHT);
stage.camera.updateMatrixWorld();
type Point = { x: number; y: number };
const screen = (x: number, y: number, lift = 0): Point => {
  const p = new Vector3(x - MEADOW_SIZE / 2, lift, y - MEADOW_SIZE / 2).project(stage.camera);
  return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
};

// Shoots the held frame, then with the flowers out of the way shoots it with the bees and without, and checks what
// differs against where the bees are. A bloom standing in front of a bee hides more or less of it as the two sway, so
// how much of the bee showed past one turned on the moment of the picture.
async function shoot(name: string): Promise<Bee[]> {
  const now = await bees();
  await freeze(true);
  writeFileSync(path.join(out, `bees-${name}.png`), await page.screenshot());
  await showFlowers(false);
  const shown = await page.screenshot();
  await showBees(false);
  const hidden = await page.screenshot();
  await showBees(true);
  await showFlowers(true);
  await freeze(false);
  const [a, b] = [await decode(shown), await decode(hidden)];
  const differs: Point[] = [];
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const at = (y * WIDTH + x) * 4;
      if (Math.abs(a[at]! - b[at]!) + Math.abs(a[at + 1]! - b[at + 1]!) + Math.abs(a[at + 2]! - b[at + 2]!) > 60) differs.push({ x, y });
    }
  }
  const underTray = (p: Point) => tray.some((b) => p.x > b.x - 20 && p.x < b.x + b.width + 20 && p.y > b.y - 20 && p.y < b.y + b.height + 20);
  const onScreen = (p: Point) => p.x > 30 && p.y > 30 && p.x < WIDTH - 30 && p.y < HEIGHT - 30;
  // Each bee's body is drawn where the arrays put it, at its state's height.
  const near = (p: Point, r: number) => differs.filter((d) => Math.hypot(d.x - p.x, d.y - p.y) <= r);
  let posed = 0;
  for (const bee of now) {
    const fly = screen(bee.x, bee.y, bee.land + (bee.kind === BUTTERFLY ? BUTTERFLY_HEIGHT : FLY_HEIGHT));
    const low = screen(bee.x, bee.y, bee.land + HUNGRY_HEIGHT);
    const shadow = screen(bee.x, bee.y, bee.land + 0.1);
    // One still among the groves at the forest's edge may be hidden by their trees, as a bee in a forest is, and one
    // under the weather controls by them.
    if (!onScreen(fly) || !onScreen(shadow) || offEdge(bee) < 3 || underTray(fly)) continue;
    const crowded = now.some((other) => other !== bee && Math.hypot(other.x - bee.x, other.y - bee.y) < 1.2);
    const hungry = bee.state === HUNGRY || bee.state === LEAVING;
    const body = near(hungry ? low : fly, 20).length;
    // A butterfly caught with its wings folded over its back, edge on to her, shows far less of itself than a bee.
    check(body >= (bee.kind === BUTTERFLY ? 12 : 30), `${name}: bee ${bee.id} (${hungry ? "hungry" : "well"}) drawn where the arrays put it, at ${Math.round((hungry ? low : fly).x)}, ${Math.round((hungry ? low : fly).y)} (${body} pixels differ there)`);
    if (crowded) continue;
    // Its pose against its state: the body's pixels sit at the height its state says, not the other.
    const column = differs.filter((d) => Math.abs(d.x - fly.x) <= 22 && d.y >= fly.y - 22 && d.y <= low.y + 12 && Math.hypot(d.x - shadow.x, d.y - shadow.y) > 14);
    const middle = column.reduce((sum, d) => sum + d.y, 0) / Math.max(1, column.length);
    const closer = Math.abs(middle - low.y) < Math.abs(middle - fly.y) ? "low" : "high";
    check(closer === (hungry ? "low" : "high"), `${name}: bee ${bee.id} is drawn ${closer}, as its state (${bee.state}) says`);
    posed += 1;
  }
  // And nothing else differs: every differing pixel belongs to a bee or its shadow.
  // A bee is its body and its shadow on the grass, cast away from the sun.
  const shadowOf = (bee: Bee, lift: number) => screen(...shadowOnGround(bee.x, bee.y, lift), bee.land);
  const stray = differs.filter(
    (d) =>
      !now.some((bee) =>
        [FLY_HEIGHT, BUTTERFLY_HEIGHT, HUNGRY_HEIGHT].flatMap((lift) => [screen(bee.x, bee.y, bee.land + lift), shadowOf(bee, lift)]).concat(screen(bee.x, bee.y, bee.land + 0.1)).some((p) => Math.hypot(d.x - p.x, d.y - p.y) <= 34),
      ),
  );
  check(stray.length < 60, `${name}: nothing but the bees and butterflies differs with them hidden (${stray.length} stray pixels)`);
  console.log(`     ${name}: ${now.filter((bee) => bee.kind !== BUTTERFLY).length} bees and ${now.filter((bee) => bee.kind === BUTTERFLY).length} butterflies, ${posed} posed alone`);
  return now;
}

// Twelve flowers in bloom on a loose grid across the middle of the glade.
await page.evaluate(() => {
  const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
  // In two rings round the green she starts on, leaving it room for their seeds.
  for (let k = 0; k < 12; k += 1) {
    const [away, turn] = [k < 6 ? 3.4 : 5.4, ((k % 6) + (k < 6 ? 0 : 0.5)) * (Math.PI / 3)];
    meadow.flowerGrowth[meadow.plant(24 + away * Math.cos(turn), 24 + away * Math.sin(turn), 0 /* a flower */)] = 1;
  }
});
await advance(Math.round(ARRIVE_AFTER * 10) - 5);
check((await bees()).length === 0, `no bee before the blooms have held ${ARRIVE_AFTER} s`);
await shoot("before");

await advance(200, "came");
// A moment on, so the bee has flown in from past the screen's edge.
await advance(25);
const arriving = await shoot("arriving");
check(arriving.length === 1, `the first bee comes in from the forest's edge (${arriving.length})`);
await advance(600);
const came = await shoot("after");
check(came.length === 3, `three of them for twelve blooms (${came.length})`);
check(came.some((bee) => bee.kind === BUTTERFLY) && came.some((bee) => bee.kind !== BUTTERFLY), "bees and butterflies both, among the flowers");

// A wet spell: the ground holds enough water for the flowers to spread (and, between the fading and greening lines,
// greens by nothing else), so the dirt among the blooms greens as they spread into it, while a patch away from any flower
// stays brown. A forest opens mostly dirt (ADR-0038) and a seed takes only on green, so the green creeps out into it from
// its edges, a flower at a time, and need not fill it.
const patches = await page.evaluate(() => {
  const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
  const brown = (x0: number, y0: number, x1: number, y1: number) => {
    const cells: number[] = [];
    for (let y = y0; y < y1; y += 1) for (let x = x0; x < x1; x += 1) if (meadow.ground[y * meadow.size + x]! < 0.85) cells.push(y * meadow.size + x);
    return cells;
  };
  // Round the blooms, and out past the glade on the other side, far from any flower.
  return { among: brown(16, 18, 32, 32), away: brown(34, 6, 40, 12) };
});
const groundOf = (cells: number[]) =>
  page.evaluate((list) => {
    const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
    return list.reduce((sum, cell) => sum + meadow.ground[cell]!, 0) / Math.max(1, list.length);
  }, cells);
check(patches.among.length >= 3 && patches.away.length >= 3, `dirt round the blooms (${patches.among.length} cells) and a patch away from them (${patches.away.length})`);
const amongWas = await page.evaluate((cells) => cells.map((cell) => (window as unknown as { littleForest: Game }).littleForest.meadow.ground[cell]!), patches.among);
const [amongBefore, awayBefore, flowersBefore] = [await groundOf(patches.among), await groundOf(patches.away), await page.evaluate(() => (window as unknown as { littleForest: Game }).littleForest.meadow.flowerCount)];
await page.evaluate((wet) => {
  const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
  meadow.water.fill(wet);
  meadow.restWater.fill(wet);
}, SPREAD_WATER + 0.05);
// Eight minutes of it, kept from drying by a moment's rain every 50 seconds (nothing dries for DRY_HOLDS after any), far too
// little to green anything itself.
for (let left = 4800; left > 0; left -= 500) {
  await page.evaluate(() => (window as unknown as { littleForest: Game }).littleForest.meadow.switchTo("rain"));
  await advance(1);
  await page.evaluate(() => (window as unknown as { littleForest: Game }).littleForest.meadow.switchTo("clear"));
  await advance(Math.min(left, 500) - 1);
}
await shoot("spread");
const [amongAfter, awayAfter, flowersAfter] = [await groundOf(patches.among), await groundOf(patches.away), await page.evaluate(() => (window as unknown as { littleForest: Game }).littleForest.meadow.flowerCount)];
check(flowersAfter > flowersBefore + 10, `the flowers spread by themselves (${flowersBefore} to ${flowersAfter})`);
// The dirt greened where they came up, and by them alone: each cell there gone from dirt to green lies where a flower's coming up greens.
const newlyGreen = await page.evaluate(
  ([cells, was, green, reach]) => {
    const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
    const turned = cells.filter((cell, k) => was[k]! < green && meadow.ground[cell]! >= green);
    const byFlower = turned.filter((cell) => {
      for (let k = 0; k < meadow.flowerCount; k += 1) if (Math.hypot(meadow.flowerX[k]! - (cell % meadow.size) - 0.5, meadow.flowerY[k]! - Math.floor(cell / meadow.size) - 0.5) <= reach) return true;
      return false;
    });
    return { turned: turned.length, byFlower: byFlower.length };
  },
  [patches.among, amongWas, GREEN_GROUND, SPROUT_GREEN] as const,
);
check(newlyGreen.turned >= 5 && amongAfter > amongBefore, `${newlyGreen.turned} cells of dirt among them went green (its green ${amongBefore.toFixed(2)} to ${amongAfter.toFixed(2)})`);
check(newlyGreen.byFlower === newlyGreen.turned, `every one of them round a flower (${newlyGreen.byFlower})`);
check(Math.abs(awayAfter - awayBefore) < 0.02, `the one away from any flower stayed as it was (${awayBefore.toFixed(2)} to ${awayAfter.toFixed(2)})`);

// A drought: the glade dries, cracks, and its flowers wilt, so the bees go hungry.
await page.evaluate(() => {
  const { meadow } = (window as unknown as { littleForest: Game }).littleForest;
  meadow.water.fill(0.05);
  meadow.restWater.fill(0.05);
});
await advance((CRACK_AFTER + HUNGRY_AFTER + 1) * 10);
const hungry = await shoot("hungry");
check(hungry.some((bee) => bee.state === HUNGRY), "a bee shows its hunger");
await advance(1500);
await page.screenshot().then((png) => writeFileSync(path.join(out, "bees-gone.png"), png));
check((await bees()).length === 0, "every bee has gone");

await browser.close();
server.httpServer.close();
rmSync(dist, { recursive: true, force: true });

// Each is first seen a tick's flight in from the edge, and last seen within a tick's flight of it.
for (const [id, steps] of trail) {
  const first = steps[0]!;
  check(offEdge(first) <= FLY_SPEED * TICK_SECONDS + 0.01, `${id} came in from the forest's edge (${first.x.toFixed(2)}, ${first.y.toFixed(2)})`);
  const out = gone.get(id);
  check(out !== undefined && offEdge(out) <= LEAVE_SPEED * TICK_SECONDS + 0.01, `${id} left by the forest's edge`);
}
if (failures.length > 0) process.exit(1);
