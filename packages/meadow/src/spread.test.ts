import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { BLOOM, createMeadow, FLOWER, glade, GLADE_HALF, pollinationBoost, POLLINATION_MOST, SPROUT_SPACING, type Meadow } from "./meadow.ts";

const MINUTE = 60 * TICK_HZ;

// A comfortable meadow 16 cells a side, its glade the middle 10, with four flowers grown to bloom in it.
function blooming(seed = 3): Meadow {
  const meadow = createMeadow({ seed, size: 16 });
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  for (const [x, y] of [[6.5, 6.5], [9.5, 6.5], [6.5, 9.5], [9.5, 9.5]] as const) meadow.plant(x, y, FLOWER);
  for (let t = 0; t < 30 * TICK_HZ; t += 1) meadow.tick();
  for (let flower = 0; flower < 4; flower += 1) assert.equal(meadow.stage(flower), BLOOM);
  return meadow;
}

// Runs the meadow on, a bee visiting every bloom once every `every` seconds (never, for Infinity).
function run(meadow: Meadow, ticks: number, every = Infinity): void {
  const gap = Number.isFinite(every) ? Math.round(every * TICK_HZ) : Infinity;
  for (let t = 1; t <= ticks; t += 1) {
    if (t % gap === 0) for (let flower = 0; flower < meadow.flowerCount; flower += 1) if (meadow.stage(flower) === BLOOM) meadow.pollinate(flower);
    meadow.tick();
  }
}

test("the glade is the middle of the meadow, inside the forest edge", () => {
  assert.deepEqual(glade(48), { min: 24 - GLADE_HALF, max: 24 + GLADE_HALF });
  assert.deepEqual(glade(8), { min: 0, max: 8 }, "a meadow smaller than the glade is all glade");
  assert.deepEqual(createMeadow({ size: 16 }).glade, { min: 3, max: 13 });
});

test("2.2 a bloom sets seed and new flowers sprout near it, slowly on its own", () => {
  const meadow = blooming();
  run(meadow, 4 * MINUTE);
  assert.ok(meadow.flowerCount > 4, `unvisited blooms still spread a little (${meadow.flowerCount} flowers)`);
  for (let flower = 4; flower < meadow.flowerCount; flower += 1) {
    const [x, y] = [meadow.flowerX[flower]!, meadow.flowerY[flower]!];
    assert.ok(x >= 3 && x < 13 && y >= 3 && y < 13, `a sprout stays in the glade (${x}, ${y})`);
  }
});

test("2.2 pollinated blooms spread faster than unvisited ones in the same seeded meadow", () => {
  const alone = blooming();
  const visited = blooming();
  run(alone, 4 * MINUTE);
  run(visited, 4 * MINUTE, 2);
  assert.ok(visited.flowerCount >= alone.flowerCount + 4, `${visited.flowerCount} flowers with visits, ${alone.flowerCount} without`);
});

test("2.2 the benefit saturates: more visits help less and less, up to a ceiling", () => {
  assert.equal(pollinationBoost(0), 1, "no visits, the plain rate");
  const boosts = [0, 1, 2, 4, 8, 16, 32, 64].map(pollinationBoost);
  const gains = boosts.slice(1).map((boost, i) => boost - boosts[i]!);
  for (const [i, gain] of gains.entries()) assert.ok(gain > 0 && (i === 0 || gain < gains[i - 1]!), `each doubling helps, less than the last (${gains})`);
  for (const boost of boosts) assert.ok(boost < 1 + POLLINATION_MOST, "never past the ceiling");
  assert.ok(pollinationBoost(1000) > 0.99 * (1 + POLLINATION_MOST), "and it levels off at it");

  // In the meadow: visits every 2 s and every quarter second spread about as fast, far faster than none.
  const count = (every: number): number => {
    const meadow = blooming(5);
    run(meadow, 2 * MINUTE, every);
    return meadow.flowerCount;
  };
  const [some, lots] = [count(2), count(0.25)];
  assert.ok(lots - some <= Math.max(2, some * 0.35), `eight times the visits gives ${lots} flowers against ${some}`);
});

test("2.2 the spread climbs, then plateaus as the glade fills: it never runs away", () => {
  const meadow = blooming(9);
  const counts: number[] = [];
  for (let minute = 0; minute < 40; minute += 1) {
    run(meadow, MINUTE, 1);
    counts.push(meadow.flowerCount);
  }
  assert.ok(counts[9]! > 20, `it climbs (${counts[9]} flowers after ten minutes)`);
  assert.ok(counts[39]! - counts[29]! <= 2, `and has levelled off (${counts[29]} then ${counts[39]})`);
  assert.ok(counts[39]! <= 10 * 10 / (SPROUT_SPACING * SPROUT_SPACING), "never more than the glade has room for");
  for (let a = 0; a < meadow.flowerCount; a += 1) {
    meadow.flowersNear(meadow.flowerX[a]!, meadow.flowerY[a]!, SPROUT_SPACING * 0.99, (b) => {
      if (b !== a && (a >= 4 || b >= 4)) assert.fail(`sprouts ${a} and ${b} stand closer than ${SPROUT_SPACING}`);
    });
  }
});

test("2.2 a sprout only takes on comfortable ground: never in a puddle or on cracked earth", () => {
  const meadow = blooming(11);
  meadow.water.fill(0.95);
  meadow.restWater.fill(0.95);
  run(meadow, 3 * MINUTE, 1);
  assert.equal(meadow.flowerCount, 4, "nothing sprouts in water too wet for flowers");
});

test("2.2 the flowers she plants are sown by her; the ones they seed are not, even after a death reorders the pool", () => {
  const meadow = blooming();
  run(meadow, 4 * MINUTE);
  assert.ok(meadow.flowerCount > 4, "some have sprouted");
  for (let flower = 0; flower < meadow.flowerCount; flower += 1) assert.equal(meadow.flowerSown[flower], flower < 4 ? 1 : 0, `flower ${flower}`);

  // The first of hers wilts to death on cracked ground, and the last sprout takes its place in the pool: it is still not hers.
  const sprouts = meadow.flowerCount - 4;
  const cell = Math.floor(meadow.flowerY[0]!) * meadow.size + Math.floor(meadow.flowerX[0]!);
  meadow.water[cell] = 0.1;
  meadow.cracked[cell] = 1;
  meadow.flowerHealth[0] = 1e-6;
  meadow.tick();
  let sown = 0;
  for (let flower = 0; flower < meadow.flowerCount; flower += 1) sown += meadow.flowerSown[flower]!;
  assert.equal(sown, 3, "three of hers are left");
  assert.equal(meadow.flowerCount - sown, sprouts, "and every sprout, none of them hers");
});
