import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import {
  BLOOM,
  createMeadow,
  CRACK_BELOW,
  FLOWER,
  DROWNING,
  GRASS_FLOOR,
  HEALTHY,
  MEADOW_SIZE,
  PUDDLE_ABOVE,
  RAIN_RADIUS,
  SHOWER_FULL,
  SHOWER_REACH,
  SPELL_SECONDS,
  SPELL_WATER,
  WILTING,
  type Meadow,
} from "./meadow.ts";

const SECOND = TICK_HZ;

function run(meadow: Meadow, ticks: number): void {
  for (let t = 0; t < ticks; t += 1) meadow.tick();
}

// A meadow whose every cell has the same water (and soaks back to it) and the same sun, none of its grass flowering by
// itself, so only the flowers a test plants stand in it.
function evenMeadow(water: number, sun = 0.6, size = 16): Meadow {
  const meadow = createMeadow({ seed: 1, size, flowering: false, landWater: false });
  meadow.water.fill(water);
  meadow.restWater.fill(water);
  meadow.sun.fill(sun);
  meadow.ground.fill(1);
  meadow.grass.fill(0.5);
  return meadow;
}

const cell = (meadow: Meadow, x: number, y: number): number => y * meadow.size + x;

// Ticks until done() holds, at most `most` ticks; how many it took, or Infinity.
function ticksUntil(meadow: Meadow, done: () => boolean, most = 300 * SECOND): number {
  for (let ticks = 0; ticks <= most; ticks += 1) {
    if (done()) return ticks;
    meadow.tick();
  }
  return Infinity;
}

test("3.1 rain raises the water on a disc of cells where it falls, most in the middle, and lifts what the ground can hold", () => {
  const meadow = evenMeadow(0.2);
  const middle = cell(meadow, 8, 8);
  const held = meadow.capacity(middle);
  meadow.rain(8.5, 8.5);
  assert.ok(meadow.water[middle]! > 0.3, `the cell it falls on is wetter (${meadow.water[middle]})`);
  const edge = cell(meadow, 8 + Math.floor(RAIN_RADIUS), 8);
  assert.ok(meadow.water[edge]! > 0.2 && meadow.water[edge]! < meadow.water[middle]!, "the disc's edge a little less");
  assert.equal(meadow.water[cell(meadow, 8 + Math.ceil(RAIN_RADIUS) + 1, 8)], Math.fround(0.2), "beyond the disc it stays dry");
  assert.equal(meadow.water[cell(meadow, 1, 1)], Math.fround(0.2));
  assert.ok(meadow.capacity(middle) > held, "the wetter ground can hold more grass");

  const dry = evenMeadow(0.2);
  run(meadow, 2 * SECOND);
  run(dry, 2 * SECOND);
  assert.ok(meadow.grass[middle]! > dry.grass[middle]! + 0.01, "and the grass greens there within a couple of seconds");

  for (let k = 0; k < 20; k += 1) meadow.rain(8.5, 8.5);
  assert.ok(meadow.water[middle]! <= 1, "water never passes full");
});

test("3.2 water held high for a while makes a puddle that drowns a seedling in it, slowly, after a warning", () => {
  const meadow = evenMeadow(0.6);
  const seedling = meadow.plant(8.5, 8.5);
  const middle = cell(meadow, 8, 8);
  meadow.water[middle] = 0.95;
  run(meadow, 1 * SECOND);
  assert.equal(meadow.puddle[middle], 0, "a moment's wet is not yet a puddle");
  assert.equal(meadow.flowerHealth[seedling], 1);
  const puddled = ticksUntil(meadow, () => meadow.puddle[middle] === 1);
  assert.ok(puddled < 10 * SECOND, `held high, it becomes a puddle (${puddled / SECOND} s)`);
  assert.equal(meadow.puddle[cell(meadow, 3, 3)], 0, "only where the water is high");

  run(meadow, 3 * SECOND);
  assert.equal(meadow.harm(seedling), DROWNING, "the seedling standing in it droops");
  assert.ok(meadow.flowerHealth[seedling]! < 1 && meadow.flowerHealth[seedling]! > 0.5, "losing health, still alive");
  assert.equal(meadow.flowerCount, 1);
  const drowned = ticksUntil(meadow, () => meadow.flowerCount === 0);
  const total = (1 + puddled / SECOND + 3) + drowned / SECOND;
  assert.ok(total >= 20 && total <= 60, `then drowns, tens of seconds after the water rose (${total.toFixed(1)} s)`);
});

