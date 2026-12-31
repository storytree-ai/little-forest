import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, DESERT_AFTER, DESERT_SECONDS, DRY_AFTER, DRY_FROM, FEED_REACH, GRASS_FLOOR, GREEN_GROUND, HEALTHY, WILTING, type Meadow } from "./meadow.ts";

// Land left long without water turns step by step to desert (ADR-0040 D3, ADR-0041 D5): straw first, then cracked and
// wilting, then sand. Water or her greening brings it back, and land she greens, or by standing water, never goes.

function run(meadow: Meadow, seconds: number): void {
  for (let t = 0; t < seconds * TICK_HZ; t += 1) meadow.tick();
}

// A lush meadow, its every cell resting at this water in good sun, with no water of its own.
function lush(size = 16, water = 0.6): Meadow {
  const meadow = createMeadow({ seed: 1, size, landWater: false, flowering: false, growing: false });
  meadow.switchTo("clear");
  meadow.water.fill(water);
  meadow.restWater.fill(water);
  meadow.sun.fill(0.6);
  meadow.ground.fill(1);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  return meadow;
}
const at = (meadow: Meadow, x: number, y: number): number => Math.floor(y) * meadow.size + Math.floor(x);
const middle = 8 * 16 + 8;

test("3.5 land left without water turns to desert slowly and step by step: straw, then cracked and wilting, then sand", () => {
  const meadow = lush();
  const shrub = meadow.plant(8.5, 8.5, 1);
  const full = meadow.grass[middle]!;
  run(meadow, DRY_FROM);
  assert.ok(meadow.grass[middle]! > full - 0.02, "for more than a minute nothing shows");
  run(meadow, DRY_AFTER * 0.7 - DRY_FROM);
  // Then it shrinks a little in the sun (ADR-0051 D7).
  assert.ok(meadow.grass[middle]! > full * 0.75 && meadow.ground[middle] === 1 && meadow.desert.every((d) => d === 0), "for minutes nothing withers");

  let [paled, cracked, wilted, died, sandy, whole] = [0, 0, 0, 0, 0, 0];
  for (let second = DRY_AFTER * 0.7; second < 2 * DESERT_SECONDS && whole === 0; second += 1) {
    run(meadow, 1);
    if (paled === 0 && meadow.grass[middle]! < full * 0.7) paled = second;
    if (cracked === 0 && meadow.cracked[middle] === 1) cracked = second;
    if (wilted === 0 && meadow.flowerCount > 0 && meadow.harm(shrub) === WILTING) wilted = second;
    if (died === 0 && meadow.flowerCount === 0) died = second;
    if (sandy === 0 && meadow.desert[middle]! > 0) sandy = second;
    if (meadow.desert[middle] === 1) whole = second;
  }
  const said = `straw ${paled}, cracked ${cracked}, wilting ${wilted}, dead ${died}, sand ${sandy}, desert ${whole} s`;
  assert.ok(paled > DRY_AFTER * 0.9 && cracked > paled + 60, `the grass pales well before the ground cracks (${said})`);
  assert.ok(wilted >= cracked && died > wilted + 20 && whole > died, `then its plants wilt and die, and only then is it desert (${said})`);
  assert.ok(sandy > cracked && whole > sandy + 60, `the sand coming in over a minute or more (${said})`);
  assert.ok(whole > 9 * 60, `slowly (${said})`);
  assert.equal(meadow.ground[middle], 0, "no green is left");
  assert.ok(meadow.grass.every((grass) => grass >= GRASS_FLOOR), "2.3 its roots keep their floor");
});

test("3.5 rain at the warning stage saves the land, plants and all: a minute mends it, where left in the sun it goes on to desert", () => {
  const [meadow, left] = [lush(24), lush(24)];
  const plant = meadow.plant(8.5, 8.5, 1);
  const here = at(meadow, 8, 8);
  let seconds = 0;
  while (meadow.harm(plant) === HEALTHY && seconds < DESERT_AFTER * 1.5) {
    run(meadow, 1);
    seconds += 1;
  }
  run(left, seconds);
  assert.equal(meadow.desert[here], 0, "it wilts before any sand comes");
  meadow.switchTo("rain");
  run(meadow, 5);
  assert.equal(meadow.cracked[here], 1, "not at once");
  run(meadow, 55);
  assert.equal(meadow.cracked[here], 0, "a minute of rain mends the ground");
  assert.equal(meadow.harm(plant), HEALTHY, "and the plant recovers");
  meadow.switchTo("clear");
  run(meadow, 3.5 * 60);
  run(left, 4.5 * 60);
  assert.equal(meadow.flowerCount, 1);
  assert.equal(meadow.desert[here], 0, "minutes later it is still no desert");
  assert.equal(left.desert[here], 1, "where no rain fell it is");
});

