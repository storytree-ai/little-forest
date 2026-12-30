import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { BLOOM, BUD, createMeadow, FLOWER, GRASS_FLOOR, SEEDLING, type Meadow } from "./meadow.ts";
import { createYardstick, processorMs } from "./yardstick.ts";

const MINUTE = 60 * TICK_HZ;

function run(meadow: Meadow, ticks: number): void {
  for (let t = 0; t < ticks; t += 1) meadow.tick();
}

// A meadow whose every cell has the same water and sun, its ground all green, so a test can name what the ground can
// hold.
function evenMeadow(water: number, sun: number, grass: number, drying = true): Meadow {
  const meadow = createMeadow({ seed: 1, size: 8, drying });
  meadow.switchTo("clear");
  meadow.ground.fill(1);
  meadow.water.fill(water);
  meadow.restWater.fill(water);
  meadow.sun.fill(sun);
  meadow.grass.fill(grass);
  return meadow;
}

test("2.1 grass grows logistically toward its capacity and settles", () => {
  // No drought, which shrinks it (grass-health.test.ts).
  const meadow = evenMeadow(0.55, 0.6, GRASS_FLOOR, false);
  const capacity = meadow.capacity(0);
  assert.ok(capacity > 0.8, `good water and sun let a cell hold a lush meadow (${capacity})`);

  const trace: number[] = [meadow.grass[0]!];
  for (let second = 0; second < 120; second += 1) {
    run(meadow, TICK_HZ);
    trace.push(meadow.grass[0]!);
  }
  const gains = trace.slice(1).map((value, i) => value - trace[i]!);
  for (const gain of gains) assert.ok(gain >= -1e-9, "it never falls on its way up");
  const fastest = gains.indexOf(Math.max(...gains));
  assert.ok(fastest > 0 && fastest < 60, `it speeds up from bare, then slows (fastest in second ${fastest})`);
  assert.ok(gains.at(-1)! < gains[fastest]! / 20, "it has slowed right down by the end");
  assert.ok(Math.abs(trace.at(-1)! - capacity) < 0.02, `it settles at its capacity (${trace.at(-1)} vs ${capacity})`);
  assert.ok(trace[30]! > 0.5, "a bare cell is meadow again within about half a minute");

  const settled = trace.at(-1)!;
  run(meadow, MINUTE);
  assert.ok(Math.abs(meadow.grass[0]! - settled) < 0.005, "and holds there");

  const dry = evenMeadow(0.05, 0.6, GRASS_FLOOR, false);
  const shaded = evenMeadow(0.55, 0.05, GRASS_FLOOR);
  assert.ok(dry.capacity(0) < capacity / 2, "dry ground holds less grass");
  assert.ok(shaded.capacity(0) < capacity / 2, "ground without sun holds less grass");
  // Dry ground browns too (ground.test.ts); held green here, to see the grass alone.
  for (let t = 0; t < 3 * MINUTE; t += 1) dry.tick(), dry.ground.fill(1);
  assert.ok(Math.abs(dry.grass[0]! - dry.capacity(0)) < 0.02, "dry ground settles at its lower capacity");

  // Losses run slower than gains, so trouble shows for a while and can be undone.
  const ticksUntil = (meadow: Meadow, done: (grass: number) => boolean): number => {
    let ticks = 0;
    while (!done(meadow.grass[0]!) && ticks < 10 * MINUTE) {
      meadow.tick();
      meadow.ground.fill(1);
      ticks += 1;
    }
    return ticks;
  };
  const low = dry.capacity(0);
  const drying = evenMeadow(0.05, 0.6, capacity);
  const down = ticksUntil(drying, (grass) => grass < low + 0.05);
  const greening = evenMeadow(0.55, 0.6, low);
  const up = ticksUntil(greening, (grass) => grass > capacity - 0.05);
  assert.ok(down < 10 * MINUTE && up < 10 * MINUTE, "both settle");
  assert.ok(down >= 2 * up, `drying out takes ${down} ticks, greening again ${up}: losses run at least twice as slow`);
});

