import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { BLOOM, BUD, createMeadow, FLOWER, GROWTH_SECONDS, PLANT_KINDS, SEEDLING, SHRUB, TREE, type Meadow, type PlantKind } from "./meadow.ts";

// What she plants (ADR-0032 D3): a tap plants a flower, a shrub or a sapling that grows into a tree, chosen at random,
// never by her, and each grows slowly in sight from its first sprout through its stages to full size.

// A meadow whose every cell suits a plant: water and sun in its comfortable band, its ground green.
function comfortable(seed = 1, maxFlowers = 256): Meadow {
  const meadow = createMeadow({ seed, size: 24, maxFlowers });
  meadow.ground.fill(1);
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  return meadow;
}

// The kinds of the first n plants she plants, a cell apart, in a fresh meadow from this seed.
function planted(seed: number, n: number): PlantKind[] {
  const meadow = comfortable(seed, n);
  return Array.from({ length: n }, (_, k) => meadow.flowerKind[meadow.plant(1.5 + (k % 20), 1.5 + Math.floor(k / 20))]! as PlantKind);
}

test("ADR-0032 D3 what she plants is chosen at random: flowers, shrubs and saplings, about a third each", () => {
  const kinds = planted(4, 240);
  for (const kind of PLANT_KINDS) {
    const share = kinds.filter((each) => each === kind).length / kinds.length;
    assert.ok(share > 0.22 && share < 0.45, `kind ${kind} is about a third of what she plants (${share.toFixed(2)})`);
  }
  // Random, not a cycle she could learn or a run of the same: somewhere in twenty taps the same kind comes twice running.
  assert.ok(kinds.slice(0, 20).some((kind, k) => k > 0 && kind === kinds[k - 1]), "not a fixed turn-about");
  assert.ok(new Set(kinds.slice(0, 6)).size > 1, "and not one kind over and over");
});

test("ADR-0032 D3 the random choice is the meadow's own, from its seed: the same seed plants the same, starting over too", () => {
  assert.deepEqual(planted(9, 30), planted(9, 30), "the same seed, the same plants");
  assert.notDeepEqual(planted(9, 30), planted(10, 30), "another seed, other plants");
  const meadow = comfortable(9, 30);
  const first = Array.from({ length: 10 }, (_, k) => meadow.flowerKind[meadow.plant(1.5 + k, 1.5)]);
  meadow.reset(9);
  const again = Array.from({ length: 10 }, (_, k) => meadow.flowerKind[meadow.plant(1.5 + k, 1.5)]);
  assert.deepEqual(again, first, "starting over from the seed plants the same again");
  // Choosing the kind draws on a stream of its own, so planting never shifts where the meadow's own seed falls.
  const a = comfortable(9);
  const b = comfortable(9);
  a.plant(3.5, 3.5);
  b.plant(3.5, 3.5);
  b.plant(20.5, 20.5);
  b.flowerHealth[1] = 0;
  b.tick();
  for (const meadow of [a, b]) for (let t = 0; t < 60 * TICK_HZ; t += 1) meadow.tick();
  assert.deepEqual(Array.from(b.water), Array.from(a.water));
});

test("ADR-0032 D3 what a flower seeds itself is always a flower", () => {
  const meadow = comfortable(2);
  // Wet enough for its seed to take.
  meadow.water.fill(0.65);
  meadow.restWater.fill(0.65);
  const bloom = meadow.plant(12.5, 12.5, FLOWER);
  meadow.flowerGrowth[bloom] = 1;
  for (let t = 0; t < 10 * 60 * TICK_HZ && meadow.flowerCount < 6; t += 1) {
    meadow.pollinate(bloom);
    meadow.tick();
  }
  assert.ok(meadow.flowerCount >= 6, `a bloom seeds the glade (${meadow.flowerCount})`);
  for (let flower = 1; flower < meadow.flowerCount; flower += 1) {
    assert.equal(meadow.flowerSown[flower], 0);
    assert.equal(meadow.flowerKind[flower], FLOWER, "what a flower seeds is a flower");
  }
});

test("ADR-0032 D3 each kind grows slowly in sight, from first sprout through its stages to full size, a tree slowest", () => {
  const meadow = comfortable(3);
  const plants = PLANT_KINDS.map((kind, k) => meadow.plant(6.5 + 5 * k, 12.5, kind));
  assert.deepEqual(plants.map((plant) => meadow.flowerKind[plant]), [FLOWER, SHRUB, TREE]);
  assert.deepEqual(plants.map((plant) => meadow.stage(plant)), [SEEDLING, SEEDLING, SEEDLING], "each starts as its first sprout");
  const reached = plants.map(() => [0, Infinity, Infinity]);
  const growth = plants.map(() => [] as number[]);
  for (let t = 1; t <= 3 * 60 * TICK_HZ; t += 1) {
    meadow.tick();
    plants.forEach((plant, k) => {
      const stage = meadow.stage(plant);
      reached[k]![stage] = Math.min(reached[k]![stage]!, t / TICK_HZ);
      if (t % TICK_HZ === 0) growth[k]!.push(meadow.flowerGrowth[plant]!);
    });
  }
  plants.forEach((plant, k) => {
    const [, bud, bloom] = reached[k]!;
    assert.equal(meadow.stage(plant), BLOOM, `kind ${k} reaches full size`);
    assert.ok(bud! < bloom!, `kind ${k} goes through its middle stage on the way (${bud}s, then ${bloom}s)`);
    assert.ok(Math.abs(bloom! - GROWTH_SECONDS[PLANT_KINDS[k]!]) < 1.5, `kind ${k} is full grown in about ${GROWTH_SECONDS[PLANT_KINDS[k]!]}s (${bloom}s)`);
    const steps = growth[k]!.map((g, s) => g - (growth[k]![s - 1] ?? 0));
    assert.ok(steps.every((step) => step >= 0), "it never shrinks");
    assert.ok(Math.max(...steps) < 0.05, "and grows a little each second, never all at once");
  });
  const [flower, shrub, tree] = reached.map(([, , bloom]) => bloom!);
  assert.ok(flower! >= 20 && flower! < shrub! && shrub! < tree!, `slowly, in sight: a flower in ${flower}s, a shrub in ${shrub}s, a tree in ${tree}s`);
  assert.ok(tree! <= 120, "yet a tree is full grown while she is still playing");
  assert.equal(reached[0]![BUD]! < reached[2]![BUD]!, true);
});

test("ADR-0032 D3 only a flower in bloom sets seed: a grown shrub or tree never spreads by itself", () => {
  for (const kind of [SHRUB, TREE] as const) {
    const meadow = comfortable(5);
    const plant = meadow.plant(12.5, 12.5, kind);
    meadow.flowerGrowth[plant] = 1;
    for (let t = 0; t < 5 * 60 * TICK_HZ; t += 1) {
      meadow.pollinate(plant);
      meadow.tick();
    }
    assert.equal(meadow.stage(plant), BLOOM, "it stands full grown");
    assert.equal(meadow.flowerCount, 1, `kind ${kind} sets no seed`);
  }
});
