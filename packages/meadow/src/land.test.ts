import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { DIRT_HALF } from "./dirt.ts";
import { createMeadow, GREEN_GROUND, GROUND_WET, SPELL_SECONDS, type Meadow } from "./meadow.ts";
import { heightAt, POOL_DRY, POOL_MOST, STREAM_RADIUS, waterDistance } from "./water.ts";

// Light water and terrain (ADR-0038 D5): the land has gentle heights, rain runs down to its lowest connected ground and
// pools there as thin water that dries very slowly, and a thin stream flows in from one edge with green round it.

const MINUTE = 60 * TICK_HZ;

function run(meadow: Meadow, ticks: number): void {
  for (let t = 0; t < ticks; t += 1) meadow.tick();
}

function rain(meadow: Meadow, spells: number): void {
  for (let spell = 0; spell < spells; spell += 1) {
    meadow.startWeather("rain");
    run(meadow, SPELL_SECONDS * TICK_HZ);
  }
}

const pooled = (meadow: Meadow): number => meadow.pools.length;

test("every ground cell has a height: a gentle land of low hollows and slight rises, the same every game", () => {
  const meadow = createMeadow({ seed: 3 });
  const half = meadow.size / 2;
  const land: number[] = [];
  let steepest = 0;
  for (let y = 0; y < meadow.size; y += 1) {
    for (let x = 0; x < meadow.size; x += 1) {
      if (Math.abs(x + 0.5 - half) > DIRT_HALF || Math.abs(y + 0.5 - half) > DIRT_HALF) continue;
      const cell = y * meadow.size + x;
      land.push(meadow.height[cell]!);
      assert.equal(meadow.height[cell], Math.fround(heightAt(x + 0.5 - half, y + 0.5 - half)), "the land's own shape, not the seed's");
      if (x + 1 < meadow.size) steepest = Math.max(steepest, Math.abs(meadow.height[cell + 1]! - meadow.height[cell]!));
    }
  }
  assert.ok(Math.max(...land) - Math.min(...land) > 0.3, "it has hollows and rises");
  assert.ok(steepest < 0.2, `gently: no cell stands far above the next (${steepest.toFixed(3)})`);
  assert.ok(meadow.hollows.length >= 4, `a handful of hollows over the land (${meadow.hollows.length})`);
  for (const hollow of meadow.hollows) {
    const [x, y] = [hollow % meadow.size, Math.floor(hollow / meadow.size)];
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]] as const) assert.ok(meadow.height[(y + dy) * meadow.size + x + dx]! > meadow.height[hollow]!, "each hollow is low ground");
  }
});

