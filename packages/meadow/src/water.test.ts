import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, GRASS_FLOOR, GROUND_DRY, GROUND_WET, type Meadow } from "./meadow.ts";
import { POND_RADIUS, RIVER_REACH, WATERS_MOST, waterDistance } from "./water.ts";

const MINUTE = 60 * TICK_HZ;

function run(meadow: Meadow, ticks: number): void {
  for (let t = 0; t < ticks; t += 1) meadow.tick();
}

// A dry meadow: every cell resting at dry water in good sun, its ground all green, so left alone it browns.
function dryForest(): Meadow {
  const meadow = createMeadow({ seed: 1, size: 32, landWater: false });
  meadow.water.fill(0.25);
  meadow.restWater.fill(0.25);
  meadow.sun.fill(0.6);
  meadow.ground.fill(1);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  return meadow;
}

const cellOf = (meadow: Meadow, x: number, y: number) => Math.floor(y) * meadow.size + Math.floor(x);

test("her water tap on dry land, away from any water, makes a little pond there: open water in a disc", () => {
  const meadow = dryForest();
  assert.equal(meadow.makeWater(10.5, 10.5), "pond");
  assert.equal(meadow.waters.length, 1);
  assert.equal(meadow.open[cellOf(meadow, 10.5, 10.5)], 1, "the cell she tapped is open water");
  assert.equal(meadow.open[cellOf(meadow, 11.5, 10.5)], 1, "and the cells beside it");
  assert.equal(meadow.open[cellOf(meadow, 10.5 + POND_RADIUS + 1, 10.5)], 0, "a little pond: a cell or so either way, no more");
  assert.ok(waterDistance(meadow.waters, 10.5, 10.5) < 0, "inside the water");
  assert.ok(Math.abs(waterDistance(meadow.waters, 10.5 + POND_RADIUS, 10.5)) < 1e-6, "its edge a pond's radius out");
});

test("a second water tap near her water makes a stretch of river running from it to her tap", () => {
  const meadow = dryForest();
  meadow.makeWater(10.5, 10.5);
  const to = [10.5 + POND_RADIUS + RIVER_REACH - 1, 12.5] as const;
  assert.equal(meadow.makeWater(...to), "river");
  assert.equal(meadow.waters.length, 2);
  const river = meadow.waters[1]!;
  assert.ok(river.points.length >= 8, "a stretch of river, drawn along many points");
  assert.ok(river.radius < POND_RADIUS / 1.5, "narrower than a pond");
  assert.ok(waterDistance([meadow.waters[0]!], river.points[0]!, river.points[1]!) <= 0, "it starts in her pond");
  assert.ok(Math.hypot(river.points.at(-2)! - to[0], river.points.at(-1)! - to[1]) < 1e-6, "and runs to where she tapped");
  assert.equal(meadow.open[cellOf(meadow, ...to)], 1);
  // Its course meanders a little: not every point lies on the straight line between its ends.
  const [ax, ay, bx, by] = [river.points[0]!, river.points[1]!, to[0], to[1]];
  const off = (k: number) => Math.abs((bx - ax) * (ay - river.points[k + 1]!) - (ax - river.points[k]!) * (by - ay)) / Math.hypot(bx - ax, by - ay);
  assert.ok(Math.max(...Array.from({ length: river.points.length / 2 }, (_, k) => off(2 * k))) > 0.2, "it meanders");

  // Further from any water than a river reaches, a tap makes another pond.
  assert.equal(meadow.makeWater(28.5, 28.5), "pond");
  // On her water itself, a tap makes nothing more.
  assert.equal(meadow.makeWater(10.5, 10.5), undefined);
  assert.equal(meadow.waters.length, 3);
});

test("water never covers anything she planted: a pond shrinks to keep clear of a plant, a river stops short of one", () => {
  const meadow = dryForest();
  meadow.plant(11.6, 10.5);
  assert.equal(meadow.makeWater(10, 10.5), "pond");
  assert.ok(waterDistance(meadow.waters, 11.6, 10.5) > 0.3, "the plant stands clear of the pond");
  assert.equal(meadow.makeWater(11.6, 10.6), undefined, "a tap right on the plant makes no water");
  const flowers = meadow.flowerCount;
  meadow.plant(10, 14.5);
  assert.equal(meadow.makeWater(10, 17), "river");
  assert.ok(waterDistance(meadow.waters, 10, 14.5) > 0.3, "the river stopped short of the plant in its way");
  assert.equal(meadow.flowerCount, flowers + 1, "and no plant is lost");
  const ashore = meadow.plant(10, 10.5);
  assert.ok(waterDistance(meadow.waters, meadow.flowerX[ashore]!, meadow.flowerY[ashore]!) > 0, "nothing is planted in open water: a tap on it plants on the shore");
});

