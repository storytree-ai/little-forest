import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, FLOWER, FOREST_SIZE, PLANT_SPREAD, SHRUB, TREE, TREE_AFTER, type Meadow, type PlantKind } from "@little-forest/meadow/meadow";
import { waterDistance } from "@little-forest/meadow/water";

import { createRabbits, GRAZING, LEAVING, RABBIT_GREENINGS, type Rabbits } from "./rabbits.ts";
import { createWays } from "./ways.ts";

// Going round things (Mick's voice note, 2026-12-17: "I can see the rabbits running into things and walking through
// things"): a rabbit goes round every solid thing, the forest's trees, rocks, logs and bushes, the shrubs and trees she
// planted, and the water in her holes, never through one. Flowers and ferns are low and soft: a rabbit may pass among them.

const MINUTE = 60 * TICK_HZ;

// A lush meadow, its green growing nothing by itself, so only what the test sets stands in it, and without the land's
// own rain pools, so only the water it digs.
function lushMeadow(seed = 7): Meadow {
  const meadow = createMeadow({ seed, growing: false, landWater: false });
  meadow.ground.fill(1);
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  // She has greened, as many times as the most rabbits want, so rabbits come (ADR-0038 D4).
  for (let k = 0; k < RABBIT_GREENINGS.at(-1)!; k += 1) meadow.green(2, 2);
  return meadow;
}

// Her water holes in each meadow, for the showers that keep them full.
const holesOf = new WeakMap<Meadow, [number, number][]>();

// A little water hole she dug at (x, y), dug twice, and a shower over it to fill it.
function waterHole(meadow: Meadow, x: number, y: number): void {
  assert.ok(meadow.lower(x, y) && meadow.lower(x, y), "dug");
  meadow.rain(x, y);
  // A second for the shower to run down into it.
  for (let tick = 0; tick < TICK_HZ; tick += 1) meadow.tick();
  holesOf.set(meadow, [...(holesOf.get(meadow) ?? []), [x, y]]);
}

// The solid thing a point stands inside, written out, or undefined.
function inside(meadow: Meadow, x: number, y: number): string | undefined {
  for (const thing of meadow.still) {
    if (thing.solid !== false && Math.hypot(thing.x - x, thing.y - y) < thing.radius) return `a still thing at (${thing.x}, ${thing.y})`;
  }
  for (let plant = 0; plant < meadow.flowerCount; plant += 1) {
    const kind = meadow.flowerKind[plant] as PlantKind;
    if (kind === FLOWER) continue;
    if (Math.hypot(meadow.flowerX[plant]! - x, meadow.flowerY[plant]! - y) < PLANT_SPREAD[kind]) return `a ${kind === TREE ? "tree" : "shrub"} at (${meadow.flowerX[plant]!.toFixed(2)}, ${meadow.flowerY[plant]!.toFixed(2)})`;
  }
  if (waterDistance(meadow.pools, x, y) < 0) return "the water";
  return undefined;
}

// A busy forest: rocks and a log by the glade's far-left side, trees and shrubs she planted all over the glade, and a
// thin channel of water holes she dug across its middle.
function busyForest(): Meadow {
  const meadow = lushMeadow();
  const { min, max } = meadow.glade;
  // Where the gap stood in the forest's edge before it went (ADR-0036 D3).
  const gap = { x: min, y: min + 6 };
  meadow.standStill([
    { x: gap.x + 1.6, y: gap.y, radius: 0.5 },
    { x: gap.x - 1, y: gap.y + 0.5, radius: 0.4 },
    { x: min + 3, y: min + 1.5, radius: 0.55 },
    { x: min + 2, y: gap.y + 1.2, radius: 0.35, solid: false },
  ]);
  const middle = (min + max) / 2;
  for (let k = 0; k <= 4; k += 1) waterHole(meadow, middle + k + 0.5, middle + Math.floor((k * 2) / 3) + 0.5);
  for (let k = 0; k < 16; k += 1) {
    const kind = k % 2 === 0 ? TREE : SHRUB;
    meadow.plant(min + 1 + (k % 4) * 2.6, min + 1 + Math.floor(k / 4) * 2.6, kind);
  }
  for (const cell of meadow.grass.keys()) meadow.grass[cell] = meadow.capacity(cell);
  return meadow;
}

function watch(meadow: Meadow, rabbits: Rabbits, ticks: number, hold?: number): { problems: string[]; travelled: number } {
  const problems: string[] = [];
  let travelled = 0;
  for (let tick = 0; tick < ticks; tick += 1) {
    // A shower over any of her water holes gone dry, looked at every two minutes, keeps them full, never overflowing.
    if (tick > 0 && tick % (2 * MINUTE) === 0) for (const [x, y] of holesOf.get(meadow) ?? []) if (meadow.open[Math.floor(y) * meadow.size + Math.floor(x)] === 0) meadow.rain(x, y);
    meadow.tick();
    if (hold !== undefined) meadow.grass.fill(hold);
    rabbits.tick();
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
      travelled += Math.hypot(rabbits.x[rabbit]! - rabbits.lastX[rabbit]!, rabbits.y[rabbit]! - rabbits.lastY[rabbit]!);
      const hit = inside(meadow, rabbits.x[rabbit]!, rabbits.y[rabbit]!);
      if (hit !== undefined) problems.push(`tick ${tick}: rabbit ${rabbits.id[rabbit]} at (${rabbits.x[rabbit]!.toFixed(2)}, ${rabbits.y[rabbit]!.toFixed(2)}) is inside ${hit}`);
    }
  }
  return { problems: problems.slice(0, 10), travelled };
}

