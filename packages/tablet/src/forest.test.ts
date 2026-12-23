import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { COLLAPSE_AFTER, STEADY_ABOVE } from "@little-forest/meadow/health";
import { createMeadow, FLOWER, FOREST_SIZE } from "@little-forest/meadow/meadow";

import { createForest, type Forest } from "./forest.ts";

const SECOND = TICK_HZ;
const MINUTE = 60 * TICK_HZ;

// She greens the glade, plants eight flowers in it and, unless there is to be no water at all, digs a water hole in it
// for the rabbits to drink at, and makes it rain on it.
function keep(forest: Forest, watered = true): void {
  const { min, max } = forest.meadow.glade;
  for (let y = min + 1; y < max; y += 2.5) for (let x = min + 1; x < max; x += 2.5) forest.meadow.green(x, y);
  for (let k = 0; k < 8; k += 1) forest.meadow.plant(min + 2 + (k % 4) * 2, min + 2 + Math.floor(k / 4) * 3, FLOWER);
  if (watered && forest.meadow.lower(min + 3.5, max - 2.5) && forest.meadow.lower(min + 3.5, max - 2.5)) forest.meadow.rain(min + 3.5, max - 2.5);
}

// A forest she has kept so, grown three minutes: bees and rabbits have come (with no water hole, and without the land's own
// stream and pools either, the rabbits came and went again, thirsty).
function settled(seed: number, watered = true): Forest {
  const forest = createForest(seed, { landWater: watered });
  keep(forest, watered);
  for (let tick = 0; tick < 3 * MINUTE; tick += 1) forest.tick();
  return forest;
}

function run(forest: Forest, ticks: number, watch: (tick: number) => void = () => {}): void {
  for (let tick = 0; tick < ticks; tick += 1) {
    forest.tick();
    watch(tick);
  }
}

for (const seed of [1, 2, 7]) {
  test(`4.1 a balanced seeded run she keeps reads stable throughout (seed ${seed})`, () => {
    const forest = createForest(seed);
    keep(forest);
    const middle = (forest.meadow.glade.min + forest.meadow.glade.max) / 2;
    // She keeps it: a spell of rain on it every couple of minutes, so its ground stays green (ADR-0032).
    run(forest, 15 * MINUTE, (tick) => {
      if (tick % (2 * MINUTE) === 0) forest.meadow.rainNear(middle, middle);
      assert.equal(forest.health.wobbling, false, `wobbling at ${tick / SECOND} s (${forest.health.health})`);
    });
    assert.ok(forest.bees.count > 0 && forest.rabbits.count > 0, "bees and rabbits came");
    assert.ok(forest.health.health > STEADY_ABOVE + 0.2, `and it reads well (${forest.health.health})`);
  });

  test(`4.1 an overgrazed run reads wobbling, and stays so while the rabbits are too many for the grass (seed ${seed})`, () => {
    const forest = settled(seed);
    assert.equal(forest.health.wobbling, false);
    const rabbits = forest.rabbits.count;
    assert.ok(rabbits > 0, "rabbits came");
    // Rabbits come too slowly to overgraze a glade she keeps green and watered (ADR-0038 D4), so its grass fails under
    // them: the sun goes, as deep shade would, and the few rabbits there are too many for what grass is left; they eat
    // it down to dirt, go hungry and wander off.
    forest.meadow.sun.fill(0);
    let wobbledAt = -1;
    run(forest, 3 * MINUTE, (tick) => {
      if (forest.health.wobbling && wobbledAt < 0) wobbledAt = tick;
    });
    assert.ok(wobbledAt > 5 * SECOND && wobbledAt < MINUTE, `it wobbles within the minute (${wobbledAt / SECOND} s)`);
    // The green she made grows back as the rabbits thin out, so by the end it may be steadying, never yet steady.
    assert.ok(forest.health.wobbling || forest.health.health < STEADY_ABOVE, `still wobbling (${forest.health.health})`);
    assert.ok(forest.rabbits.count < rabbits, "rabbits left");
    assert.equal(forest.health.collapsed, false, "grazed thin is not collapsed");
  });

  test(`4.1 4.2 a drought run reads wobbling within seconds, and collapses only after the meadow has stayed bare and empty (seed ${seed})`, () => {
    const forest = settled(seed, false);
    forest.meadow.water.fill(0);
    forest.meadow.restWater.fill(0);
    let wobbledAt = -1;
    let emptySince = -1;
    let collapsedAt = -1;
    run(forest, 4 * MINUTE, (tick) => {
      if (forest.health.wobbling && wobbledAt < 0) wobbledAt = tick;
      const reading = forest.health.reading!;
      const bare = reading.lushness < 0.25 && reading.flowers === reading.harmed && forest.bees.count + forest.rabbits.count === 0;
      if (!bare) emptySince = -1;
      else if (emptySince < 0) emptySince = tick;
      if (forest.health.collapsed && collapsedAt < 0) {
        collapsedAt = tick;
        assert.ok(emptySince >= 0 && tick - emptySince + 1 >= COLLAPSE_AFTER * SECOND, `collapsed after ${(tick - emptySince) / SECOND} s bare and empty`);
      }
    });
    assert.ok(wobbledAt > 0 && wobbledAt < 30 * SECOND, `it wobbles within seconds (${wobbledAt / SECOND} s)`);
    assert.ok(collapsedAt > wobbledAt + 30 * SECOND, `and collapses long after (${collapsedAt / SECOND} s)`);
    assert.equal(forest.health.dusk, 1, "dusk has fallen");
  });
}

