import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { BLOOM, createMeadow, FLOWER, PLANT_SPREAD, SHRUB, TREE, type Meadow, type PlantKind } from "./meadow.ts";
import { waterDistance } from "./water.ts";

// Placement (Mick's voice note, 2026-12-17: "flowers sometimes growing in the middle of other items"): everything in
// the meadow has a footprint, a disc round where it stands, and nothing is placed or grows inside another's: not a
// plant she plants, not a flower spread from another's seed, not a pond or river she makes. Where her tap lands on
// something, the plant goes to the nearest free ground.

function comfortable(seed = 1): Meadow {
  const meadow = createMeadow({ seed });
  meadow.ground.fill(1);
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  return meadow;
}

// A rock, a log and a fern by the glade, as the forest's still things stand.
const STILL = [
  { x: 22, y: 22, radius: 0.5 },
  { x: 25.5, y: 21, radius: 0.55 },
  { x: 21, y: 26, radius: 0.35, solid: false },
];

// Every overlap of one footprint with another in the meadow, written out.
function overlaps(meadow: Meadow): string[] {
  const things = [
    ...meadow.still.map((thing, k) => ({ what: `still thing ${k}`, ...thing })),
    ...Array.from({ length: meadow.flowerCount }, (_, k) => ({
      what: `plant ${k} (kind ${meadow.flowerKind[k]})`,
      x: meadow.flowerX[k]!,
      y: meadow.flowerY[k]!,
      radius: PLANT_SPREAD[meadow.flowerKind[k] as PlantKind],
    })),
  ];
  const problems: string[] = [];
  things.forEach((a, i) => {
    const wet = meadow.holes.length === 0 ? Infinity : waterDistance(meadow.holes, a.x, a.y);
    if (i >= meadow.still.length && wet < a.radius - 1e-4) problems.push(`${a.what} at (${a.x.toFixed(2)}, ${a.y.toFixed(2)}) is in the water`);
    for (const b of things.slice(i + 1)) {
      const apart = Math.hypot(a.x - b.x, a.y - b.y);
      if (apart < a.radius + b.radius - 1e-4) problems.push(`${a.what} and ${b.what} overlap (${apart.toFixed(2)} apart)`);
    }
  });
  return problems;
}

test("every plant has a footprint: a tap on a still thing plants on the nearest free ground beside it", () => {
  const meadow = comfortable();
  meadow.standStill(STILL);
  const plant = meadow.plant(22, 22, SHRUB);
  assert.ok(plant >= 0, "the seed still goes in");
  const apart = Math.hypot(meadow.flowerX[plant]! - 22, meadow.flowerY[plant]! - 22);
  assert.ok(apart >= 0.5 + PLANT_SPREAD[SHRUB] - 1e-4, `clear of the rock (${apart.toFixed(2)} from it)`);
  assert.ok(apart < 0.5 + PLANT_SPREAD[SHRUB] + 0.4, `and close beside it, the nearest free ground (${apart.toFixed(2)})`);
  assert.deepEqual(overlaps(meadow), []);
});

test("a tap on free ground plants just where it lands", () => {
  const meadow = comfortable();
  meadow.standStill(STILL);
  const plant = meadow.plant(30.3, 30.7, TREE);
  assert.equal(meadow.flowerX[plant], Math.fround(30.3));
  assert.equal(meadow.flowerY[plant], Math.fround(30.7));
});

test("a sapling's footprint is the tree it grows into: nothing goes in so close that the tree would grow over it", () => {
  const meadow = comfortable();
  const tree = meadow.plant(24, 24, TREE);
  const flower = meadow.plant(24.6, 24, FLOWER);
  const apart = Math.hypot(meadow.flowerX[flower]! - meadow.flowerX[tree]!, meadow.flowerY[flower]! - meadow.flowerY[tree]!);
  assert.ok(apart >= PLANT_SPREAD[TREE] + PLANT_SPREAD[FLOWER] - 1e-4, `the flower went in clear of the full-grown tree (${apart.toFixed(2)})`);
});

test("among her plants there is still room for a tree beside them, and none right on one of them", () => {
  const meadow = comfortable(5);
  for (let k = 0; k < 12; k += 1) meadow.plant(14 + (k % 4) * 3, 14 + Math.floor(k / 4) * 3);
  const spot = meadow.room(14, 14, PLANT_SPREAD[TREE]);
  assert.ok(spot !== undefined && meadow.fits(spot.x, spot.y, PLANT_SPREAD[TREE]), "room for a tree beside the plants");
  assert.equal(meadow.fits(14, 14, PLANT_SPREAD[FLOWER]), false, "and none right on one of them");
});

test("a plant never goes in on open water: it goes to the shore", () => {
  const meadow = comfortable();
  assert.ok(meadow.digHole(24, 24));
  meadow.rain(24, 24);
  const plant = meadow.plant(24.5, 24.5, SHRUB);
  assert.ok(plant >= 0);
  assert.ok(waterDistance(meadow.allWater, meadow.flowerX[plant]!, meadow.flowerY[plant]!) >= PLANT_SPREAD[SHRUB] - 1e-4, "on dry ground by the water");
  assert.deepEqual(overlaps(meadow), []);
});

test("water keeps clear of a tree's and a still thing's whole footprint, not just where it stands", () => {
  const meadow = comfortable();
  meadow.standStill([{ x: 20, y: 24, radius: 0.9 }]);
  meadow.plant(28, 24, TREE);
  assert.ok(meadow.digHole(24, 24));
  assert.ok(meadow.digHole(25.2, 24), "a hole dug from it");
  assert.equal(meadow.digHole(27.5, 24), false, "none under the tree's footprint");
  assert.equal(meadow.digHole(20.5, 24), false, "nor the still thing's");
  assert.deepEqual(overlaps(meadow), []);
});

test("a busy forest: tap after tap all over it, on its still things, its plants and its water, and minutes of spreading, and nothing stands inside anything", () => {
  const meadow = comfortable(3);
  meadow.standStill(STILL);
  let random = 7;
  const next = () => ((random = (random * 16807) % 2147483647) / 2147483647);
  for (let k = 0; k < 6; k += 1) meadow.digHole(17 + next() * 14, 17 + next() * 14);
  for (let tap = 0; tap < 50; tap += 1) {
    meadow.plant(18 + next() * 12, 18 + next() * 12);
    if (tap % 20 === 0) meadow.digHole(18 + next() * 12, 18 + next() * 12);
  }
  // Every flower in bloom, so they spread by themselves over the glade.
  for (let flower = 0; flower < meadow.flowerCount; flower += 1) meadow.flowerGrowth[flower] = 1;
  const before = meadow.flowerCount;
  for (let t = 0; t < 4 * 60 * TICK_HZ; t += 1) {
    for (let flower = 0; flower < meadow.flowerCount; flower += 1) if (meadow.stage(flower) === BLOOM) meadow.pollinate(flower);
    meadow.tick();
  }
  assert.ok(meadow.flowerCount > before, `flowers spread (${before} to ${meadow.flowerCount})`);
  assert.ok(meadow.holes.length >= 3, "there are holes among it");
  assert.deepEqual(overlaps(meadow), []);
});