test("2.3 grass never falls below its floor to grazing or dry ground, so bare ground regrows", () => {
  assert.ok(GRASS_FLOOR >= 0.05 && GRASS_FLOOR <= 0.1);
  const meadow = createMeadow({ seed: 4, size: 8 });
  meadow.graze(3, 3, 5);
  assert.equal(meadow.grass[3 * 8 + 3], GRASS_FLOOR, "grazing bare leaves the floor");

  meadow.grass.fill(GRASS_FLOOR);
  meadow.water.fill(0);
  meadow.sun.fill(1);
  run(meadow, MINUTE);
  for (const grass of meadow.grass) assert.ok(grass >= GRASS_FLOOR, `dried grass keeps its floor (${grass})`);

  meadow.water.fill(0.55);
  meadow.sun.fill(0.6);
  // The dry minute browned the ground a little, and the dirt patches are brown: she greens it all.
  for (let y = 0; y < 8; y += 1) for (let x = 0; x < 8; x += 1) meadow.green(x + 0.5, y + 0.5);
  meadow.grass.fill(GRASS_FLOOR);
  run(meadow, MINUTE);
  for (const grass of meadow.grass) assert.ok(grass > 0.6, `and greens again when the rain comes (${grass})`);
});

test("2.2 a planted flower grows seedling, bud, bloom in comfortable water and sun, and stalls outside the band", () => {
  const meadow = evenMeadow(0.55, 0.6, 0.5);
  const flower = meadow.plant(2.5, 4.5, FLOWER);
  assert.ok(flower >= 0);
  assert.equal(meadow.flowerCount, 1);
  assert.equal(meadow.stage(flower), SEEDLING);
  const seen = [SEEDLING];
  for (let t = 0; t < MINUTE; t += 1) {
    meadow.tick();
    if (seen.at(-1) !== meadow.stage(flower)) seen.push(meadow.stage(flower));
  }
  assert.deepEqual(seen, [SEEDLING, BUD, BLOOM], "seedling, then bud, then bloom, in order");

  for (const [water, sun, why] of [
    [0.2, 0.6, "too dry"],
    [0.84, 0.6, "too wet"],
    [0.55, 0.02, "too dark"],
    [0.55, 0.99, "too much sun"],
  ] as const) {
    const out = evenMeadow(water, sun, 0.5);
    const stalled = out.plant(2.5, 4.5);
    run(out, 2 * MINUTE);
    assert.equal(out.stage(stalled), SEEDLING, `a flower ${why} stalls`);
    assert.equal(out.flowerGrowth[stalled], 0, `a flower ${why} does not grow at all`);
  }

  const water = evenMeadow(0.55, 0.6, 0.5);
  const moved = water.plant(1.5, 1.5);
  water.water[1 * 8 + 1] = 0.2;
  water.restWater[1 * 8 + 1] = 0.2;
  run(water, MINUTE);
  assert.equal(water.stage(moved), SEEDLING, "it is the flower's own cell that counts");
  water.water[1 * 8 + 1] = 0.55;
  water.restWater[1 * 8 + 1] = 0.55;
  run(water, MINUTE);
  assert.equal(water.stage(moved), BLOOM, "a stalled flower grows on once the band comes back");
});

test("a planted flower is found by its neighbours, and the pool refuses planting when full or off the meadow", () => {
  const meadow = createMeadow({ seed: 1, size: 8, maxFlowers: 3 });
  assert.equal(meadow.plant(-1, 2), -1, "off the meadow");
  assert.equal(meadow.plant(2, 8), -1, "off the meadow");
  const a = meadow.plant(2, 2);
  const b = meadow.plant(2.5, 2);
  const c = meadow.plant(6, 6);
  assert.equal(meadow.plant(1, 1), -1, "the pool is full");
  const near: number[] = [];
  meadow.flowersNear(2.2, 2, 1, (i) => near.push(i));
  assert.deepEqual(near.sort(), [a, b].sort());
  assert.notEqual(c, -1);
});

