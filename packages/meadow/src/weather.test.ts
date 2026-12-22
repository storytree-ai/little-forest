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
  PUDDLE_ABOVE,
  RAIN_RADIUS,
  SHINE_RADIUS,
  SPELL_SECONDS,
  SPELL_WATER,
  WILTING,
  type Meadow,
} from "./meadow.ts";

const SECOND = TICK_HZ;

function run(meadow: Meadow, ticks: number): void {
  for (let t = 0; t < ticks; t += 1) meadow.tick();
}

// A meadow whose every cell has the same water (and soaks back to it) and the same sun.
function evenMeadow(water: number, sun = 0.6, size = 16): Meadow {
  const meadow = createMeadow({ seed: 1, size, landWater: false });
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

test("3.1 sun lowers the water on a disc where it shines, and growth rises there while the water lasts", () => {
  const meadow = evenMeadow(0.55);
  const middle = cell(meadow, 8, 8);
  meadow.shine(8.5, 8.5);
  assert.ok(meadow.water[middle]! < 0.45, `the ground it shines on dries (${meadow.water[middle]})`);
  assert.equal(meadow.water[cell(meadow, 8 + Math.ceil(SHINE_RADIUS) + 1, 8)], Math.fround(0.55), "beyond the disc it does not");

  const warm = evenMeadow(0.55);
  const cool = evenMeadow(0.55);
  const a = warm.plant(8.5, 8.5);
  const b = cool.plant(8.5, 8.5);
  warm.water[middle] = 0.7;
  warm.shine(8.5, 8.5);
  assert.ok(warm.water[middle]! > 0.3, "still in the comfortable band");
  run(warm, 3 * SECOND);
  run(cool, 3 * SECOND);
  assert.ok(warm.flowerGrowth[a]! > cool.flowerGrowth[b]! * 1.5, `a flower in the sun grows faster (${warm.flowerGrowth[a]} vs ${cool.flowerGrowth[b]})`);

  const parched = evenMeadow(0.2);
  const c = parched.plant(8.5, 8.5);
  parched.shine(8.5, 8.5);
  run(parched, 3 * SECOND);
  assert.equal(parched.flowerGrowth[c], 0, "but not once the water has run out");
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

test("3.2 a bloom stands above the puddle, and a drooping seedling recovers if sun dries the puddle first", () => {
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
  wet.shine(8.5, 8.5);
  wet.shine(8.5, 8.5);
  run(wet, 1);
  assert.equal(wet.puddle[middle], 0, "sun dries it");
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

// Keeps her sun up over the whole forest, a spell after a spell, until done() holds, at most `most` ticks; how many it
// took, or Infinity.
function sunUntil(meadow: Meadow, done: () => boolean, most = 600 * SECOND): number {
  return ticksUntil(meadow, () => {
    if (meadow.weather === "clear") meadow.startWeather("sun");
    return done();
  }, most);
}

test("3.3 too much sun kept up dries the grass brown (the warning), then kills it back to dirt, below its floor", () => {
  const meadow = evenMeadow(0.55);
  for (let at = 0; at < meadow.grass.length; at += 1) meadow.grass[at] = meadow.capacity(at);
  const middle = cell(meadow, 8, 8);
  const lush = meadow.grass[middle]!;
  const warned = sunUntil(meadow, () => meadow.parched[middle]! > 0);
  assert.ok(warned > 2 * SPELL_SECONDS * SECOND && warned < Infinity, `not from one spell: kept up, the grass starts to dry out (${(warned / SECOND).toFixed(0)} s)`);
  assert.equal(meadow.cracked[middle], 1, "where the ground has cracked under the sun");
  assert.ok(meadow.grass[middle]! < lush - 0.2 && meadow.grass[middle]! > GRASS_FLOOR, `the grass browns as it dries, still alive (${meadow.grass[middle]})`);
  const died = sunUntil(meadow, () => meadow.grass[middle] === 0);
  assert.ok(died >= 30 * SECOND && died < Infinity, `kept up, it dies tens of seconds after the warning shows (${(died / SECOND).toFixed(0)} s)`);
  assert.ok(meadow.grass[middle]! < GRASS_FLOOR, "sun-killed grass is gone, below the floor grazing leaves");
  assert.equal(meadow.ground[middle], 0, "back to dirt");
  assert.equal(meadow.parched[middle], 0);
  for (let spell = 0; spell < 10; spell += 1) {
    meadow.startWeather("rain");
    run(meadow, SPELL_SECONDS * SECOND);
  }
  assert.equal(meadow.grass[middle], 0, "rain on dead dirt brings no grass back by itself");
});

test("3.3 rain during the warning saves the drying grass, and it greens again", () => {
  const meadow = evenMeadow(0.55);
  for (let at = 0; at < meadow.grass.length; at += 1) meadow.grass[at] = meadow.capacity(at);
  const middle = cell(meadow, 8, 8);
  sunUntil(meadow, () => meadow.parched[middle]! >= 0.5);
  const lowest = { grass: meadow.grass[middle]! };
  const saved = ticksUntil(meadow, () => {
    if (meadow.weather === "clear") meadow.startWeather("rain");
    lowest.grass = Math.min(lowest.grass, meadow.grass[middle]!);
    return meadow.parched[middle] === 0 && meadow.grass[middle]! > 0.6 && meadow.ground[middle]! > 0.8;
  }, 600 * SECOND);
  assert.ok(saved < Infinity, "kept raining, the warning passes, its ground greens and the grass grows lush again");
  assert.ok(lowest.grass >= GRASS_FLOOR, `it never died (${lowest.grass})`);
});

test("3.3 sun on its own, with the ground not cracked, and cracked ground with no sun, never kill grass", () => {
  const sunny = evenMeadow(0.55);
  sunny.restWater.fill(0.55);
  for (let at = 0; at < 200 * SECOND; at += 1) {
    sunny.warmth.fill(5);
    sunny.water.fill(0.55);
    sunny.tick();
  }
  assert.ok(sunny.parched.every((dry) => dry === 0), "warm, well-watered ground never parches");
  const dry = evenMeadow(0.05);
  run(dry, 200 * SECOND);
  assert.ok(dry.cracked.every((c) => c === 1), "the ground cracks");
  assert.ok(dry.grass.every((grass) => grass >= GRASS_FLOOR), "but with no sun on it, its grass keeps its floor");
});

test("2.3 grass killed back to dirt by the sun grows again where she greens it", () => {
  const meadow = evenMeadow(0.55);
  for (let at = 0; at < meadow.grass.length; at += 1) meadow.grass[at] = meadow.capacity(at);
  const middle = cell(meadow, 8, 8);
  sunUntil(meadow, () => meadow.grass[middle] === 0);
  sunUntil(meadow, () => meadow.grass.every((grass) => grass === 0));
  meadow.water.fill(0.55);
  meadow.green(8.5, 8.5);
  run(meadow, 60 * SECOND);
  assert.ok(meadow.grass[middle]! > 0.6, `greened, the dirt grows lush grass again (${meadow.grass[middle]})`);
  assert.equal(meadow.grass[cell(meadow, 1, 1)], 0, "only where she greened");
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

test("rain from the weather controls falls on the whole forest for a spell, then the sky clears", () => {
  const meadow = evenMeadow(0.4);
  const corner = cell(meadow, 0, 0);
  const middle = cell(meadow, 8, 8);
  const far = cell(meadow, 15, 15);
  const held = meadow.capacity(corner);
  assert.equal(meadow.weather, "clear");
  meadow.startWeather("rain");
  assert.equal(meadow.weather, "rain");
  run(meadow, SPELL_SECONDS * SECOND - 1);
  assert.equal(meadow.weather, "rain", "it rains for the whole spell");
  for (const at of [corner, middle, far]) assert.ok(meadow.water[at]! > 0.4 + SPELL_WATER * 0.8, `every cell is wetter, the corners too (${meadow.water[at]})`);
  assert.ok(Math.abs(meadow.water[corner]! - meadow.water[middle]!) < 1e-6, "and evenly: no spot of hers is singled out");
  assert.ok(meadow.capacity(corner) > held, "the wetter ground can hold more grass everywhere");
  run(meadow, 1);
  assert.equal(meadow.weather, "clear", "then the sky clears");
  const after = meadow.water[corner]!;
  run(meadow, SECOND);
  assert.ok(meadow.water[corner]! < after, "and the forest slowly soaks back to its own level");
});

test("sun from the weather controls dries and warms the whole forest for a spell", () => {
  const meadow = evenMeadow(0.55);
  meadow.startWeather("sun");
  run(meadow, SECOND);
  for (const [x, y] of [[0, 0], [8, 8], [15, 3]] as const) assert.ok(meadow.warmth[cell(meadow, x, y)]! > 0, `warm at (${x}, ${y})`);
  run(meadow, SPELL_SECONDS * SECOND - SECOND);
  for (const [x, y] of [[0, 0], [8, 8], [15, 3]] as const) assert.ok(meadow.water[cell(meadow, x, y)]! < 0.55 - SPELL_WATER * 0.8, `dry at (${x}, ${y})`);
  assert.equal(meadow.weather, "clear");
});

test("choosing the weather again keeps it going; the other one takes over; starting over clears the sky", () => {
  const meadow = evenMeadow(0.4);
  meadow.startWeather("rain");
  run(meadow, (SPELL_SECONDS - 1) * SECOND);
  meadow.startWeather("rain");
  run(meadow, 2 * SECOND);
  assert.equal(meadow.weather, "rain", "a second tap keeps it raining");
  meadow.startWeather("sun");
  assert.equal(meadow.weather, "sun", "sun takes over from rain");
  const wet = meadow.water[0]!;
  run(meadow, SECOND);
  assert.ok(meadow.water[0]! < wet, "and dries the forest");
  meadow.reset(1);
  assert.equal(meadow.weather, "clear");
});

test("too much rain floods the forest slowly and visibly, and it soaks away again once the sky clears", () => {
  const meadow = evenMeadow(0.55);
  const spells = ticksUntil(meadow, () => {
    if (meadow.weather === "clear") meadow.startWeather("rain");
    return meadow.puddle.every((wet) => wet === 1);
  });
  assert.ok(spells > 3 * SPELL_SECONDS * SECOND, `not from one shower: kept raining, the whole forest puddles (${(spells / SECOND).toFixed(0)} s)`);
  const dried = ticksUntil(meadow, () => meadow.weather === "clear" && meadow.puddle.every((wet) => wet === 0));
  assert.ok(dried > 10 * SECOND && dried < Infinity, `left alone, the puddles soak away, slowly (${(dried / SECOND).toFixed(0)} s)`);
});
