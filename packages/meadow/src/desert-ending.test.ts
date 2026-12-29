import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { COLLAPSE_AFTER, createForestHealth, readForest, type ForestHealth, type Visitors } from "./health.ts";
import { createMeadow, DESERT_SECONDS, FLOWER, FOREST_SIZE, GREEN_GROUND, type Meadow } from "./meadow.ts";

// When a desert ends the forest (contract 4.2), on the forest's own map and its own slow time.
const SECOND = TICK_HZ;
const none: Visitors = { count: 0, hungry: 0 };

// The forest's own map, its middle greened wide, then left in the sun, its health read each tick, till the land living round
// her is nearly all sand and nothing is alive in it.
function leftToDesert(seed: number): { meadow: Meadow; health: ForestHealth; live(seconds: number, each?: () => void): void } {
  const meadow = createMeadow({ seed, size: FOREST_SIZE });
  meadow.switchTo("clear");
  const health = createForestHealth();
  const middle = FOREST_SIZE / 2;
  const live = (seconds: number, each: () => void = () => {}): void => {
    for (let tick = 0; tick < seconds * SECOND; tick += 1) {
      each();
      meadow.tick();
      health.read(meadow, none, none);
    }
  };
  for (let y = -6; y <= 6; y += 2.5) for (let x = -6; x <= 6; x += 2.5) meadow.green(middle + x, middle + y);
  live(DESERT_SECONDS + 180);
  return { meadow, health, live };
}

// The share of the living land, open water aside, that is whole desert.
function sand(meadow: Meadow): number {
  const { minX, minY, maxX, maxY } = meadow.live;
  let [whole, all] = [0, 0];
  for (let y = minY; y < maxY; y += 1) {
    for (let x = minX; x < maxX; x += 1) {
      const cell = y * meadow.size + x;
      if (meadow.open[cell] === 1) continue;
      all += 1;
      if (meadow.desert[cell] === 1) whole += 1;
    }
  }
  return whole / all;
}

for (const seed of [1, 2, 7, 11]) {
  test(`4.2 3.5 a forest left till it is all desert has not ended, and rain and her standing there bring it back (seed ${seed})`, () => {
    const { meadow, health, live } = leftToDesert(seed);
    assert.ok(sand(meadow) > 0.9, `it is desert (${sand(meadow).toFixed(2)})`);
    assert.equal(health.reading!.flowers, health.reading!.harmed, "nothing in it is well");
    assert.equal(health.collapsed, false, "and it has not ended");
    // A minute of rain, then she stands there a while, and it is left for longer than the wait: her green holds the ending off.
    meadow.switchTo("rain");
    live(60);
    meadow.switchTo("clear");
    const { x, y } = meadow.focus;
    let stood = 0;
    live(20, () => meadow.stay(x, y, (stood += 1 / SECOND)));
    meadow.leave();
    live(120);
    assert.ok(meadow.ground[Math.floor(y) * meadow.size + Math.floor(x)]! >= GREEN_GROUND, "her green lasts there");
    live(COLLAPSE_AFTER - 60);
    assert.equal(health.collapsed, false, "brought back, it does not end");
  });
}

test("4.2 a forest all desert ends once left untouched for the whole wait: her green alone, though it fades, starts it again", () => {
  const { meadow, health, live } = leftToDesert(2);
  const { x, y } = meadow.focus;
  let stood = 0;
  live(5, () => meadow.stay(x, y, (stood += 1 / SECOND)));
  meadow.leave();
  live(COLLAPSE_AFTER - 5);
  assert.equal(health.collapsed, false, "she stood there within the wait");
  live(60);
  assert.equal(health.collapsed, true, "left alone, it ends in the end");
});

test("ADR-0046 D6 a forest that opens as desert with nothing living in it is not read as ended, nor in trouble, however long she waits", () => {
  const { meadow } = leftToDesert(1);
  const health = createForestHealth();
  for (let tick = 0; tick < 3 * COLLAPSE_AFTER * SECOND; tick += 1) {
    health.read(meadow, none, none);
    assert.ok(!health.collapsed && !health.wobbling, `at ${tick / SECOND} s`);
  }
});

test("4.2 a plant on land that has stopped living as she walked does not hold the ending off", () => {
  const meadow = createMeadow({ seed: 5, size: FOREST_SIZE });
  const middle = FOREST_SIZE / 2;
  meadow.green(middle, middle);
  assert.ok(meadow.plant(middle, middle, FLOWER) >= 0);
  for (let step = 0; step <= 120; step += 1) meadow.follow(middle + step / 2, middle);
  assert.equal(meadow.flowerCount, 1, "it stands there still");
  const reading = readForest(meadow, none, none);
  assert.deepEqual([reading.flowers, reading.away], [0, 0], "but is not counted");
});
