import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { DIRT_HALF } from "./dirt.ts";
import {
  BLOOM,
  createMeadow,
  DIRT_GROUND,
  GREEN_GROUND,
  FLOWER,
  glade,
  GLADE_HALF,
  pollinationBoost,
  POLLINATION_MOST,
  SEEDLING_SPACING,
  SPREAD_WATER,
  WILD_MOST,
  type Meadow,
} from "./meadow.ts";

const MINUTE = 60 * TICK_HZ;

// A comfortable meadow 16 cells a side, its glade the middle 10, with four flowers grown to bloom in it, its ground
// green and wet enough for them to spread (or as wet as asked). Each meadow here leaves its lush grass unflowered
// (ADR-0039), so every flower is one of these or their seeds'.
function blooming(seed = 3, wet = 0.65, growing = true): Meadow {
  const meadow = createMeadow({ drying: false, flowering: false, growing, seed, size: 16 });
  meadow.switchTo("clear");
  meadow.water.fill(wet);
  meadow.restWater.fill(wet);
  meadow.sun.fill(0.6);
  meadow.ground.fill(1);
  for (const [x, y] of [[6.5, 6.5], [9.5, 6.5], [6.5, 9.5], [9.5, 9.5]] as const) meadow.plant(x, y, FLOWER);
  for (let t = 0; t < 30 * TICK_HZ; t += 1) meadow.tick();
  for (let flower = 0; flower < 4; flower += 1) assert.equal(meadow.stage(flower), BLOOM);
  return meadow;
}

// How many flowers stand in the meadow: hers and their seeds', not what the lush green grows by itself.
function flowers(meadow: Meadow): number {
  let count = 0;
  for (let plant = 0; plant < meadow.flowerCount; plant += 1) count += meadow.flowerKind[plant] === FLOWER ? 1 : 0;
  return count;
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
    assert.ok(Math.min(...[6.5, 9.5].flatMap((fx) => [6.5, 9.5].map((fy) => Math.hypot(x - fx, y - fy)))) < 8, `a sprout comes up near the blooms (${x}, ${y})`);
  }
});

// ADR-0032, Mick (voice.note_4b6c49323dac): "with enough water, the map should just green with flowers and stuff by
// itself." Spreading needs her flowers and enough water both.
test("the forest spreads only with enough water: the same blooms on comfortable but drier ground set no sprout", () => {
  assert.ok(SPREAD_WATER > 0.55 && SPREAD_WATER < 0.8, `enough water is wetter than a dry forest's middle, short of a puddle (${SPREAD_WATER})`);
  const dry = blooming(3, SPREAD_WATER - 0.08);
  run(dry, 6 * MINUTE, 1);
  assert.equal(flowers(dry), 4, "nothing spreads on ground short of enough water, however busy the bees");
  const wet = blooming(3, SPREAD_WATER + 0.05);
  run(wet, 6 * MINUTE, 1);
  assert.ok(flowers(wet) > 8, `the same blooms with water spread (${flowers(wet)} flowers)`);
});

test("and no water, no spread without flowers: wet ground with no bloom sprouts nothing by itself", () => {
  const meadow = createMeadow({ drying: false, flowering: false, seed: 3, size: 16 });
  meadow.water.fill(0.7);
  meadow.restWater.fill(0.7);
  meadow.sun.fill(0.6);
  run(meadow, 6 * MINUTE);
  assert.equal(flowers(meadow), 0);
});