test("4.2 a dry spell she mends is not a collapse: the forest wobbles, then steadies", () => {
  const forest = settled(7, false);
  // The ground dries for a while but its water comes back by itself.
  forest.meadow.water.fill(0.1);
  let wobbled = false;
  run(forest, 4 * MINUTE, () => (wobbled ||= forest.health.wobbling));
  assert.ok(wobbled);
  assert.equal(forest.health.wobbling, false, `steady again (${forest.health.health})`);
  assert.equal(forest.health.collapsed, false);
});

test("4.2 starting over gives a fresh meadow from the next seed: nothing she planted, no animals, calm", () => {
  const forest = settled(5, false);
  forest.meadow.water.fill(0);
  forest.meadow.restWater.fill(0);
  run(forest, 4 * MINUTE);
  assert.equal(forest.health.collapsed, true);
  forest.restart();
  const fresh = createMeadow({ seed: 6, size: FOREST_SIZE, landWater: false });
  assert.equal(forest.seed, 6);
  assert.equal(forest.meadow.flowerCount, 0);
  assert.equal(forest.bees.count, 0);
  assert.equal(forest.rabbits.count, 0);
  assert.deepEqual(forest.meadow.grass, fresh.grass);
  assert.deepEqual(forest.meadow.water, fresh.water);
  assert.deepEqual(forest.meadow.cracked, fresh.cracked);
  assert.equal(forest.health.collapsed, false);
  assert.equal(forest.health.dusk, 0);
  assert.equal(forest.health.wobbling, false);
  // And it lives as a fresh forest does: no rabbit till she plants, and then they come again.
  run(forest, 2 * MINUTE);
  assert.equal(forest.rabbits.count, 0, "none at the start");
  keep(forest);
  run(forest, 2 * MINUTE);
  assert.ok(forest.rabbits.count > 0, "rabbits come again");
  assert.equal(forest.health.wobbling, false);
});

test("ADR-0040 D5 she walks the forest's bigger map, and starting over opens another with her back in its middle", () => {
  const forest = createForest(5);
  const { meadow } = forest;
  assert.equal(meadow.size, FOREST_SIZE);
  const middle = FOREST_SIZE / 2;
  for (let step = 0; step <= 120; step += 1) meadow.follow(middle + step / 2, middle);
  assert.equal(meadow.focus.x, middle + 60);
  run(forest, 5 * SECOND);
  forest.restart();
  assert.deepEqual([meadow.focus.x, meadow.focus.y], [middle, middle]);
  const fresh = createMeadow({ seed: 6, size: FOREST_SIZE });
  assert.deepEqual(meadow.height, fresh.height, "nothing left of the last forest's land");
});