test("open water keeps the ground round it green: the fade stops near it, while a dry corner browns", () => {
  const meadow = dryForest();
  meadow.makeWater(8.5, 8.5);
  run(meadow, 6 * MINUTE);
  const near = cellOf(meadow, 8.5 + POND_RADIUS + 1, 8.5);
  const further = cellOf(meadow, 8.5 + POND_RADIUS + 3, 8.5);
  const corner = cellOf(meadow, 28.5, 28.5);
  assert.ok(meadow.water[near]! > GROUND_WET, `ground beside the pond is fed wet (${meadow.water[near]!.toFixed(2)})`);
  assert.ok(meadow.water[further]! >= GROUND_DRY - 0.02, `a few cells out it is still fed (${meadow.water[further]!.toFixed(2)})`);
  assert.ok(meadow.ground[near]! > 0.98, `the ground beside the pond stays green (${meadow.ground[near]!.toFixed(2)})`);
  assert.ok(meadow.ground[further]! > 0.9, `and a few cells out (${meadow.ground[further]!.toFixed(2)})`);
  assert.ok(meadow.ground[corner]! < 0.75, `while the dry corner browns (${meadow.ground[corner]!.toFixed(2)})`);
});

test("water greens browned ground back round it, and feeds the plants there: they grow where they would not", () => {
  const meadow = dryForest();
  meadow.ground.fill(0.3);
  const flower = meadow.plant(8.5 + POND_RADIUS + 0.8, 8.5);
  const thirsty = meadow.plant(26.5, 26.5);
  meadow.makeWater(8.5, 8.5);
  run(meadow, 3 * MINUTE);
  const beside = cellOf(meadow, 8.5 + POND_RADIUS + 0.8, 8.5);
  assert.ok(meadow.ground[beside]! > 0.6, `brown ground beside the pond greens again (${meadow.ground[beside]!.toFixed(2)})`);
  assert.equal(meadow.flowerGrowth[flower], 1, "a plant by the water grows to bloom");
  assert.equal(meadow.flowerGrowth[thirsty], 0, "one in the dry corner has not grown");
});

test("open water grows no grass, never puddles or cracks, and starting over takes it all away", () => {
  const meadow = dryForest();
  meadow.makeWater(10.5, 10.5);
  const pond = cellOf(meadow, 10.5, 10.5);
  for (let t = 0; t < 4; t += 1) meadow.startWeather("rain"), run(meadow, 8 * TICK_HZ);
  assert.equal(meadow.grass[pond], GRASS_FLOOR, "no grass grows in the water, so the rabbits graze round it");
  assert.equal(meadow.puddle[pond], 0);
  assert.equal(meadow.cracked[pond], 0);
  meadow.reset(1);
  assert.equal(meadow.waters.length, 0);
  assert.ok(meadow.open.every((open) => open === 0));
});

test("the nearest water to a point, for a rabbit to drink at", () => {
  const meadow = dryForest();
  assert.equal(meadow.nearestWater(5, 5), undefined, "no water yet");
  meadow.makeWater(10.5, 10.5);
  const shore = meadow.nearestWater(5, 10.5)!;
  assert.ok(Math.abs(shore.x - (10.5 - POND_RADIUS)) < 1e-6 && Math.abs(shore.y - 10.5) < 1e-6, `the near edge of the pond (${shore.x}, ${shore.y})`);
  assert.ok(Math.abs(shore.distance - (5.5 - POND_RADIUS)) < 1e-6);
});

test(`she can make up to ${WATERS_MOST} ponds and rivers; past that, a tap makes no more water`, () => {
  const meadow = createMeadow({ seed: 1, size: 48 });
  let made = 0;
  for (let y = 2.5; y < 48; y += 6) for (let x = 2.5; x < 48; x += 6) if (meadow.makeWater(x, y) !== undefined) made += 1;
  assert.equal(made, WATERS_MOST);
  assert.equal(meadow.waters.length, WATERS_MOST);
});

test("water keeps clear of the forest's still things too (its trees, rocks and logs), and they stay through a start-over", () => {
  const meadow = dryForest();
  meadow.standStill([{ x: 12, y: 10.5, radius: 0.3 }]);
  assert.equal(meadow.makeWater(10.5, 10.5), "pond");
  assert.ok(waterDistance(meadow.waters, 12, 10.5) > 0.3, "the pond shrank clear of the rock");
  assert.equal(meadow.makeWater(12, 10.6), undefined, "a tap right on it makes no water");
  meadow.reset(1);
  assert.equal(meadow.makeWater(11.9, 10.5), undefined, "and it still stands after starting over");
});
