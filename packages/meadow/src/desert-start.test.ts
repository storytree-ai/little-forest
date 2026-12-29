import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, FOREST_SIZE, GRASS_FLOOR, type Meadow, RIVER_WOKEN, WOKEN_RADIUS } from "./meadow.ts";
import { TRICKLE } from "./river.ts";

const MIDDLE = FOREST_SIZE / 2;

// Every living cell, but for the river's bed.
function land(meadow: Meadow): number[] {
  const { minX, minY, maxX, maxY } = meadow.live;
  const cells: number[] = [];
  for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) if (!meadow.river!.within(x + 0.5, y + 0.5)) cells.push(y * meadow.size + x);
  return cells;
}
const within = (meadow: Meadow, radius: number): number[] => land(meadow).filter((cell) => Math.hypot((cell % meadow.size) + 0.5 - MIDDLE, Math.floor(cell / meadow.size) + 0.5 - MIDDLE) < radius);

test("3.5 3.6 the game's forest opens all desert, wherever she goes in it, its river nearly dry but there", () => {
  for (const seed of [1, 2, 7]) {
    const meadow = createMeadow({ seed, size: FOREST_SIZE, desert: true });
    const sand = (said: string): void => {
      for (const cell of land(meadow)) {
        assert.ok(meadow.desert[cell] === 1 && meadow.cracked[cell] === 1 && meadow.ground[cell] === 0 && meadow.grass[cell] === GRASS_FLOOR, `seed ${seed}, ${said}: cell ${cell} is desert`);
      }
    };
    sand("as it opens");
    assert.equal(meadow.flowerCount, 0);
    assert.ok(meadow.riverLevel < TRICKLE, "no more than a trickle");
    assert.ok(meadow.pools.length > 0 && meadow.pools.every(({ x, y }) => meadow.river!.within(x, y)), "which is all the water there is");
    for (let tick = 0; tick < 5 * TICK_HZ; tick += 1) meadow.tick();
    sand("left alone");
    for (let step = 0; step <= 60; step += 1) meadow.follow(MIDDLE, MIDDLE + step);
    sand("far off");
  }
});

test("3.6 it is the same land, desert or green: the heights, the river and where water rests", () => {
  const [sand, green] = [true, false].map((desert) => createMeadow({ seed: 5, size: FOREST_SIZE, desert })) as [Meadow, Meadow];
  assert.deepEqual(sand.height, green.height);
  assert.deepEqual(sand.restWater, green.restWater);
  sand.reset(6);
  assert.ok(land(sand).every((cell) => sand.desert[cell] === 1), "and started over it is desert again");
});

test("3.5 what her opening dance wakes is green to last, through minutes of sun, and is not counted as her greening", () => {
  for (const seed of [1, 2, 7]) {
    const meadow = createMeadow({ seed, size: FOREST_SIZE, desert: true });
    meadow.switchTo("clear");
    meadow.wake(MIDDLE, MIDDLE, WOKEN_RADIUS);
    assert.equal(meadow.greened, 0);
    for (let tick = 0; tick < 4 * 60 * TICK_HZ; tick += 1) meadow.tick();
    for (const cell of within(meadow, WOKEN_RADIUS - 2)) assert.ok(meadow.ground[cell]! > 0.8 && meadow.desert[cell] === 0, `seed ${seed}: green four minutes on (${meadow.ground[cell]})`);
    const near = new Set(within(meadow, WOKEN_RADIUS + 3));
    const beyond = land(meadow).filter((cell) => !near.has(cell));
    assert.ok(beyond.every((cell) => meadow.desert[cell] === 1), `seed ${seed}: and the desert round it is as it was`);
  }
});

test("3.6 the river comes down to a level at once, never lower, and is water to live by again", () => {
  const meadow = createMeadow({ seed: 7, size: FOREST_SIZE, desert: true });
  const [bank] = land(meadow).filter((cell) => meadow.river!.within((cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5, 1));
  assert.equal(meadow.fed[bank!], 0, "nearly dry, it feeds nothing");
  meadow.riseTo(RIVER_WOKEN);
  assert.equal(meadow.riverLevel, RIVER_WOKEN);
  assert.ok(meadow.fed[bank!]! > 0, "risen, it feeds its banks");
  meadow.riseTo(0.2);
  assert.equal(meadow.riverLevel, RIVER_WOKEN);
  meadow.tick();
  assert.ok(Math.max(...meadow.depth) > 0.4, "and stands so deep");
  for (let tick = 0; tick < 100 * TICK_HZ; tick += 1) meadow.tick();
  assert.equal(meadow.desert[bank!], 0, "and turns the desert beside it back");
});