test("3.2 a bloom stands above the puddle, and a drooping seedling recovers if the puddle dries first", () => {
  const meadow = evenMeadow(0.6);
  const bloom = meadow.plant(8.5, 8.5);
  meadow.flowerGrowth[bloom] = 1;
  meadow.water[cell(meadow, 8, 8)] = 0.95;
  run(meadow, 30 * SECOND);
  assert.equal(meadow.flowerCount, 1, "a flower in bloom is not drowned");
  assert.equal(meadow.flowerHealth[bloom], 1);

  const wet = evenMeadow(0.6);
  const seedling = wet.plant(8.5, 8.5);
  const middle = cell(wet, 8, 8);
  wet.water[middle] = 0.95;
  ticksUntil(wet, () => wet.harm(seedling) === DROWNING);
  run(wet, 5 * SECOND);
  const low = wet.flowerHealth[seedling]!;
  assert.ok(low < 0.9, "it is drooping");

  wet.water[middle] = (PUDDLE_ABOVE + 0.75) / 2;
  run(wet, 2 * SECOND);
  assert.equal(wet.puddle[middle], 1, "a puddle that has formed stays until the water is well down (no flicker)");
  const dried = ticksUntil(wet, () => wet.puddle[middle] === 0);
  assert.ok(dried < 120 * SECOND, `with no rain it soaks away by itself (${dried / SECOND} s)`);
  const healed = ticksUntil(wet, () => wet.flowerHealth[seedling] === 1, 60 * SECOND);
  assert.ok(healed < 60 * SECOND, "and the seedling comes back to full health");
  assert.equal(wet.harm(seedling), HEALTHY);
  assert.equal(wet.flowerCount, 1);
});

test("3.3 water held low for a while cracks the ground pale, and a flower there wilts, then dies", () => {
  const meadow = evenMeadow(0.5);
  const flower = meadow.plant(8.5, 8.5);
  meadow.flowerGrowth[flower] = 1;
  const middle = cell(meadow, 8, 8);
  meadow.water[middle] = 0.05;
  meadow.restWater[middle] = 0.05;
  run(meadow, 1 * SECOND);
  assert.equal(meadow.cracked[middle], 0, "a moment's dry is not yet cracked");
  const cracked = ticksUntil(meadow, () => meadow.cracked[middle] === 1);
  assert.ok(cracked < 15 * SECOND, `held low, the ground cracks (${cracked / SECOND} s)`);
  assert.equal(meadow.cracked[cell(meadow, 3, 3)], 0, "only where it is dry");
  run(meadow, 3 * SECOND);
  assert.equal(meadow.harm(flower), WILTING, "the flower on it wilts, even in bloom");
  assert.ok(meadow.flowerHealth[flower]! < 1 && meadow.flowerHealth[flower]! > 0.5);
  const died = ticksUntil(meadow, () => meadow.flowerCount === 0);
  const total = 1 + cracked / SECOND + 3 + died / SECOND;
  assert.ok(total >= 20 && total <= 60, `then dies, tens of seconds after the ground dried (${total.toFixed(1)} s)`);
});

test("3.3 a wilting flower recovers if rain comes before it dies, faster than it wilted", () => {
  const meadow = evenMeadow(0.5);
  const flower = meadow.plant(8.5, 8.5);
  const middle = cell(meadow, 8, 8);
  meadow.water[middle] = 0.05;
  meadow.restWater[middle] = 0.05;
  ticksUntil(meadow, () => meadow.harm(flower) === WILTING);
  const lost = ticksUntil(meadow, () => meadow.flowerHealth[flower]! <= 0.5);
  meadow.water[middle] = CRACK_BELOW + 0.03;
  run(meadow, 2 * SECOND);
  assert.equal(meadow.cracked[middle], 1, "cracked ground stays cracked until the water is well up (no flicker)");
  meadow.rain(8.5, 8.5);
  meadow.rain(8.5, 8.5);
  run(meadow, 1);
  assert.equal(meadow.cracked[middle], 0, "rain mends it");
  const back = ticksUntil(meadow, () => meadow.flowerHealth[flower] === 1);
  assert.ok(back < Infinity, "the flower comes back to full health");
  assert.ok(lost >= 2 * back, `losing half its health took ${lost} ticks, regaining it ${back}: losses run at least twice as slow`);
  assert.equal(meadow.harm(flower), HEALTHY);
});

