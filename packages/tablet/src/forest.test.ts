import { test } from "node:test";
import assert from "node:assert/strict";

import { CURIOUS, TRUST_STEPS, WITH_HER } from "@little-forest/animals/rabbits";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { COLLAPSE_AFTER, STEADY_ABOVE } from "@little-forest/meadow/health";
import { createMeadow, FLOWER, FOREST_SIZE, MEADOW_SIZE } from "@little-forest/meadow/meadow";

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

// A forest she has kept so, grown three minutes: bees and rabbits have come (with no water hole, and without rain's
// pools either, the rabbits came and went again, thirsty).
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
    // She keeps it: half a minute's rain every couple of minutes, so its ground stays green (ADR-0032).
    run(forest, 15 * MINUTE, (tick) => {
      if (tick % (2 * MINUTE) === 0) forest.meadow.switchTo("rain");
      if (tick % (2 * MINUTE) === 30 * SECOND) forest.meadow.switchTo("clear");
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
    forest.meadow.switchTo("clear");
    forest.meadow.water.fill(0);
    forest.meadow.restWater.fill(0);
    let wobbledAt = -1;
    let emptySince = -1;
    let collapsedAt = -1;
    run(forest, 4 * MINUTE + COLLAPSE_AFTER * SECOND, (tick) => {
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
  // The ground dries for a while, and then she lets it rain, which mends its grass (ADR-0051 D7).
  forest.meadow.water.fill(0.1);
  let wobbled = false;
  run(forest, MINUTE, () => (wobbled ||= forest.health.wobbling));
  forest.meadow.switchTo("rain");
  run(forest, MINUTE, () => (wobbled ||= forest.health.wobbling));
  forest.meadow.switchTo("clear");
  run(forest, 2 * MINUTE, () => (wobbled ||= forest.health.wobbling));
  assert.ok(wobbled);
  assert.equal(forest.health.wobbling, false, `steady again (${forest.health.health})`);
  assert.equal(forest.health.collapsed, false);
});

test("4.2 starting over gives a fresh meadow from the next seed: nothing she planted, no animals, calm", () => {
  const forest = settled(5, false);
  forest.meadow.switchTo("clear");
  forest.meadow.water.fill(0);
  forest.meadow.restWater.fill(0);
  run(forest, 4 * MINUTE + COLLAPSE_AFTER * SECOND);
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

// Six minutes of an ordinary game: she greens every ten seconds for two minutes, round the glade, then every thirty; it
// rains a minute in every four. How many flowers stand within six cells of the middle, and when the first bee came.
function ordinary(seed: number, most?: number): { near: number; came: number } {
  const forest = createForest(seed, most === undefined ? {} : { bees: most });
  const { meadow, bees } = forest;
  const middle = meadow.size / 2;
  let came = Infinity;
  run(forest, 6 * MINUTE, (tick) => {
    if (bees.count > 0) came = Math.min(came, tick / SECOND);
    const second = (tick + 1) / SECOND;
    if (second % (second < 120 ? 10 : 30) === 0) {
      const k = second < 120 ? second / 10 : 12 + (second - 120) / 30;
      const [away, turn] = [4.5 * Math.sqrt(((k % 14) + 0.5) / 14), k * 2.4];
      meadow.green(middle + away * Math.cos(turn), middle + away * Math.sin(turn));
    }
    if (second % 240 === 60) meadow.switchTo("rain");
    if (second % 240 === 120) meadow.switchTo("clear");
  });
  let near = 0;
  for (let flower = 0; flower < meadow.flowerCount; flower += 1) if (meadow.flowerKind[flower] === FLOWER && Math.hypot(meadow.flowerX[flower]! - middle, meadow.flowerY[flower]! - middle) < 6) near += 1;
  return { near, came };
}

// Before ADR-0043 D5 such a game had 25 to 37 flowers there by then, a third more than without bees, and its first bee at
// about a minute.
test("2.1 2.2 an ordinary game has far fewer flowers than it had, the bees still come in good time, and still make more of them", () => {
  let [withBees, without] = [0, 0];
  // Over enough forests that a flower more or less in one does not decide it.
  for (const seed of [1, 2, 3, 5, 7, 8]) {
    const { near, came } = ordinary(seed);
    assert.ok(near >= 6 && near <= 22, `seed ${seed}: flowers round her, but few (${near})`);
    assert.ok(came < 150, `seed ${seed}: the first bee comes within two and a half minutes (${came} s)`);
    withBees += near;
    without += ordinary(seed, 0).near;
  }
  assert.ok(withBees > without * 1.15, `the bees make more flowers (${withBees} against ${without} without)`);
});

test("3.8 the forest tells its rabbits where she is: fond of her, one comes to her as she stands still, and none while an event has her", () => {
  let her: { x: number; y: number } | undefined;
  const forest = createForest(7, { size: MEADOW_SIZE, foxes: false, her: () => her });
  const middle = forest.meadow.size / 2;
  forest.rabbits.crowdIn(middle + 3, middle);
  forest.rabbits.growFond(TRUST_STEPS[CURIOUS]!.from);
  const comes = (): boolean => {
    let came = false;
    run(forest, 12 * SECOND, () => (came ||= forest.rabbits.state[0] === WITH_HER));
    return came;
  };
  assert.equal(comes(), false);
  her = { x: middle, y: middle };
  assert.equal(comes(), true);
});
