import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { BLOOM, BUD, createMeadow, FLOWER, GROWTH_SECONDS, SEEDLING, SHRUB, TREE, type Meadow } from "./meadow.ts";

const KINDS = [FLOWER, SHRUB, TREE] as const;

// What grows (ADR-0032 D3, ADR-0038 D3, ADR-0039): no tap plants anything; flowers open by themselves in lush grass,
// and shrubs and saplings that grow into trees come up by themselves from lush green; each grows slowly in sight from
// its first sprout through its stages to full size. A test sows what it watches with plant().

// A meadow whose every cell suits a plant: water and sun in its comfortable band, its ground green. Its lush grass
// is left unflowered, so every flower is one sown here or its seeds'.
function comfortable(seed = 1, maxFlowers = 256, drying = true): Meadow {
  const meadow = createMeadow({ drying, seed, size: 24, maxFlowers, landWater: false, flowering: false });
  meadow.ground.fill(1);
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  return meadow;
}

test("what plant() sows, unless told another kind, is a flower", () => {
  const meadow = comfortable(4);
  for (let k = 0; k < 20; k += 1) assert.equal(meadow.flowerKind[meadow.plant(1.5 + k, 1.5)], FLOWER);
});

test("ADR-0032 D3 planting never shifts where the meadow's own seed falls", () => {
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
  // Wet enough for its seed to take, and staying so.
  const meadow = comfortable(2, 256, false);
  meadow.water.fill(0.65);
  meadow.restWater.fill(0.65);
  const bloom = meadow.plant(12.5, 12.5, FLOWER);
  meadow.flowerGrowth[bloom] = 1;
  const wild = () => Array.from(meadow.flowerKind.slice(1, meadow.flowerCount)).filter((kind, k) => kind === FLOWER && meadow.flowerSown[k + 1] === 0).length;
  for (let t = 0; t < 10 * 60 * TICK_HZ && wild() < 5; t += 1) {
    meadow.pollinate(bloom);
    meadow.tick();
  }
  // Its seeds are flowers; what else comes up by itself on lush green (long grass, shrubs, trees) is the ground's own.
  assert.ok(wild() >= 5, `a bloom seeds the glade with flowers (${wild()})`);
});

test("ADR-0032 D3 each kind grows slowly in sight, from first sprout through its stages to full size, a tree slowest", () => {
  const meadow = comfortable(3);
  const plants = KINDS.map((kind, k) => meadow.plant(6.5 + 5 * k, 12.5, kind));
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
    assert.ok(Math.abs(bloom! - GROWTH_SECONDS[KINDS[k]!]) < 1.5, `kind ${k} is full grown in about ${GROWTH_SECONDS[KINDS[k]!]}s (${bloom}s)`);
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
    let flowers = 0;
    for (let other = 0; other < meadow.flowerCount; other += 1) flowers += meadow.flowerKind[other] === FLOWER ? 1 : 0;
    assert.equal(flowers, 0, `kind ${kind} sets no seed`);
  }
});