// The sun is the default weather, not a power (ADR-0041 D4). What it does to land left long without water, desert.test.ts
// holds (ADR-0041 D5).
test("2.3 and 3.3 cracked ground left in the default sun browns, but its grass never falls below its floor", () => {
  const dry = evenMeadow(0.05);
  run(dry, 200 * SECOND);
  assert.ok(dry.cracked.every((c) => c === 1), "the ground cracks");
  assert.ok(dry.grass.every((grass) => grass >= GRASS_FLOOR), "its grass keeps its floor");
  dry.water.fill(0.55);
  dry.restWater.fill(0.55);
  dry.green(8.5, 8.5);
  run(dry, 60 * SECOND);
  assert.ok(dry.grass[cell(dry, 8, 8)]! > 0.6, "and watered and greened, it grows lush again");
});

test("ADR-0041 D4 a new forest left alone in the default sun does not wither for minutes, and its green by the stream never does", () => {
  for (const seed of [1, 7]) {
    const meadow = createMeadow({ seed });
    const green = () => meadow.ground.reduce((sum, ground) => sum + ground, 0);
    const before = green();
    run(meadow, 4 * 60 * SECOND);
    assert.ok(meadow.cracked.every((cracked) => cracked === 0), "nothing cracks");
    assert.ok(green() >= before, `seed ${seed}: as green as it opened, or greener (${before.toFixed(0)} then ${green().toFixed(0)})`);
    run(meadow, 6 * 60 * SECOND);
    assert.ok(meadow.cracked.every((cracked, at) => cracked === 0 || meadow.fed[at] === 0), "and by the stream nothing cracks however long it is left (ADR-0041 D5)");
    assert.equal(meadow.weather, "clear", "and it stays sunny until she makes it rain");
  }
});

test("2.2 flowers in the comfortable band reach bloom and stay healthy", () => {
  const meadow = evenMeadow(0.55);
  const flowers = [meadow.plant(3.5, 3.5, FLOWER), meadow.plant(9.5, 4.5, FLOWER), meadow.plant(12.5, 12.5, FLOWER)];
  run(meadow, 60 * SECOND);
  for (const flower of flowers) {
    assert.equal(meadow.stage(flower), BLOOM);
    assert.equal(meadow.flowerHealth[flower], 1);
  }
});

test("left alone, a puddle soaks away and dry ground draws water back, slowly", () => {
  const meadow = evenMeadow(0.5);
  meadow.water[cell(meadow, 4, 4)] = 1;
  meadow.water[cell(meadow, 10, 10)] = 0;
  run(meadow, 10 * SECOND);
  assert.ok(meadow.water[cell(meadow, 4, 4)]! > 0.9, "not at once");
  assert.ok(meadow.water[cell(meadow, 10, 10)]! < 0.1);
  run(meadow, 300 * SECOND);
  assert.ok(Math.abs(meadow.water[cell(meadow, 4, 4)]! - 0.5) < 0.05, "but in a few minutes it is back to its own level");
  assert.ok(Math.abs(meadow.water[cell(meadow, 10, 10)]! - 0.5) < 0.05);
  assert.equal(meadow.puddle[cell(meadow, 4, 4)], 0);
  assert.equal(meadow.cracked[cell(meadow, 10, 10)], 0);
});

test("a fresh meadow has no puddles or cracked ground", () => {
  for (const seed of [1, 7, 42]) {
    const meadow = createMeadow({ seed });
    run(meadow, 30 * SECOND);
    assert.equal(meadow.puddle.reduce((a, b) => a + b, 0), 0);
    assert.equal(meadow.cracked.reduce((a, b) => a + b, 0), 0);
  }
});

// ADR-0040 D2, ADR-0041 D4: her rain dance rains near her, on a bit of the map, and it is sunny wherever it is not raining.
test("ADR-0040 D2 her rain falls only near where she danced for it, for a spell, then the sky clears", () => {
  const meadow = evenMeadow(0.4, 0.6, 32);
  const middle = cell(meadow, 16, 16);
  const inside = cell(meadow, 16 + Math.floor(SHOWER_FULL) - 1, 16);
  const held = meadow.capacity(middle);
  assert.equal(meadow.weather, "clear");
  assert.equal(meadow.shower, undefined);
  meadow.rainNear(16.5, 16.5);
  assert.equal(meadow.weather, "rain");
  assert.deepEqual(meadow.shower, { x: 16.5, y: 16.5 }, "where she danced");
  run(meadow, SPELL_SECONDS * SECOND - 1);
  assert.equal(meadow.weather, "rain", "it rains for the whole spell");
  for (const at of [middle, inside]) assert.ok(meadow.water[at]! > 0.4 + SPELL_WATER * 0.8, `near her it is wetter (${meadow.water[at]})`);
  for (let at = 0; at < meadow.water.length; at += 1) {
    const away = Math.hypot((at % 32) + 0.5 - 16.5, Math.floor(at / 32) + 0.5 - 16.5);
    if (away >= SHOWER_REACH) assert.ok(meadow.water[at]! <= Math.fround(0.4), `no rain ${away.toFixed(1)} cells off (${meadow.water[at]})`);
  }
  assert.ok(meadow.capacity(middle) > held, "the wetter ground can hold more grass");
  run(meadow, 1);
  assert.equal(meadow.weather, "clear", "then the sky clears");
  assert.equal(meadow.shower, undefined);
  const after = meadow.water[middle]!;
  run(meadow, SECOND);
  assert.ok(meadow.water[middle]! < after, "and the ground slowly soaks back to its own level");
});

