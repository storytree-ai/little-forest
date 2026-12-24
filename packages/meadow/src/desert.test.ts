import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, DESERT_AFTER, DESERT_SECONDS, DRY_AFTER, FEED_REACH, GRASS_FLOOR, HEALTHY, SHOWER_FULL, SPELL_SECONDS, TENDED_REACH, WILTING, type Meadow } from "./meadow.ts";

// Land left long without water turns step by step to desert (ADR-0040 D3, ADR-0041 D5): straw first, then cracked and
// wilting, then sand. Water or her greening brings it back, and land she tends, or by standing water, never goes.

function run(meadow: Meadow, seconds: number): void {
  for (let t = 0; t < seconds * TICK_HZ; t += 1) meadow.tick();
}

// A lush meadow, its every cell resting at this water in good sun, with no water of its own.
function lush(size = 16, water = 0.6): Meadow {
  const meadow = createMeadow({ seed: 1, size, landWater: false, flowering: false, growing: false });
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
  run(meadow, DRY_AFTER * 0.7);
  assert.ok(meadow.grass[middle]! > full - 0.02 && meadow.desert.every((d) => d === 0), "for minutes nothing shows");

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

test("3.5 one shower at the warning stage saves the land under it, plants and all, while the land beyond goes on to desert", () => {
  const meadow = lush(24);
  const near = meadow.plant(8.5, 8.5, 1);
  const [here, beyond] = [at(meadow, 8, 8), at(meadow, 8, 20)];
  let seconds = 0;
  while (meadow.harm(near) === HEALTHY && seconds < DESERT_AFTER * 1.5) {
    run(meadow, 1);
    seconds += 1;
  }
  assert.equal(meadow.desert[here], 0, "it wilts before any sand comes");
  meadow.rainNear(8.5, 8.5);
  run(meadow, SPELL_SECONDS + 15);
  assert.equal(meadow.cracked[here], 0, "one spell mends the ground");
  assert.equal(meadow.harm(near), HEALTHY, "and the plant recovers");
  run(meadow, 3.5 * 60);
  assert.equal(meadow.flowerCount, 1);
  assert.equal(meadow.desert[here], 0, "minutes later it is still no desert");
  assert.ok(meadow.water[here]! > 0.5, "but damp");
  assert.equal(meadow.desert[beyond], 1, "where no rain fell it is");
});

test("3.5 a desert is brought back: rain turns the sand to earth, and her greening greens it to stay", () => {
  const meadow = lush(48);
  run(meadow, 1.2 * DESERT_SECONDS);
  assert.ok(meadow.desert.every((d) => d === 1), "all desert");

  meadow.rainNear(12.5, 24.5);
  run(meadow, SPELL_SECONDS);
  const rained = at(meadow, 12, 24);
  assert.equal(meadow.desert[rained], 0, "one spell and it is earth again");
  assert.equal(meadow.cracked[rained], 0, "mended");
  assert.ok(meadow.ground[rained]! < 0.1, "but bare, for the green to come back to");
  assert.equal(meadow.desert[at(meadow, 12 + SHOWER_FULL + 4, 24)], 1, "none of it past her rain");

  meadow.green(36.5, 24.5);
  const greened = at(meadow, 36, 24);
  assert.equal(meadow.desert[greened], 0, "her greening does it at once");
  assert.ok(meadow.grass[greened]! > 0.8 && meadow.ground[greened] === 1, "lush");
  run(meadow, 3.5 * 60);
  assert.ok(meadow.grass[greened]! > 0.8 && meadow.cracked[greened] === 0, "and it stays lush for minutes with no more done");
});

test("3.5 land by a pool stays green as long as the pool stands, and nothing collapses into sand beside it, while with no river or stream all the rest goes", () => {
  const meadow = createMeadow({ seed: 7 });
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
      if (meadow.fed[cell]! > 0.7) assert.ok(meadow.ground[cell]! > 0.9, `green (${meadow.ground[cell]})`);
    } else {
      dry += 1;
      if (meadow.desert[cell] === 1) sand += 1;
    }
  }
  assert.ok(fed > 40 && sand > 0.95 * dry, `everything out of its reach is desert (${fed} by the water, ${sand} of ${dry} sand)`);
});

test("3.5 a forest she tends never slides back while she plays in it: any dance of hers keeps the land in her sight", () => {
  const tended = lush(40);
  const dances = [() => tended.green(24.5, 24.5), () => tended.rainNear(22.5, 24.5), () => tended.lower(26.5, 24.5), () => tended.raise(24.5, 26.5)];
  for (let k = 0; k < 7; k += 1) {
    dances[k % 4]!();
    run(tended, 140);
  }
  const [near, far] = [at(tended, 24, 24 - TENDED_REACH + 3), at(tended, 2, 2)];
  assert.equal(tended.desert[near], 0);
  assert.ok(tended.grass[near]! > 0.8, `a quarter of an hour on it is as lush as ever (${tended.grass[near]!.toFixed(2)})`);
  assert.equal(tended.desert[far], 1, "far past her sight it has gone to desert");
});

test("3.5 a start-over opens with no desert, however dry the last forest was", () => {
  const meadow = lush();
  run(meadow, 1.2 * DESERT_SECONDS);
  meadow.reset(2);
  assert.ok(meadow.desert.every((d) => d === 0));
  run(meadow, DRY_AFTER / 2);
  assert.ok(meadow.desert.every((d) => d === 0));
});
