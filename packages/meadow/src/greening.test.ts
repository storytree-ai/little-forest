import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { DIRT_HALF } from "./dirt.ts";
import {
  createMeadow,
  DIRT_GROUND,
  FLOWER,
  GRASS_FLOOR,
  GREEN_GROUND,
  GROUND_WET,
  LONG_GRASS,
  LUSH_AFTER,
  SHRUB,
  TREE,
  TREE_AFTER,
  type Meadow,
} from "./meadow.ts";

// Grow green from dirt (ADR-0038 D3): the forest opens mostly dirt, her green makes grass, grass spreads from grass
// where there is water, and lush green grows plants by itself, long grass and small bushes first, a tree last and
// rarely.

const MINUTE = 60 * TICK_HZ;

function run(meadow: Meadow, ticks: number): void {
  for (let t = 0; t < ticks; t += 1) meadow.tick();
}

// A meadow all dirt, its every cell resting at this water in good sun.
function dirt(water: number, size = 24, seed = 1): Meadow {
  const meadow = createMeadow({ seed, size, landWater: false });
  meadow.water.fill(water);
  meadow.restWater.fill(water);
  meadow.sun.fill(0.6);
  meadow.ground.fill(DIRT_GROUND);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  return meadow;
}

const greened = (meadow: Meadow): number => meadow.ground.filter((ground) => ground >= GREEN_GROUND).length;
const plants = (meadow: Meadow, kind: number): number => {
  let n = 0;
  for (let plant = 0; plant < meadow.flowerCount; plant += 1) n += meadow.flowerKind[plant] === kind ? 1 : 0;
  return n;
};

test("ADR-0038 D3 a fresh forest opens mostly dirt, with a little green", () => {
  const meadow = createMeadow({ seed: 7 });
  const half = meadow.size / 2;
  let [land, brown, green] = [0, 0, 0];
  for (let y = 0; y < meadow.size; y += 1) {
    for (let x = 0; x < meadow.size; x += 1) {
      if (Math.abs(x + 0.5 - half) > DIRT_HALF || Math.abs(y + 0.5 - half) > DIRT_HALF) continue;
      const ground = meadow.ground[y * meadow.size + x]!;
      land += 1;
      if (ground <= DIRT_GROUND + 0.02) brown += 1;
      if (ground >= GREEN_GROUND) green += 1;
    }
  }
  assert.ok(brown > 0.6 * land, `most of the land is dirt (${brown} of ${land})`);
  assert.ok(green > 0.05 * land && green < 0.35 * land, `a little of it is green (${green} of ${land})`);
  assert.equal(meadow.flowerCount, 0, "and nothing grows in it yet");
});

test("ADR-0038 D3 her green makes grass and plants nothing", () => {
  const meadow = dirt(0.55);
  meadow.green(12.5, 12.5);
  const middle = 12 * 24 + 12;
  assert.equal(meadow.ground[middle], 1);
  assert.ok(meadow.grass[middle]! > 0.8, "lush grass at once");
  assert.equal(meadow.flowerCount, 0, "no plant");
});

test("ADR-0038 D3 grass spreads from grass where there is water, the more grass the faster; without water it does not", () => {
  const wet = dirt(GROUND_WET + 0.1);
  wet.green(12.5, 12.5);
  const start = greened(wet);
  run(wet, MINUTE);
  const one = greened(wet);
  run(wet, MINUTE);
  const two = greened(wet);
  assert.ok(one > start, `a minute on wet ground and the green has spread (${start} to ${one} cells)`);
  assert.ok(two - one > one - start, `the more grass, the faster it spreads (${one - start}, then ${two - one} more)`);
  assert.ok(two < 24 * 24, "yet not all at once");

  const middling = dirt((GROUND_WET + 0.5) / 2);
  middling.green(12.5, 12.5);
  const held = greened(middling);
  run(middling, 3 * MINUTE);
  assert.equal(greened(middling), held, "without water near, the green holds but does not spread");

  // Wet dirt with no green beside it stays dirt: grass spreads from grass.
  const bare = dirt(GROUND_WET + 0.1);
  run(bare, 3 * MINUTE);
  assert.equal(greened(bare), 0, "wet dirt alone does not green");
});

test("ADR-0038 D3 rain is water for the green to spread by", () => {
  const rained = dirt(0.55);
  const dry = dirt(0.55);
  for (const meadow of [rained, dry]) meadow.green(12.5, 12.5);
  for (let spell = 0; spell < 30; spell += 1) {
    if (rained.weather === "clear") rained.startWeather("rain");
    run(rained, 8 * TICK_HZ);
  }
  run(dry, 4 * MINUTE);
  assert.ok(greened(rained) > greened(dry) + 10, `rain kept up spreads the green (${greened(rained)} against ${greened(dry)} cells)`);
});