test("the same seed gives the same forest after N ticks", () => {
  function grown(seed: number): Meadow {
    const meadow = createMeadow({ seed });
    meadow.plant(10.5, 12.5);
    meadow.plant(20.5, 22.5);
    meadow.graze(5, 5, 1);
    run(meadow, MINUTE);
    return meadow;
  }
  const a = grown(7);
  const b = grown(7);
  assert.equal(a.ticks, MINUTE);
  for (const key of ["grass", "water", "sun", "puddle", "cracked", "flowerGrowth", "flowerHealth", "flowerX", "flowerY"] as const) assert.deepEqual(a[key], b[key], `${key} is the same`);
  assert.notDeepEqual(grown(8).grass, a.grass, "another seed gives another meadow");

  const fresh = createMeadow({ seed: 7 });
  const spread = new Set(Array.from(fresh.grass, (g) => Math.round(g * 10)));
  assert.ok(spread.size >= 3, "a new meadow is patchy, not one flat value");
});

// A minute of forest stays cheap, counted in this thread's own processor time: the wall clock also counts the waiting
// while a busy machine runs something else, and that alone took it past the bound. The first minute pays for compiling
// the tick, so it is run once untimed, and the fastest of three warm minutes is what is held to the bound. The bound
// grows with how slow the machine is (yardstick.ts): on a slow CI runner the same minute has taken 827 ms. Alone a warm
// minute takes about 290 ms, so a tick made about two and a half times dearer fails.
test("a minute of forest stays cheap", () => {
  function minute(): void {
    const meadow = createMeadow({ seed: 7 });
    meadow.plant(10.5, 12.5);
    meadow.plant(20.5, 22.5);
    meadow.graze(5, 5, 1);
    run(meadow, MINUTE);
  }
  minute();
  const yardstick = createYardstick();
  let fastest = Infinity;
  for (let i = 0; i < 3; i += 1) {
    yardstick.measure();
    fastest = Math.min(fastest, processorMs(minute));
  }
  const slowness = yardstick.slowness();
  assert.ok(fastest < 700 * slowness, `the fastest warm minute of forest took ${fastest.toFixed(0)} ms of processor time, on a machine ${slowness.toFixed(1)} times slower`);
});

test("4.2 a meadow starts over fresh: the same as a new meadow from the seed it is given, with nothing she planted left", () => {
  const meadow = createMeadow({ seed: 4 });
  const { min } = meadow.glade;
  meadow.plant(min + 2, min + 2);
  meadow.rain(min + 3, min + 3);
  meadow.water.fill(0, 0, 400);
  run(meadow, MINUTE);
  assert.ok(meadow.flowerCount > 0);
  meadow.reset(11);
  const fresh = createMeadow({ seed: 11 });
  assert.equal(meadow.flowerCount, 0);
  assert.equal(meadow.ticks, 0);
  for (const column of ["grass", "water", "sun", "restWater", "puddle", "cracked"] as const) assert.deepEqual(meadow[column], fresh[column], column);
  // And it lives on just as the fresh one does, down to where its seeds land (on ground wet enough for them to take).
  for (const m of [meadow, fresh]) {
    m.water.fill(0.65);
    m.restWater.fill(0.65);
    m.plant(min + 4, min + 4, FLOWER);
    m.flowerGrowth[0] = 1;
    run(m, 5 * MINUTE);
  }
  assert.ok(meadow.flowerCount > 1, "its flower seeded");
  assert.deepEqual(meadow.flowerX.slice(0, meadow.flowerCount), fresh.flowerX.slice(0, fresh.flowerCount));
  assert.deepEqual(meadow.grass, fresh.grass);
});
