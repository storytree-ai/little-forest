import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createForestHealth } from "./health.ts";
import { createMeadow, FOREST_SIZE, MEADOW_SIZE, type Meadow } from "./meadow.ts";

// A much bigger map that opens as she walks (ADR-0040 D5; Mick, voice.note_8dcf10197daa: "the map is much bigger so as
// you walk around, you actually explore more of the map"), with water moving only near her.

const MIDDLE = FOREST_SIZE / 2;
const OFF = (FOREST_SIZE - MEADOW_SIZE) / 2;
const columns = (meadow: Meadow) => ({ height: meadow.height, natural: meadow.natural, ground: meadow.ground, grass: meadow.grass, water: meadow.water, sun: meadow.sun });

// She walks straight to (x, y), half a cell at a time.
function walk(meadow: Meadow, x: number, y: number): void {
  const { x: fromX, y: fromY } = meadow.focus;
  const steps = Math.ceil(Math.hypot(x - fromX, y - fromY) * 2);
  for (let step = 1; step <= steps; step += 1) meadow.follow(fromX + ((x - fromX) * step) / steps, fromY + ((y - fromY) * step) / steps);
}

// What the forest holds over the cells within `reach` of (x, y).
function around(meadow: Meadow, x: number, y: number, reach: number): Record<"height" | "natural" | "ground" | "grass" | "water" | "sun" | "depth" | "open", number[]> {
  const found: Record<string, number[]> = {};
  for (const [name, column] of Object.entries({ ...columns(meadow), depth: meadow.depth, open: meadow.open })) {
    found[name] = [];
    for (let j = y - reach; j <= y + reach; j += 1) for (let i = x - reach; i <= x + reach; i += 1) found[name]!.push(column[j * meadow.size + i]!);
  }
  return found as ReturnType<typeof around>;
}

test("ADR-0040 D5 the map is several screens across each way from where she starts, and opens there as it always has", () => {
  const forest = createMeadow({ seed: 7, size: FOREST_SIZE });
  assert.ok(MIDDLE - MEADOW_SIZE / 2 >= 3 * 22, "three screens and more to walk each way");
  const small = createMeadow({ seed: 7 });
  // But for where the stream used to start, at that land's edge: now it comes down to there from further off.
  const [startX, startY] = small.stream!.points as [number, number];
  let same = 0;
  for (let y = 2; y < MEADOW_SIZE - 2; y += 1) {
    for (let x = 2; x < MEADOW_SIZE - 2; x += 1) {
      if (Math.hypot(x + 0.5 - startX, y + 0.5 - startY) < 8) continue;
      for (const [name, column] of Object.entries(columns(small))) {
        const there = columns(forest)[name as "height"][(y + OFF) * FOREST_SIZE + x + OFF]!;
        assert.ok(Math.abs(there - column[y * MEADOW_SIZE + x]!) < 1e-6, `${name} at ${x}, ${y}`);
      }
      same += 1;
    }
  }
  assert.ok(same > 1700);
});

test("ADR-0040 D5 new land comes from the seed alone: the same whichever way she comes to it, and other land from another seed", () => {
  const [east, south, other] = [7, 7, 8].map((seed) => createMeadow({ seed, size: FOREST_SIZE })) as [Meadow, Meadow, Meadow];
  walk(east, MIDDLE + 60, MIDDLE);
  walk(east, MIDDLE + 60, MIDDLE + 50);
  walk(south, MIDDLE - 10, MIDDLE + 50);
  walk(south, MIDDLE + 60, MIDDLE + 50);
  walk(other, MIDDLE + 60, MIDDLE + 50);
  assert.deepEqual(around(east, MIDDLE + 60, MIDDLE + 50, 20), around(south, MIDDLE + 60, MIDDLE + 50, 20));
  assert.notDeepEqual(around(east, MIDDLE + 60, MIDDLE + 50, 20).height, around(other, MIDDLE + 60, MIDDLE + 50, 20).height);
});

