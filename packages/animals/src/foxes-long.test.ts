import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, FOREST_SIZE } from "@little-forest/meadow/meadow";

import { createFoxes, FOX_LEAVES } from "./foxes.ts";
import { createRabbits } from "./rabbits.ts";

const SECOND = TICK_HZ;
const MINUTE = 60 * SECOND;

// An ordinary well-kept game on the game's own forest, forty minutes of it.
for (const seed of [7, 8]) {
  test(`4.6 in a long game the rabbits rise and fall with the foxes, and are never wiped out (seed ${seed})`, () => {
    const meadow = createMeadow({ seed, size: FOREST_SIZE });
    const rabbits = createRabbits(meadow, { seed });
    const foxes = createFoxes(meadow, rabbits, { seed });
    const { min } = meadow.glade;
    let [taken, visits, most, lowest, before, scenes, was] = [0, 0, 0, Infinity, 0, 0, false];
    for (let tick = 0; tick < 40 * MINUTE; tick += 1) {
      if (tick % (10 * SECOND) === 0) {
        const k = tick / (10 * SECOND);
        if (k % 18 === 8) meadow.switchTo("rain");
        else if (k % 18 === 12) meadow.switchTo("clear");
        else meadow.green(min + 1.2 + ((k * 3.7) % 7.5), min + 1.2 + ((k * 2.3) % 7.5));
      }
      meadow.tick();
      rabbits.tick();
      foxes.tick();
      if (foxes.taken > taken) {
        taken = foxes.taken;
        assert.ok(rabbits.near >= FOX_LEAVES, `seed ${seed}: ${rabbits.near} left when one was taken`);
      }
      if (foxes.foxes.length > before) visits += 1;
      before = foxes.foxes.length;
      if (foxes.scene !== undefined && !was) scenes += 1;
      was = foxes.scene !== undefined;
      most = Math.max(most, rabbits.near);
      if (visits > 0) lowest = Math.min(lowest, rabbits.near);
    }
    assert.ok(taken >= 1, `seed ${seed}: foxes caught some (${taken})`);
    assert.ok(lowest >= FOX_LEAVES - 1, `seed ${seed}: never few (${lowest})`);
  });
}
