import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { dirtAt } from "./dirt.ts";
import { BROWNING, createMeadow, DIRT_GROUND, GREEN_RADIUS, GROUND_DRY, GROUND_WET, type Meadow } from "./meadow.ts";

const MINUTE = 60 * TICK_HZ;

function run(meadow: Meadow, ticks: number): void {
  for (let t = 0; t < ticks; t += 1) meadow.tick();
}

// A meadow whose every cell rests at the same water, in good sun, its ground all one shade.
function evenGround(water: number, ground: number): Meadow {
  const meadow = createMeadow({ seed: 1, size: 8 });
  meadow.water.fill(water);
  meadow.restWater.fill(water);
  meadow.sun.fill(0.6);
  meadow.ground.fill(ground);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  return meadow;
}

test("ADR-0032 the living ground: a fresh forest's ground is green with brown dirt patches, where the dirt lies", () => {
  assert.ok(DIRT_GROUND <= BROWNING, "a dirt patch's grass is no more than browning ground's");
  const meadow = createMeadow({ seed: 7 });
  const half = meadow.size / 2;
  let [dirt, green] = [0, 0];
  for (let y = 0; y < meadow.size; y += 1) {
    for (let x = 0; x < meadow.size; x += 1) {
      const ground = meadow.ground[y * meadow.size + x]!;
      assert.ok(ground >= 0 && ground <= 1);
      const patch = dirtAt(x + 0.5 - half, y + 0.5 - half);
      if (patch > 0.9) assert.ok(ground <= DIRT_GROUND + 0.02, `a dirt patch is brownish, not green (${ground.toFixed(2)})`), (dirt += 1);
      if (ground > 0.9) green += 1;
    }
  }
  assert.ok(dirt > 20, `several cells of dirt (${dirt})`);
  assert.ok(green > meadow.grass.length / 2, `most of the forest is green (${green} of ${meadow.grass.length})`);
  const fresh = createMeadow({ seed: 7 });
  run(meadow, MINUTE);
  meadow.reset(7);
  assert.deepEqual(meadow.ground, fresh.ground, "starting over brings the same ground back");
});

test("ADR-0032 her tap greens the brown ground there, and greens it lush, never browning anything", () => {
  const meadow = evenGround(0.6, 0);
  const before = Float32Array.from(meadow.ground);
  meadow.green(4.5, 4.5);
  const middle = 4 * 8 + 4;
  assert.equal(meadow.ground[middle], 1, "the patch she tapped is green");
  assert.ok(meadow.ground[4 * 8 + 5] === 1 && meadow.ground[5 * 8 + 4] === 1, "and the ground just round it: a dirt patch's width");
  assert.ok(meadow.ground[5 * 8 + 6]! > 0 && meadow.ground[5 * 8 + 6]! < 1, "less so toward its edge");
  assert.equal(meadow.ground[0], 0, `ground further than ${GREEN_RADIUS} cells away is as it was`);
  assert.ok(meadow.grass[middle]! > 0.8 * meadow.capacity(middle), "its grass is lush at once, not straw");
  for (let cell = 0; cell < before.length; cell += 1) assert.ok(meadow.ground[cell]! >= before[cell]!, "no tap browns the ground");

  // A second tap on green ground leaves it green.
  meadow.green(4.5, 4.5);
  assert.equal(meadow.ground[middle], 1);
  // Off the meadow, nothing happens.
  meadow.green(-3, 20);
});

test("ADR-0008 without rain or water the ground fades to brown very, very slowly: over minutes, not seconds", () => {
  const dry = evenGround(0.25, 1);
  run(dry, 30 * TICK_HZ);
  assert.ok(dry.ground[0]! > 0.9, `half a minute dry and it is still green (${dry.ground[0]!.toFixed(3)})`);
  run(dry, MINUTE + 30 * TICK_HZ);
  assert.ok(dry.ground[0]! > 0.5, `two minutes dry and it is only browning (${dry.ground[0]!.toFixed(3)})`);
  run(dry, 4 * MINUTE);
  assert.ok(dry.ground[0]! < 0.2, `a corner left dry for six minutes has gone brown (${dry.ground[0]!.toFixed(3)})`);

  // Drier ground fades faster; ground with water enough holds its green; wet ground greens again by itself.
  const drier = evenGround(0.1, 1);
  const middling = evenGround((GROUND_DRY + 0.25) / 2, 1);
  run(drier, 2 * MINUTE);
  run(middling, 2 * MINUTE);
  assert.ok(drier.ground[0]! < middling.ground[0]!, "the drier the ground, the faster it fades");
  const watered = evenGround((GROUND_DRY + GROUND_WET) / 2, 1);
  run(watered, 10 * MINUTE);
  assert.equal(watered.ground[0], 1, "ground with water enough stays green");
  const held = evenGround((GROUND_DRY + GROUND_WET) / 2, 0.4);
  run(held, 10 * MINUTE);
  assert.ok(Math.abs(held.ground[0]! - 0.4) < 1e-6, "and part-brown ground there stays as it is");
  const wet = evenGround(GROUND_WET + 0.15, 0);
  run(wet, 5 * MINUTE);
  assert.ok(wet.ground[0]! > 0.5, `wet ground greens again by itself (${wet.ground[0]!.toFixed(2)})`);
});

test("ADR-0008 rain keeps the ground green: kept up, it greens what the dry had browned", () => {
  const meadow = evenGround(0.35, 0.5);
  const dry = evenGround(0.35, 0.5);
  for (let spell = 0; spell < 30; spell += 1) {
    if (meadow.weather === "clear") meadow.startWeather("rain");
    run(meadow, 8 * TICK_HZ);
  }
  run(dry, 4 * MINUTE);
  assert.ok(meadow.ground[0]! > 0.5, `four minutes of rain and the ground is greener (${meadow.ground[0]!.toFixed(2)})`);
  assert.ok(dry.ground[0]! < 0.5, `while left dry it browns (${dry.ground[0]!.toFixed(2)})`);
});

test("ADR-0032 grass on brown ground dies, so the rabbits find less to eat; greened again, it grows back", () => {
  const brown = evenGround(0.55, 0);
  const green = evenGround(0.55, 1);
  brown.grass.set(green.grass);
  assert.ok(brown.capacity(0) < 0.2 * green.capacity(0), `brown ground holds little grass (${brown.capacity(0).toFixed(2)} of ${green.capacity(0).toFixed(2)})`);
  run(brown, 2 * MINUTE);
  run(green, 2 * MINUTE);
  assert.ok(brown.grass[0]! < 0.35, `the grass on brown ground has died back (${brown.grass[0]!.toFixed(2)})`);
  assert.ok(green.grass[0]! > 0.8, `beside green ground's lush grass (${green.grass[0]!.toFixed(2)})`);
  brown.green(0.5, 0.5);
  run(brown, MINUTE);
  assert.ok(brown.grass[0]! > 0.8, `greened again, its grass is lush (${brown.grass[0]!.toFixed(2)})`);
});