test("ADR-0040 D5 the ground is there before she reaches it, everywhere she can walk, with no seam in it", () => {
  const forest = createMeadow({ seed: 3, size: FOREST_SIZE });
  const { min, max } = forest.reach;
  for (const [x, y] of [[max, MIDDLE], [max, max], [min, max], [min, min]] as const) {
    const from = { ...forest.focus };
    for (let t = 0; t <= 1; t += 0.02) {
      forest.follow(from.x + (x - from.x) * t, from.y + (y - from.y) * t);
      const { focus, live } = forest;
      assert.ok(focus.x - live.minX >= 20 && live.maxX - focus.x >= 20 && focus.y - live.minY >= 20 && live.maxY - focus.y >= 20, "it lives well past her screen's edges, all round her");
      assert.equal((live.maxX - live.minX) * (live.maxY - live.minY), MEADOW_SIZE ** 2, "and no more of it lives than ever did");
      for (let j = live.minY; j < live.maxY; j += 1) {
        for (let i = live.minX; i < live.maxX; i += 1) {
          const cell = j * FOREST_SIZE + i;
          if (!(forest.sun[cell]! > 0)) assert.fail(`(${i}, ${j}) is not made yet`);
          if (i > live.minX && forest.bed[cell] === 0 && forest.bed[cell - 1] === 0 && Math.abs(forest.height[cell]! - forest.height[cell - 1]!) > 0.35) assert.fail(`a step in the land at (${i}, ${j})`);
        }
      }
    }
  }
  forest.follow(-50, 9999);
  assert.deepEqual(forest.focus, { x: min, y: max }, "she never walks off the map");
});

test("ADR-0040 D5 what she changed is kept: she walks away and back and finds her hollow, its water and her plants, still as she left them while she was gone", () => {
  const forest = createMeadow({ seed: 5, size: FOREST_SIZE, growing: false, flowering: false });
  const [x, y] = [MIDDLE + 3, MIDDLE - 2];
  forest.green(x, y);
  for (let tap = 0; tap < 3; tap += 1) assert.ok(forest.lower(x, y));
  forest.rain(x, y);
  const plant = forest.plant(x + 4, y + 3);
  for (let tick = 0; tick < 3 * TICK_HZ; tick += 1) forest.tick();
  const left = around(forest, x, y, 6);
  assert.ok(left.depth.some((depth) => depth > 0.05), "water stands in it");
  walk(forest, MIDDLE + 70, y);
  const gone = around(forest, x, y, 6);
  assert.deepEqual(gone.height, left.height);
  for (let tick = 0; tick < 60 * TICK_HZ; tick += 1) forest.tick();
  assert.deepEqual(around(forest, x, y, 6), gone, "far off, nothing moves");
  assert.equal(forest.flowerCount, 1);
  walk(forest, x, y);
  assert.deepEqual(around(forest, x, y, 6), gone, "and it is all there when she comes back");
  const before = forest.flowerGrowth[plant]!;
  for (let tick = 0; tick < 3 * TICK_HZ; tick += 1) forest.tick();
  assert.ok(forest.flowerGrowth[plant]! > before, "and lives on");
  assert.notDeepEqual(around(forest, x, y, 6).depth, gone.depth, "its water moving again");
});

test("ADR-0040 D5 water runs wherever she is: rain far from where she started pools there, and it is open water there", () => {
  const forest = createMeadow({ seed: 5, size: FOREST_SIZE });
  const [x, y] = [MIDDLE - 70, MIDDLE - 60];
  walk(forest, x, y);
  for (let tap = 0; tap < 3; tap += 1) assert.ok(forest.lower(x, y));
  forest.rainNear(x, y);
  for (let tick = 0; tick < 20 * TICK_HZ; tick += 1) forest.tick();
  assert.equal(forest.open[Math.floor(y) * FOREST_SIZE + Math.floor(x)], 1);
  const near = forest.nearestWater(x + 2, y)!;
  assert.ok(near.distance < 3, `the nearest water is her pool (${near.distance.toFixed(1)} cells off)`);
  walk(forest, MIDDLE + 70, MIDDLE + 70);
  const other = forest.nearestWater(MIDDLE + 70, MIDDLE + 70);
  assert.ok(other === undefined || other.distance < 40, "no water far off is told of as near");
});