test("in a busy forest no rabbit ever walks through a solid thing: in from the edge, grazing all over, and out again", () => {
  const meadow = busyForest();
  const rabbits = createRabbits(meadow, { seed: 3 });
  // In they come, slowly (ADR-0038 D4), and graze among it all for minutes, now and then napping (ADR-0039 D5).
  const grazing = watch(meadow, rabbits, 5 * MINUTE);
  assert.ok(rabbits.count >= 2, `rabbits came (${rabbits.count})`);
  assert.ok(grazing.travelled > 80, `and hopped about (${grazing.travelled.toFixed(0)} cells)`);
  assert.deepEqual(grazing.problems, []);
  // The grass fails: they go hungry and leave by the edge, round it all again.
  const leaving = watch(meadow, rabbits, 5 * MINUTE, 0.1);
  assert.equal(rabbits.count, 0, "every rabbit left");
  assert.deepEqual(leaving.problems, []);
});

test("a rabbit making for grass beyond a tree goes round it, not through", () => {
  const meadow = lushMeadow();
  const { min } = meadow.glade;
  const row = min + 5.5;
  const rabbits = createRabbits(meadow, { seed: 1 });
  const rabbit = rabbits.crowdIn(min + 2.5, row);
  meadow.plant(min + 4, row, TREE);
  // Only the grass beyond the tree is worth having (the meadow held still, so it stays so).
  meadow.grass.fill(0.4);
  const beyond = (min + 5) * meadow.size + min + 5;
  meadow.grass[beyond] = 0.95;
  let aside = 0;
  let there = false;
  for (let tick = 0; tick < 5 * TICK_HZ && !there; tick += 1) {
    rabbits.tick();
    assert.equal(inside(meadow, rabbits.x[rabbit]!, rabbits.y[rabbit]!), undefined, `tick ${tick}`);
    aside = Math.max(aside, Math.abs(rabbits.y[rabbit]! - row));
    there = rabbits.target[rabbit] === beyond && rabbits.munching[rabbit] === 1;
  }
  assert.ok(there, "it got to the grass beyond");
  assert.ok(aside > PLANT_SPREAD[TREE], `stepping aside round the tree on the way (${aside.toFixed(2)} cells)`);
});

test("a water hole she digs where a rabbit sits: it hops straight out, and never back in", () => {
  const meadow = lushMeadow();
  const { min, max } = meadow.glade;
  const middle = (min + max) / 2;
  const rabbits = createRabbits(meadow, { seed: 1 });
  rabbits.crowdIn(middle + 0.5, middle + 0.5);
  waterHole(meadow, rabbits.x[0]!, rabbits.y[0]!);
  assert.notEqual(inside(meadow, rabbits.x[0]!, rabbits.y[0]!), undefined, "it sits in the water");
  let out = -1;
  for (let tick = 0; tick < 2 * MINUTE; tick += 1) {
    meadow.tick();
    rabbits.tick();
    const wet = inside(meadow, rabbits.x[0]!, rabbits.y[0]!) !== undefined;
    if (!wet && out < 0) out = tick;
    if (out >= 0) assert.ok(!wet, `back in the water at tick ${tick}`);
  }
  assert.ok(out >= 0 && out < 3 * TICK_HZ, `it was out in a moment (${out} ticks)`);
  assert.notEqual(rabbits.state[0], LEAVING);
});

// Quickly is counted in the search's work, the grid points it looks at, not in wall-clock time: a busy machine (a full
// test run beside a browser) slows the clock, not the search.
test("through cluttered ground every way found is clear all along, and the search always ends, quickly", { timeout: 20_000 }, () => {
  const meadow = lushMeadow();
  let seed = 5;
  const next = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  meadow.standStill(Array.from({ length: 160 }, () => ({ x: 14 + next() * 20, y: 14 + next() * 20, radius: 0.3 + next() * 0.5 })));
  for (let k = 0; k < 12; k += 1) {
    const [x, y] = [16 + next() * 16, 16 + next() * 16];
    if (meadow.lower(x, y) && meadow.lower(x, y)) meadow.rain(x, y);
  }
  const ways = createWays(meadow);
  let found = 0;
  for (let k = 0; k < 300; k += 1) {
    const [x, y, tx, ty] = [14 + next() * 20, 14 + next() * 20, 14 + next() * 20, 14 + next() * 20];
    const start = ways.nearestOpen(x, y)!;
    const way = ways.way(start.x, start.y, tx, ty);
    if (way === undefined) continue;
    found += 1;
    let [ax, ay] = [start.x, start.y];
    for (let p = 0; p + 1 < way.length; p += 2) {
      const [bx, by] = [way[p]!, way[p + 1]!];
      const steps = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.02);
      for (let s = 0; s <= steps; s += 1) {
        const hit = inside(meadow, ax + ((bx - ax) * s) / (steps || 1), ay + ((by - ay) * s) / (steps || 1));
        assert.equal(hit, undefined, `way ${k} runs through ${hit}`);
      }
      [ax, ay] = [bx, by];
    }
  }
  assert.ok(found > 150, `most places can be reached (${found} of 300)`);
  // Each search may look at up to 6000 points before it gives up; these look at a few hundred each, on average.
  assert.ok(ways.looked() < 300 * 1000, `300 ways looked at ${ways.looked()} grid points`);
});