test("ADR-0040 D2 a shower is a bit of the map: plainly seen on her screen, clearly smaller than the land", () => {
  assert.ok(SHOWER_FULL >= 3 && SHOWER_REACH > SHOWER_FULL && SHOWER_REACH <= 7, `${SHOWER_FULL} to ${SHOWER_REACH} cells round her`);
  assert.ok(Math.PI * SHOWER_REACH ** 2 < 0.1 * MEADOW_SIZE ** 2, "under a tenth of the land");
});

test("ADR-0041 D4 it is sunny wherever it is not raining: standing water far from her shower goes on drying, and under it fills", () => {
  const meadow = createMeadow({ seed: 1 });
  meadow.height.fill(0);
  const [near, far] = [cell(meadow, 34, 34), cell(meadow, 8, 10)];
  meadow.depth.fill(0.2);
  const dry = createMeadow({ seed: 1 });
  dry.height.fill(0);
  dry.depth.fill(0.2);
  meadow.rainNear(34.5, 34.5);
  run(meadow, 4 * SECOND);
  run(dry, 4 * SECOND);
  assert.ok(meadow.depth[near]! > dry.depth[near]!, "it fills where it rains");
  assert.ok(meadow.depth[far]! < 0.2 && Math.abs(meadow.depth[far]! - dry.depth[far]!) < 1e-4, `and far off it dries as on any sunny day (${meadow.depth[far]} and ${dry.depth[far]})`);
});

test("dancing for rain again keeps it going, and somewhere else brings it there; starting over clears the sky", () => {
  const meadow = evenMeadow(0.4, 0.6, 32);
  meadow.rainNear(8.5, 8.5);
  run(meadow, (SPELL_SECONDS - 1) * SECOND);
  meadow.rainNear(8.5, 8.5);
  run(meadow, 2 * SECOND);
  assert.equal(meadow.weather, "rain", "a second dance keeps it raining");
  meadow.rainNear(24.5, 24.5);
  const [first, second] = [meadow.water[cell(meadow, 8, 8)]!, meadow.water[cell(meadow, 24, 24)]!];
  run(meadow, 2 * SECOND);
  assert.ok(meadow.water[cell(meadow, 24, 24)]! > second, "it rains where she danced last");
  assert.ok(meadow.water[cell(meadow, 8, 8)]! < first, "and no more where she danced before");
  meadow.reset(1);
  assert.equal(meadow.weather, "clear");
  assert.equal(meadow.shower, undefined);
});

test("too much rain floods the ground it falls on slowly and visibly, never beyond, and it soaks away again once the sky clears", () => {
  const meadow = evenMeadow(0.55);
  const under = [...meadow.puddle.keys()].filter((at) => Math.hypot((at % 16) + 0.5 - 8, Math.floor(at / 16) + 0.5 - 8) <= SHOWER_FULL);
  const spells = ticksUntil(meadow, () => {
    if (meadow.weather === "clear") meadow.rainNear(8, 8);
    return under.every((at) => meadow.puddle[at] === 1);
  });
  assert.ok(spells > 5 * SPELL_SECONDS * SECOND, `not from a few showers: kept raining, the ground under it puddles (${(spells / SECOND).toFixed(0)} s)`);
  assert.equal(meadow.puddle[cell(meadow, 0, 0)], 0, "none where it did not rain");
  const dried = ticksUntil(meadow, () => meadow.weather === "clear" && meadow.puddle.every((wet) => wet === 0));
  assert.ok(dried > 10 * SECOND && dried < Infinity, `left alone, the puddles soak away, slowly (${(dried / SECOND).toFixed(0)} s)`);
});