test("a pool is enough water: on dry ground, blooms by one spread and blooms far from it do not", () => {
  const meadow = createMeadow({ drying: false, flowering: false, seed: 4 });
  meadow.water.fill(0.45);
  meadow.restWater.fill(0.45);
  meadow.sun.fill(0.6);
  meadow.ground.fill(1);
  // A pool rained into a hollow by some of the blooms.
  for (let tap = 0; tap < 3; tap += 1) assert.ok(meadow.lower(16.5, 24.5), "a hollow");
  for (let shower = 0; shower < 3; shower += 1) meadow.rain(16.5, 24.5);
  const near = [[18.6, 23], [18.6, 25], [19.6, 24]] as const;
  const far = [[31, 23], [31, 25], [32, 24]] as const;
  for (const [x, y] of [...near, ...far]) meadow.flowerGrowth[meadow.plant(x, y, FLOWER)] = 1;
  run(meadow, 6 * MINUTE, 1);
  let byPool = 0;
  for (let flower = 6; flower < meadow.flowerCount; flower += 1) {
    if (meadow.flowerKind[flower] !== FLOWER) continue;
    const x = meadow.flowerX[flower]!;
    assert.ok(x < 24, `a sprout comes up by the pool, never out by the dry blooms (${x.toFixed(2)}, ${meadow.flowerY[flower]!.toFixed(2)})`);
    byPool += 1;
  }
  assert.ok(byPool >= 2, `the blooms by the pool spread (${byPool} sprouts)`);
});

test("rain kept up is enough water: blooms on dry ground spread once it has rained a while", () => {
  // Only the blooms' seeds come up here: the green grows no long grass or bushes in their room.
  const meadow = blooming(6, 0.5, false);
  run(meadow, 3 * MINUTE, 1);
  assert.equal(flowers(meadow), 4, "dry, none");
  meadow.switchTo("rain");
  run(meadow, MINUTE, 1);
  meadow.switchTo("clear");
  run(meadow, 3 * MINUTE, 1);
  assert.ok(flowers(meadow) > 5, `after the rain they spread (${flowers(meadow)} flowers)`);
});

test("greenery spreads with the flowers: a dirt patch beside her blooms greens where they sprout, given water", () => {
  // A dirt patch in green ground, with blooms round it.
  const patchy = (wet: number): { meadow: Meadow; patch: number[] } => {
    const meadow = createMeadow({ drying: false, flowering: false, seed: 8 });
    meadow.switchTo("clear");
    meadow.water.fill(wet);
    meadow.restWater.fill(wet);
    meadow.sun.fill(0.6);
    meadow.ground.fill(1);
    const [cx, cy] = [24.5, 24.5];
    const patch: number[] = [];
    for (let y = 23; y <= 25; y += 1) for (let x = 23; x <= 25; x += 1) patch.push(y * 48 + x);
    for (const cell of patch) meadow.ground[cell] = DIRT_GROUND;
    for (const [dx, dy] of [[-2.2, -2.2], [2.2, -2.2], [-2.2, 2.2], [2.2, 2.2]] as const) meadow.flowerGrowth[meadow.plant(cx + dx, cy + dy, FLOWER)] = 1;
    return { meadow, patch };
  };
  const mean = (meadow: Meadow, cells: number[]) => cells.reduce((sum, cell) => sum + meadow.ground[cell]!, 0) / cells.length;

  const watered = patchy(0.65);
  const before = mean(watered.meadow, watered.patch);
  run(watered.meadow, 10 * MINUTE, 1);
  assert.ok(mean(watered.meadow, watered.patch) >= GREEN_GROUND, `the patch has greened (${before.toFixed(2)} to ${mean(watered.meadow, watered.patch).toFixed(2)})`);

  const dry = patchy(0.55);
  run(dry.meadow, 10 * MINUTE, 1);
  assert.ok(mean(dry.meadow, dry.patch) <= before + 0.01, `short of enough water it stays as it was (${mean(dry.meadow, dry.patch).toFixed(2)})`);
});