// What the green grows by itself (increment_9aab0ee9a8c4: a busy forest once saw a shrub come up round a rabbit): a
// shrub, or a shrub grown up into a tree, never comes up where a rabbit stands, and the green grows on elsewhere.
test("the green grows nothing solid by itself round a rabbit: a field of rabbits stays clear while it grows round them", () => {
  const meadow = createMeadow({ seed: 7, landWater: false });
  meadow.ground.fill(1);
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  // Lush long enough already for shrubs and trees.
  meadow.lushFor.fill(TREE_AFTER + 1);
  const middle = meadow.size / 2;
  const rabbits = createRabbits(meadow, { seed: 1, most: 1200 });
  // A field of rabbits half a cell apart, held still where they sit, over the west half of the dirt's middle.
  for (let y = middle - 12; y < middle + 12; y += 0.5) for (let x = middle - 12; x < middle; x += 0.5) rabbits.crowdIn(x, y);
  let [elsewhere, read] = [0, meadow.changes];
  for (let tick = 0; tick < 10 * MINUTE; tick += 1) {
    meadow.tick();
    if (read === meadow.changes) continue;
    read = meadow.changes;
    for (let plant = 0; plant < meadow.flowerCount; plant += 1) {
      const kind = meadow.flowerKind[plant] as PlantKind;
      if (kind !== SHRUB && kind !== TREE) continue;
      for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
        const off = Math.hypot(meadow.flowerX[plant]! - rabbits.x[rabbit]!, meadow.flowerY[plant]! - rabbits.y[rabbit]!);
        assert.ok(off >= PLANT_SPREAD[kind], `tick ${tick}: a ${kind === TREE ? "tree" : "shrub"} came up round rabbit ${rabbit} (${off.toFixed(2)} off)`);
      }
    }
  }
  for (let plant = 0; plant < meadow.flowerCount; plant += 1) if (meadow.flowerKind[plant] === SHRUB || meadow.flowerKind[plant] === TREE) elsewhere += 1;
  assert.ok(elsewhere > 0, `the green grew shrubs round them (${elsewhere})`);
});

// ADR-0046 D1: the river must not cut the rabbits off from food or home, though they cannot cross water: stones stand across it.
test("ADR-0046 D1 the river's stones join its banks, wherever she is along it, whether it is full or nearly dry", () => {
  for (const seed of [1, 2, 3, 5, 7]) {
    const meadow = createMeadow({ seed, size: FOREST_SIZE, growing: false, flowering: false });
    const river = meadow.river!;
    const ways = createWays(meadow);
    const joined = (y: number, said: string): void => {
      // Either side of the river nearest her, out past its valley floor.
      const [west, east] = [-7, 7].map((off) => ways.nearestOpen(river.courseAt(y) + off, y)!) as [{ x: number; y: number }, { x: number; y: number }];
      assert.equal(ways.regionOf(west.x, west.y), ways.regionOf(east.x, east.y), `seed ${seed}, ${said} at ${y}: one bank can be reached from the other`);
      const way = ways.way(west.x, west.y, east.x, east.y);
      assert.ok(way !== undefined, `seed ${seed}, ${said} at ${y}: and a way across is found`);
      let [px, py, stones] = [west.x, west.y, false];
      for (let k = 0; k < way.length; k += 2) {
        for (let t = 0; t <= 1; t += 0.02) {
          const [x, y] = [px + (way[k]! - px) * t, py + (way[k + 1]! - py) * t];
          if (meadow.open[Math.floor(y) * meadow.size + Math.floor(x)] !== 1) continue;
          assert.ok(river.crossing(Math.floor(x) + 0.5, Math.floor(y) + 0.5), "over the water only by the stones");
          stones = true;
        }
        [px, py] = [way[k]!, way[k + 1]!];
      }
      assert.ok(stones);
    };
    const { min, max } = meadow.reach;
    meadow.follow(river.courseAt(min), min);
    for (let y = min; y <= max; y += 11) {
      meadow.follow(river.courseAt(y), y);
      joined(y, "as it opens");
    }
    meadow.switchTo("rain");
    for (let tick = 0; tick < 5 * 60 * TICK_HZ; tick += 1) meadow.tick();
    joined(meadow.focus.y, "full");
  }
});