test("ADR-0038 D3 lush green grows long grass and small bushes by itself, and a tree only after much longer, rarely", () => {
  const meadow = dirt(0.6, 24, 5);
  meadow.ground.fill(1);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  run(meadow, LUSH_AFTER * TICK_HZ - 10);
  assert.equal(meadow.flowerCount, 0, "fresh green grows nothing at once");
  run(meadow, 2 * MINUTE);
  const early = { grass: plants(meadow, LONG_GRASS), shrubs: plants(meadow, SHRUB), trees: plants(meadow, TREE) };
  assert.ok(early.grass > 0 && early.shrubs > 0, `long grass and small bushes come up (${early.grass} and ${early.shrubs})`);
  assert.equal(early.trees, 0, "but no tree yet");
  assert.equal(plants(meadow, FLOWER), 0, "and no flower: flowers are hers to plant");
  for (let plant = 0; plant < meadow.flowerCount; plant += 1) assert.equal(meadow.flowerSown[plant], 0, "they are the forest's own, not hers");
  run(meadow, TREE_AFTER * TICK_HZ + 6 * MINUTE);
  const trees = plants(meadow, TREE);
  assert.ok(trees > 0, "after much longer, a tree");
  assert.ok(trees * 4 < plants(meadow, LONG_GRASS) + plants(meadow, SHRUB), `trees are rare (${trees} among ${meadow.flowerCount})`);
  assert.ok(meadow.flowerCount < 24 * 24 / 3, `the green is populated, not crowded (${meadow.flowerCount} plants)`);

  const bare = dirt(0.6, 24, 5);
  run(bare, 5 * MINUTE);
  assert.equal(bare.flowerCount, 0, "dirt grows nothing by itself");
});

test("ADR-0038 D3 a flower goes in only on green ground: on dirt, nothing", () => {
  const meadow = dirt(0.55);
  assert.equal(meadow.plantFlower(6.5, 6.5), -1, "nothing on dirt");
  assert.equal(meadow.flowerCount, 0);
  meadow.green(12.5, 12.5);
  const flower = meadow.plantFlower(12.5, 12.5);
  assert.ok(flower >= 0, "a flower on green");
  assert.equal(meadow.flowerKind[flower], FLOWER);
  assert.equal(meadow.flowerSown[flower], 1);
});

test("ADR-0038 D4 grass eaten goes back to dirt: eaten to its floor a cell is brown, half eaten half browned", () => {
  const meadow = dirt(0.55);
  meadow.ground.fill(1);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  const [whole, half, left] = [5 * 24 + 5, 5 * 24 + 8, 5 * 24 + 11];
  meadow.graze(5.5, 5.5, 5);
  assert.equal(meadow.grass[whole], GRASS_FLOOR, "never below the floor");
  assert.ok(meadow.ground[whole]! <= DIRT_GROUND + 0.05, `eaten to its floor, it is dirt (${meadow.ground[whole]!.toFixed(2)})`);
  meadow.graze(8.5, 5.5, (meadow.grass[half]! - GRASS_FLOOR) / 2);
  assert.ok(Math.abs(meadow.ground[half]! - 0.5) < 0.05, `half eaten, half browned (${meadow.ground[half]!.toFixed(2)})`);
  assert.equal(meadow.ground[left], 1, "the ground beside it uneaten");
  // Left as it is, a dirt cell holds no more than dirt's grass; with water it greens back from the green round it.
  run(meadow, MINUTE);
  assert.ok(meadow.ground[whole]! < GREEN_GROUND && meadow.grass[whole]! < 0.3, "dry, it stays dirt");
  meadow.water.fill(0.85);
  meadow.restWater.fill(0.85);
  run(meadow, MINUTE);
  assert.ok(meadow.ground[whole]! >= GREEN_GROUND, `watered, grass spreads back over it (${meadow.ground[whole]!.toFixed(2)})`);
});

test("ADR-0038 D4 the meadow counts her greenings since it started, the forest's own start not among them", () => {
  const meadow = createMeadow({ seed: 3 });
  assert.equal(meadow.greened, 0);
  meadow.green(10, 10);
  meadow.green(30, 30);
  assert.equal(meadow.greened, 2);
  meadow.reset(4);
  assert.equal(meadow.greened, 0, "a start-over starts the count again");
});