test("3.5 a desert is brought back: her greening greens it at once, to stay; rain turns the sand to mud before its first green", () => {
  const meadow = lush(48);
  run(meadow, 1.2 * DESERT_SECONDS);
  assert.ok(meadow.desert.every((d) => d === 1), "all desert");

  meadow.green(36.5, 24.5);
  const [greened, sandy] = [at(meadow, 36, 24), at(meadow, 12, 24)];
  assert.equal(meadow.desert[greened], 0, "her greening does it at once");
  assert.ok(meadow.grass[greened]! > 0.8 && meadow.ground[greened] === 1, "lush");
  run(meadow, 60);
  assert.equal(meadow.desert[sandy], 1, "and only where she greened");

  meadow.switchTo("rain");
  run(meadow, 10);
  assert.ok(meadow.desert[sandy]! > 0.3, "the rain takes its time");
  run(meadow, 20);
  assert.equal(meadow.desert[sandy], 0, "half a minute takes the sand away");
  assert.equal(meadow.cracked[sandy], 0, "mended");
  assert.equal(meadow.ground[sandy], 0, "but still bare earth");
  assert.equal(meadow.wetEarth[sandy], 1, "now dark with rain: mud");
  run(meadow, 30);
  assert.ok(meadow.ground[sandy]! > 0 && meadow.ground[sandy]! < GREEN_GROUND, "a minute in, only its first green shows");
  assert.equal(meadow.grass[sandy], GRASS_FLOOR, "before any grass grows");
  meadow.switchTo("clear");
  run(meadow, 3.5 * 60);
  assert.ok(meadow.grass[greened]! > 0.8 && meadow.cracked[greened] === 0, "and what she greened stays lush for minutes with no more done");
});

test("3.5 the shortest natural rain on a desert keeps the sand off for minutes, so the forest can come back", () => {
  const meadow = lush();
  run(meadow, 1.2 * DESERT_SECONDS);
  assert.equal(meadow.desert[middle], 1);
  meadow.switchTo("rain");
  run(meadow, 45);
  meadow.switchTo("clear");
  run(meadow, 240);
  assert.equal(meadow.desert[middle], 0);
});

test("3.5 land by a pool stays green as long as the pool stands, and nothing collapses into sand beside it, while with no river or stream all the rest goes", () => {
  const meadow = createMeadow({ seed: 7 });
  meadow.switchTo("clear");
  const [px, py] = [30.5, 18.5];
  for (let tap = 0; tap < 3; tap += 1) assert.ok(meadow.lower(px, py), "a hollow for the pool");
  for (let shower = 0; shower < 3; shower += 1) meadow.rain(px, py);
  run(meadow, 1.5 * DESERT_SECONDS);
  assert.equal(meadow.open[at(meadow, px, py)], 1, "the pool still stands");
  let [fed, dry, sand] = [0, 0, 0];
  for (let cell = 0; cell < meadow.desert.length; cell += 1) {
    if (meadow.fed[cell]! > 0) {
      fed += 1;
      assert.equal(meadow.desert[cell], 0, `within ${FEED_REACH} cells of the water, no desert`);
      if (meadow.fed[cell]! > 0.7 && meadow.open[cell] === 0) assert.ok(meadow.ground[cell]! > 0.9, `green (${meadow.ground[cell]})`);
    } else {
      dry += 1;
      if (meadow.desert[cell] === 1) sand += 1;
    }
  }
  assert.ok(fed > 40 && sand > 0.95 * dry, `everything out of its reach is desert (${fed} by the water, ${sand} of ${dry} sand)`);
});

test("3.5 a forest she lets it rain on now and then never slides back", () => {
  const tended = lush(24);
  for (let k = 0; k < 4; k += 1) {
    run(tended, 200);
    tended.switchTo("rain");
    run(tended, 60);
    tended.switchTo("clear");
  }
  assert.ok(tended.desert.every((d) => d === 0) && tended.cracked.every((c) => c === 0));
  assert.ok(tended.grass.every((grass) => grass > 0.7), "a quarter of an hour on it is as lush as ever");
});

test("3.5 a start-over opens with no desert, however dry the last forest was", () => {
  const meadow = lush();
  run(meadow, 1.2 * DESERT_SECONDS);
  meadow.reset(2);
  assert.ok(meadow.desert.every((d) => d === 0));
  run(meadow, DRY_AFTER / 2);
  assert.ok(meadow.desert.every((d) => d === 0));
});
