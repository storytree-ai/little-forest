import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, GRASS_FLOOR, GREEN_GROUND, type Meadow } from "./meadow.ts";

// Rain returns a desert by stages (ADR-0051 D10; Mick, voice.note_70af83e71050: "you get like things like mud and other
// things before you start getting growth"). Mud is wet earth, not the brown water that washing.ts calls mud.

function run(meadow: Meadow, seconds: number): void {
  for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) meadow.tick();
}

const cellAt = (meadow: Meadow, x: number, y: number): number => Math.floor(y) * meadow.size + Math.floor(x);

test("3.5 ADR-0051 D10 rain on desert shows mud, then first green, then grass, and only then plants", () => {
  const meadow = createMeadow({ seed: 5, size: 8, landWater: false, desert: true, flowering: false });
  const cell = cellAt(meadow, 4, 4);
  assert.equal(meadow.wetEarth[cell], 0, "dry sand is not mud");
  meadow.switchTo("rain");

  const seen = { mud: 0, firstGreen: 0, grass: 0, plant: 0 };
  for (let second = 1; second <= 8 * 60 && seen.plant === 0; second += 1) {
    run(meadow, 1);
    if (seen.mud === 0 && meadow.desert[cell] === 0 && meadow.wetEarth[cell]! > 0.8 && meadow.ground[cell] === 0) {
      seen.mud = second;
      assert.equal(meadow.grass[cell], GRASS_FLOOR, "mud has no grass yet");
      assert.equal(meadow.flowerCount, 0, "and no plants");
    }
    if (seen.firstGreen === 0 && meadow.ground[cell]! >= 0.2) {
      seen.firstGreen = second;
      assert.ok(meadow.ground[cell]! < GREEN_GROUND, "the first green is only a wash over the mud");
      assert.equal(meadow.grass[cell], GRASS_FLOOR, "grass has not started with it");
    }
    if (seen.grass === 0 && meadow.grass[cell]! > GRASS_FLOOR + 0.1) seen.grass = second;
    if (meadow.flowerCount > 0) seen.plant = second;
  }

  const said = `mud ${seen.mud}, first green ${seen.firstGreen}, grass ${seen.grass}, plant ${seen.plant} s`;
  assert.ok(seen.mud > 0, `the sand darkens to mud (${said})`);
  assert.ok(seen.firstGreen >= seen.mud + 15, `the mud holds before the first green (${said})`);
  assert.ok(seen.grass > seen.firstGreen, `grass follows the first green (${said})`);
  assert.ok(seen.plant > seen.grass, `plants come only after grass (${said})`);
});

test("3.5 ordinary wet dirt still stays bare; only ground recovering from desert or a flood passes through mud", () => {
  const dirt = createMeadow({ seed: 1, size: 8, landWater: false, drying: false });
  dirt.ground.fill(0);
  dirt.grass.fill(GRASS_FLOOR);
  dirt.water.fill(0.55);
  dirt.restWater.fill(0.55);
  dirt.switchTo("rain");
  run(dirt, 2 * 60);
  assert.ok(dirt.ground.every((ground) => ground === 0), "rain alone still does not seed ordinary dirt");
  assert.ok(dirt.wetEarth.every((mud) => mud === 0), "and it is not marked as recovering desert");

  const flood = createMeadow({ seed: 1, size: 24, landWater: false, growing: false, flowering: false });
  flood.ground.fill(1);
  flood.water.fill(0.55);
  flood.restWater.fill(0.55);
  for (let cell = 0; cell < flood.grass.length; cell += 1) flood.grass[cell] = flood.capacity(cell);
  const cell = cellAt(flood, 10, 10);
  flood.lower(10.5, 10.5);
  for (let shower = 0; shower < 8; shower += 1) flood.rain(10.5, 10.5);
  run(flood, 45);
  assert.equal(flood.ground[cell], 0, "the flood has bared the ground");
  assert.equal(flood.open[cell], 1);
  flood.depth.fill(0);
  flood.switchTo("rain");
  run(flood, 1);
  assert.equal(flood.open[cell], 0, "then the water drains");

  let muddy = false;
  for (let second = 0; second < 2 * 60 && !muddy; second += 1) {
    run(flood, 1);
    muddy = flood.wetEarth[cell]! > 0.8 && flood.ground[cell] === 0;
  }
  assert.ok(muddy, "the drained flood leaves soft wet earth before its green returns");
  assert.equal(flood.grass[cell], GRASS_FLOOR, "with no grass in the mud");
});