test("ADR-0040 D5 the place her work is read over goes with her, stays put while she keeps to it, and is known again when she comes back", () => {
  const forest = createMeadow({ seed: 5, size: FOREST_SIZE });
  const home = forest.place;
  assert.deepEqual([home.minX, home.maxX, home.minY, home.maxY], [forest.glade.min, forest.glade.max, forest.glade.min, forest.glade.max]);
  walk(forest, MIDDLE + 4, MIDDLE - 4);
  assert.equal(forest.place, home, "within it, it is the same place");
  walk(forest, MIDDLE + 40, MIDDLE);
  const there = forest.place;
  assert.notEqual(there, home);
  assert.ok(there.minX <= MIDDLE + 40 && there.maxX >= MIDDLE + 40 && there.minY <= MIDDLE && there.maxY >= MIDDLE, "she is in it");
  assert.equal(there.maxX - there.minX, home.maxX - home.minX);
  forest.green(MIDDLE + 40, MIDDLE);
  assert.equal(forest.place.greened, 1);
  assert.equal(home.greened, 0);
  walk(forest, MIDDLE, MIDDLE);
  assert.equal(forest.place, home);
  walk(forest, MIDDLE + 40, MIDDLE);
  assert.ok(Math.abs(forest.place.x - (MIDDLE + 40)) <= 5 && forest.place.greened === 1, "she comes back to the place she greened");
});

test("ADR-0040 D5 walking out of her green onto bare land is no trouble: the forest does not wobble, nor collapse behind her", () => {
  const forest = createMeadow({ seed: 5, size: FOREST_SIZE });
  const health = createForestHealth();
  const { min, max } = forest.glade;
  for (let y = min + 1; y < max; y += 2.5) for (let x = min + 1; x < max; x += 2.5) forest.green(x, y);
  const live = (seconds: number, visitors = { count: 2, hungry: 0 }): void => {
    for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) {
      forest.tick();
      health.read(forest, { count: 0, hungry: 0 }, visitors);
    }
  };
  live(30);
  assert.equal(health.wobbling, false);
  walk(forest, MIDDLE + 60, MIDDLE + 20);
  live(90, { count: 0, hungry: 0 });
  assert.equal(health.wobbling, false, `steady on new land (${health.health.toFixed(2)})`);
  assert.equal(health.collapsed, false);
});

test("ADR-0040 D5 the bare place she stands in is no collapse while something still lives elsewhere in the forest", () => {
  const forest = createMeadow({ seed: 5, size: FOREST_SIZE });
  const health = createForestHealth();
  const none = { count: 0, hungry: 0 };
  const bare = (away: number): void => {
    for (let tick = 0; tick < 60 * TICK_HZ; tick += 1) {
      forest.grass.fill(0.08);
      health.read(forest, none, { ...none, away });
    }
  };
  forest.green(MIDDLE, MIDDLE);
  forest.grass.fill(0.9);
  health.read(forest, none, none);
  bare(2);
  assert.equal(health.collapsed, false, "two rabbits live on, off in the forest");
  bare(0);
  assert.equal(health.collapsed, true, "with nothing left anywhere, it has collapsed");
});

test("ADR-0040 D5 the stream comes from past where she can walk: she never finds it starting out of nothing", () => {
  const forest = createMeadow({ seed: 5, size: FOREST_SIZE });
  const { points } = forest.stream!;
  const { min, max } = forest.reach;
  assert.ok(points[0]! < min - 14 || points[1]! > max + 14, `it comes in at (${points[0]!.toFixed(0)}, ${points[1]!.toFixed(0)})`);
  for (let k = 2; k < points.length; k += 2) assert.ok(Math.hypot(points[k]! - points[k - 2]!, points[k + 1]! - points[k - 1]!) < 0.6, "in one unbroken course");
  const small = createMeadow({ seed: 5 }).stream!.points;
  for (let k = 1; k <= small.length; k += 1) assert.ok(Math.abs(points.at(-k)! - OFF - small.at(-k)!) < 1e-9, "by where she starts it runs as it always has");
});