test("a thin stream flows in from one edge of the land, open water from the start, with green round it", () => {
  const meadow = createMeadow({ seed: 5 });
  const half = meadow.size / 2;
  const stream = meadow.stream!;
  assert.ok(stream.radius === STREAM_RADIUS && STREAM_RADIUS < 0.6, "thin");
  const [sx, sy] = [stream.points[0]! - half, stream.points[1]! - half];
  assert.ok(Math.max(Math.abs(sx), Math.abs(sy)) > DIRT_HALF - 2, "it rises at the land's edge");
  const [ex, ey] = [stream.points.at(-2)!, stream.points.at(-1)!];
  assert.ok(Math.hypot(ex - half, ey - half) < 10, "and runs into her part of the forest");
  assert.ok(meadow.allWater.includes(stream), "it is water the forest holds");
  let [open, green, near] = [0, 0, 0];
  for (let cell = 0; cell < meadow.size ** 2; cell += 1) {
    const away = waterDistance([stream], (cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5);
    if (away <= 0) {
      open += 1;
      assert.equal(meadow.open[cell], 1, "the stream's cells are open water");
    } else if (away < 1.5) {
      near += 1;
      if (meadow.ground[cell]! >= GREEN_GROUND) green += 1;
    }
  }
  assert.ok(open >= 10, `a stream, not a puddle (${open} cells)`);
  assert.ok(green / near > 0.8, `green round it from the start (${green} of ${near})`);
});

test("the stream never dries, and keeps the ground beside it wet and green", () => {
  const meadow = createMeadow({ seed: 5 });
  const opened = meadow.open.slice();
  meadow.water.fill(0.3);
  meadow.restWater.fill(0.3);
  for (let t = 0; t < 4; t += 1) {
    meadow.startWeather("sun");
    run(meadow, 2 * MINUTE);
  }
  const stream = meadow.stream!;
  // A cell of the stream on the land, past its middle.
  const cell = opened.findLastIndex((open, cell) => open === 1 && Math.abs((cell % meadow.size) - meadow.size / 2) < 12);
  assert.ok(cell >= 0 && waterDistance([stream], (cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5) <= 0);
  assert.equal(meadow.open[cell], 1, "still open water after long sun");
  const beside = cell + 2;
  assert.ok(meadow.water[beside]! > GROUND_WET, `the ground beside it is wet (${meadow.water[beside]!.toFixed(2)})`);
  assert.ok(meadow.ground[beside]! >= GREEN_GROUND, "and green");
});

test("rain runs down to the lowest connected ground: it pools in the hollows as thin water, low ground first", () => {
  const meadow = createMeadow({ seed: 2 });
  assert.equal(pooled(meadow), 0, "a fresh forest has no pools");
  rain(meadow, 1);
  assert.ok(pooled(meadow) > 0, "one rain pools water");
  for (const pool of meadow.pools) {
    const cell = Math.floor(pool.points[1]!) * meadow.size + Math.floor(pool.points[0]!);
    assert.equal(meadow.open[cell], 1, "a pooled cell is open water");
  }
  // Every hollow that holds water holds it in its lowest cell, and each pooled cell is lower than the dry ground round
  // its pool it could have spread to.
  for (const hollow of meadow.hollows) {
    const [hx, hy] = [(hollow % meadow.size) + 0.5, Math.floor(hollow / meadow.size) + 0.5];
    const mine = meadow.pools.filter((pool) => Math.hypot(pool.points[0]! - hx, pool.points[1]! - hy) < 4);
    if (mine.length === 0) continue;
    assert.ok(mine.some((pool) => pool.points[0] === hx && pool.points[1] === hy), "the hollow itself fills first");
  }
  // The pools lie in low ground: on average well below the land's.
  const heights = meadow.pools.map((pool) => meadow.height[Math.floor(pool.points[1]!) * meadow.size + Math.floor(pool.points[0]!)]!);
  const land = meadow.height.reduce((sum, height) => sum + height, 0) / meadow.height.length;
  assert.ok(heights.reduce((sum, height) => sum + height, 0) / heights.length < land, "pooled in low ground");
});

test("water stays thin: rain kept up fills each hollow only so far, never flooding the forest", () => {
  const meadow = createMeadow({ seed: 2 });
  rain(meadow, 30);
  assert.ok(pooled(meadow) <= meadow.hollows.length * POOL_MOST, `at most ${POOL_MOST} cells a hollow (${pooled(meadow)})`);
  const half = meadow.size / 2;
  let [land, wet] = [0, 0];
  for (let cell = 0; cell < meadow.size ** 2; cell += 1) {
    if (Math.abs((cell % meadow.size) + 0.5 - half) > DIRT_HALF || Math.abs(Math.floor(cell / meadow.size) + 0.5 - half) > DIRT_HALF) continue;
    land += 1;
    wet += meadow.open[cell]!;
  }
  assert.ok(wet / land < 0.08, `the water stays a thin part of the land (${wet} of ${land} cells)`);
});

// Mick (voice.note_07a3646ccda7): "make the drying up really really slow ... you just want to make it rain every once
// in a while": one spell of rain's pools outlast a play session, shrinking as they go.
test("a pool dries really, really slowly, visibly shrinking: one spell's pools still there fifteen minutes on, and gone in the end", () => {
  const meadow = createMeadow({ seed: 2 });
  rain(meadow, 1);
  const full = pooled(meadow);
  assert.ok(full > 0);
  run(meadow, 15 * MINUTE);
  const later = pooled(meadow);
  assert.ok(later > 0 && later < full, `fifteen minutes on, smaller but still there (${full} then ${later})`);
  assert.ok(POOL_DRY <= 1 / 300, "no faster than a cell of water every five minutes");
  run(meadow, 15 * MINUTE);
  assert.equal(pooled(meadow), 0, "dried up in the end");
  assert.ok(meadow.allWater.length === 1, "only the stream is left");
});

test("pools keep clear of what stands: no pool covers a plant, and the ground round a pool is fed", () => {
  const meadow = createMeadow({ seed: 2, growing: false });
  const hollow = meadow.hollows[0]!;
  const [hx, hy] = [(hollow % meadow.size) + 0.5, Math.floor(hollow / meadow.size) + 0.5];
  meadow.standStill([{ x: hx, y: hy, radius: 0.3 }]);
  rain(meadow, 3);
  assert.ok(meadow.pools.every((pool) => waterDistance([pool], hx, hy) > 0.3), "the hollow under the rock holds no water");
  const other = meadow.pools[0]!;
  const beside = Math.floor(other.points[1]!) * meadow.size + Math.floor(other.points[0]! + 1);
  if (meadow.open[beside] === 0) assert.ok(meadow.fed[beside]! > 0, "the ground beside a pool is fed by it");
});

test("the rabbits drink at any water: the nearest water is the stream in a fresh forest", () => {
  const meadow = createMeadow({ seed: 2 });
  const stream = meadow.stream!;
  const shore = meadow.nearestWater(stream.points.at(-2)! + 3, stream.points.at(-1)!);
  assert.ok(shore !== undefined && shore.distance < 3.1, "the stream's end is the water nearby");
});

test("starting over empties the pools; the stream and the land stay", () => {
  const meadow = createMeadow({ seed: 2 });
  rain(meadow, 2);
  assert.ok(pooled(meadow) > 0);
  const heights = meadow.height.slice();
  meadow.reset(4);
  assert.equal(pooled(meadow), 0);
  assert.deepEqual(meadow.height, heights);
  assert.equal(meadow.allWater.length, 1);
  assert.equal(meadow.open.filter((open) => open === 1).length > 0, true, "the stream is still open water");
});