test("the spread saturates over the whole forest: never past WILD_MOST wild flowers, never off the land, and room is left for hers", () => {
  const meadow = createMeadow({ drying: false, flowering: false, seed: 12 });
  meadow.water.fill(0.68);
  meadow.restWater.fill(0.68);
  meadow.sun.fill(0.6);
  meadow.ground.fill(1);
  for (let k = 0; k < 16; k += 1) meadow.flowerGrowth[meadow.plant(6 + (k % 4) * 12, 6 + Math.floor(k / 4) * 12, FLOWER)] = 1;
  const counts: number[] = [];
  for (let minute = 0; minute < 40; minute += 1) {
    run(meadow, MINUTE, 1);
    counts.push(flowers(meadow));
  }
  const wild = () => {
    let count = 0;
    for (let flower = 0; flower < meadow.flowerCount; flower += 1) count += meadow.flowerSown[flower] === 0 && meadow.flowerKind[flower] === FLOWER ? 1 : 0;
    return count;
  };
  assert.ok(wild() <= WILD_MOST, `${wild()} wild flowers`);
  assert.ok(counts[39]! - counts[29]! <= 2, `it has levelled off (${counts[29]} then ${counts[39]})`);
  for (let flower = 0; flower < meadow.flowerCount; flower += 1) {
    const [x, y] = [meadow.flowerX[flower]! - 24, meadow.flowerY[flower]! - 24];
    assert.ok(Math.abs(x) <= DIRT_HALF && Math.abs(y) <= DIRT_HALF, `on the land (${x.toFixed(2)}, ${y.toFixed(2)})`);
  }
  const before = meadow.flowerCount;
  for (const [x, y] of [[24, 24], [10, 30], [30, 10]] as const) assert.ok(meadow.plant(x, y) >= 0, `she can still plant at (${x}, ${y})`);
  assert.equal(meadow.flowerCount, before + 3);
});

test("2.2 pollinated blooms spread faster than unvisited ones in the same seeded meadow", () => {
  // Few flowers fit so small a meadow, so over a few of them.
  let [alone, visited] = [0, 0];
  for (const seed of [3, 4, 5, 6]) {
    const [quiet, busy] = [blooming(seed), blooming(seed)];
    run(quiet, 4 * MINUTE);
    run(busy, 4 * MINUTE, 2);
    alone += flowers(quiet) - 4;
    visited += flowers(busy) - 4;
  }
  assert.ok(visited >= alone * 1.5 && visited >= alone + 6, `${visited} new flowers with visits, ${alone} without`);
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
    return flowers(meadow);
  };
  const [some, lots] = [count(2), count(0.25)];
  assert.ok(lots - some <= Math.max(2, some * 0.35), `eight times the visits gives ${lots} flowers against ${some}`);
});

test("2.2 the spread climbs, then plateaus as the ground fills: it never runs away", () => {
  const meadow = blooming(9);
  const counts: number[] = [];
  for (let minute = 0; minute < 50; minute += 1) {
    run(meadow, MINUTE, 1);
    counts.push(flowers(meadow));
  }
  assert.ok(counts[9]! > 12, `it climbs (${counts[9]} flowers after ten minutes)`);
  assert.ok(counts[49]! - counts[39]! <= (counts[9]! - 4) / 4, `and has levelled off (${counts[9]} at ten minutes, ${counts[39]} then ${counts[49]})`);
  assert.ok(counts[49]! <= (16 * 16) / (SEEDLING_SPACING * SEEDLING_SPACING), "never more than the meadow has room for");
  for (let a = 0; a < meadow.flowerCount; a += 1) {
    meadow.flowersNear(meadow.flowerX[a]!, meadow.flowerY[a]!, SEEDLING_SPACING * 0.99, (b) => {
      if (b !== a && (a >= 4 || b >= 4) && meadow.flowerKind[a] === FLOWER && meadow.flowerKind[b] === FLOWER) assert.fail(`sprouts ${a} and ${b} stand closer than ${SEEDLING_SPACING}`);
    });
  }
});

test("2.2 a sprout only takes on comfortable ground: never in a puddle or on cracked earth", () => {
  const meadow = blooming(11);
  // Too wet all round the flowers, but not where they stand, or they would drown (contract 3.2).
  const dry = new Set(Array.from({ length: 4 }, (_, flower) => Math.floor(meadow.flowerY[flower]!) * meadow.size + Math.floor(meadow.flowerX[flower]!)));
  for (let cell = 0; cell < meadow.water.length; cell += 1) if (!dry.has(cell)) meadow.water[cell] = meadow.restWater[cell] = 0.95;
  run(meadow, 3 * MINUTE, 1);
  assert.equal(flowers(meadow), 4, "nothing sprouts in water too wet for flowers");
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
