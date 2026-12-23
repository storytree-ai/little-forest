import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, GRASS_FLOOR, GROUND_DRY, GROUND_WET, type Meadow } from "./meadow.ts";
import { BRUSH_REACH, LAND_STEP, STREAM_SURFACE } from "./terrain.ts";
import { POOL_CELL } from "./water.ts";

// Dig (ADR-0038 D5, ADR-0039; Mick, voice.note_bdc3cb7e8dc9: "make it a small radius ... watering holes are thin";
// voice.note_84d6f4bddff4: "we should be lowering and, and raising the topology"): a tap lowers the land at her cell, a
// small hole, deeper with each tap; water runs into it as it runs into any low ground, and dries very slowly. Dug beside
// the stream it fills from it, so a line of holes dug out from the stream is a thin channel.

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

// A little water hole at (x, y): dug twice, and a shower over it, run in.
function waterHole(meadow: Meadow, x: number, y: number): void {
  assert.ok(meadow.lower(x, y) && meadow.lower(x, y), "dug");
  meadow.rain(x, y);
  run(meadow, 10 * TICK_HZ);
}

const cellOf = (meadow: Meadow, x: number, y: number) => Math.floor(y) * meadow.size + Math.floor(x);
const openCells = (meadow: Meadow) => meadow.open.reduce((sum, open) => sum + open, 0);

test("a dig tap lowers the land round her cell, further with each tap, dry until water runs in", () => {
  const meadow = dryForest();
  const cell = cellOf(meadow, 10.3, 10.8);
  const [before, changes] = [meadow.height[cell]!, meadow.landChanges];
  assert.equal(meadow.lower(10.3, 10.8), true);
  assert.ok(meadow.height[cell]! < before - 0.75 * LAND_STEP, "its ground is a step lower");
  assert.ok(meadow.landChanges > changes, "and the land is drawn again");
  assert.ok(Math.abs(meadow.heightAt(10.5, 10.5) - meadow.height[cell]!) < 1e-6, "things stand at its height");
  assert.equal(meadow.lower(10.6, 10.4), true, "another tap there lowers it further");
  assert.ok(meadow.height[cell]! < before - 1.5 * LAND_STEP);
  assert.equal(openCells(meadow), 0, "no water in it yet");
});

// Mick (voice.note_07a3646ccda7): "make the drying up really really slow ... you just want to make it rain every once
// in a while": rain's water in her hole outlasts a play session.
test("rain over her hole runs into it and stands there, and dries really, really slowly: fifteen minutes on, it still holds water", () => {
  const meadow = dryForest();
  const cell = cellOf(meadow, 10.5, 10.5);
  waterHole(meadow, 10.5, 10.5);
  assert.equal(meadow.open[cell], 1, "the shower runs into it");
  for (let other = 0; other < meadow.depth.length; other += 1) assert.ok(meadow.depth[other]! <= meadow.depth[cell]!, "and stands deepest in it");
  run(meadow, 15 * MINUTE);
  assert.equal(meadow.open[cell], 1, "fifteen minutes on, it still holds water");
  run(meadow, 40 * MINUTE);
  assert.equal(meadow.open[cell], 0, "left long enough with no rain, it dries");
  meadow.rain(10.5, 10.5);
  run(meadow, 10 * TICK_HZ);
  assert.equal(meadow.open[cell], 1, "and rain fills it again");
});

test("ground lowered beside the stream fills from it, and lowered on out from it makes a channel that stays full", () => {
  const meadow = createMeadow({ seed: 1, growing: false });
  const stream = meadow.stream!;
  const [ex, ey] = [stream.points.at(-2)!, stream.points.at(-1)!];
  const [px, py] = [stream.points.at(-4)!, stream.points.at(-3)!];
  const [dx, dy] = [(ex - px) / Math.hypot(ex - px, ey - py), (ey - py) / Math.hypot(ex - px, ey - py)];
  const before = meadow.open.slice();
  const dug: number[] = [];
  for (let k = 1; k <= 4; k += 1) {
    const [x, y] = [ex + dx * k, ey + dy * k];
    const cell = cellOf(meadow, x, y);
    if (dug.includes(cell) || meadow.bed[cell] === 1) continue;
    for (let tap = 0; tap < 3; tap += 1) assert.equal(meadow.lower(x, y), true, `dug ${k} out from the stream`);
    assert.ok(meadow.height[cell]! < STREAM_SURFACE, "down below the stream's water");
    dug.push(cell);
    run(meadow, 5 * TICK_HZ);
    assert.equal(meadow.open[cell], 1, `it fills from the stream (${k} out)`);
  }
  assert.ok(dug.length >= 3);
  run(meadow, 10 * MINUTE);
  for (const cell of dug) assert.equal(meadow.open[cell], 1, "with no rain for ten minutes, the channel off the stream stays full");
  for (let cell = 0; cell < before.length; cell += 1) {
    if (meadow.open[cell] === 0 || before[cell] === 1) continue;
    const away = Math.min(...dug.map((at) => Math.hypot((cell % meadow.size) - (at % meadow.size), Math.floor(cell / meadow.size) - Math.floor(at / meadow.size))));
    assert.ok(away < BRUSH_REACH, `the water stays in the ground she lowered (open ${away.toFixed(1)} cells off it)`);
  }
});

test("she never digs under anything she planted, a still thing or a burrow, nor in the stream", () => {
  const meadow = dryForest();
  meadow.plant(11.5, 10.5);
  meadow.standStill([{ x: 14.5, y: 10.5, radius: 0.3 }]);
  meadow.dig(17.5, 10.5);
  assert.equal(meadow.lower(11.5, 10.5), false, "not under her plant");
  assert.equal(meadow.lower(14.6, 10.4), false, "not under a rock");
  assert.equal(meadow.lower(17.5, 10.5), false, "not under a burrow");
  const game = createMeadow({ seed: 1, growing: false });
  const [sx, sy] = [game.stream!.points[40]!, game.stream!.points[41]!];
  assert.equal(game.lower(sx, sy), false, "not in the stream");
  assert.equal(game.raise(sx, sy), false, "nor a hill in it");
  // Nothing is planted in water.
  waterHole(meadow, 20.5, 20.5);
  const beside = meadow.plant(20.5, 20.5);
  assert.equal(meadow.open[cellOf(meadow, meadow.flowerX[beside]!, meadow.flowerY[beside]!)], 0, "a tap on the water plants beside it");
  // And the still things stay through a start-over.
  meadow.reset(1);
  assert.equal(meadow.lower(14.5, 10.5), false, "the rock still stands after starting over");
});

test("a raise tap lifts the land at her cell into a round hill, higher with each tap", () => {
  const meadow = dryForest();
  const cell = cellOf(meadow, 16.5, 16.5);
  const before = meadow.height[cell]!;
  for (let tap = 0; tap < 3; tap += 1) assert.equal(meadow.raise(16.5, 16.5), true);
  assert.ok(meadow.height[cell]! > before + 2 * LAND_STEP, `a hill (${(meadow.height[cell]! - before).toFixed(2)} up)`);
  assert.ok(meadow.heightAt(16.5, 16.5) > meadow.heightAt(18.5, 16.5), "highest where she tapped");
});

test("open water keeps the ground round it green: the fade stops near it, while a dry corner browns", () => {
  const meadow = dryForest();
  waterHole(meadow, 8.5, 8.5);
  run(meadow, 4 * MINUTE);
  const near = cellOf(meadow, 8.5 + POOL_CELL + 0.5, 8.5);
  const further = cellOf(meadow, 8.5 + POOL_CELL + 2.5, 8.5);
  const corner = cellOf(meadow, 28.5, 28.5);
  assert.ok(meadow.water[near]! > GROUND_WET, `ground beside the hole is fed wet (${meadow.water[near]!.toFixed(2)})`);
  assert.ok(meadow.water[further]! >= GROUND_DRY - 0.02, `a few cells out it is still fed (${meadow.water[further]!.toFixed(2)})`);
  assert.ok(meadow.ground[near]! > 0.98, `the ground beside the hole stays green (${meadow.ground[near]!.toFixed(2)})`);
  assert.ok(meadow.ground[further]! > 0.9, `and a few cells out (${meadow.ground[further]!.toFixed(2)})`);
  assert.ok(meadow.ground[corner]! < 0.8, `while the dry corner browns (${meadow.ground[corner]!.toFixed(2)})`);
});

test("water greens browned ground back round it, and feeds the plants there: they grow where they would not", () => {
  const meadow = dryForest();
  meadow.ground.fill(0.3);
  const flower = meadow.plant(8.5 + POOL_CELL + 1.3, 8.5);
  const thirsty = meadow.plant(26.5, 26.5);
  waterHole(meadow, 8.5, 8.5);
  run(meadow, 3 * MINUTE);
  const beside = cellOf(meadow, 8.5 + POOL_CELL + 1.3, 8.5);
  assert.ok(meadow.ground[beside]! > 0.6, `brown ground beside the hole greens again (${meadow.ground[beside]!.toFixed(2)})`);
  assert.equal(meadow.flowerGrowth[flower], 1, "a plant by the water grows to bloom");
  assert.equal(meadow.flowerGrowth[thirsty], 0, "one in the dry corner has not grown");
});

test("open water grows no grass, never puddles or cracks, and starting over levels every hole", () => {
  const meadow = dryForest();
  const cell = cellOf(meadow, 10.5, 10.5);
  const height = meadow.height[cell];
  waterHole(meadow, 10.5, 10.5);
  for (let t = 0; t < 4; t += 1) meadow.startWeather("rain"), run(meadow, 8 * TICK_HZ);
  assert.equal(meadow.grass[cell], GRASS_FLOOR, "no grass grows in the water, so the rabbits graze round it");
  assert.equal(meadow.puddle[cell], 0);
  assert.equal(meadow.cracked[cell], 0);
  meadow.reset(1);
  assert.equal(meadow.height[cell], height, "the ground is as it was");
  assert.ok(meadow.open.every((open) => open === 0) && meadow.depth.every((depth) => depth === 0), "and dry");
});

test("the nearest water to a point, for a rabbit to drink at", () => {
  const meadow = dryForest();
  assert.equal(meadow.nearestWater(5, 5), undefined, "no water yet");
  meadow.lower(10.5, 10.5);
  assert.equal(meadow.nearestWater(5, 10.5), undefined, "a dry hole is no water");
  waterHole(meadow, 10.5, 10.5);
  const shore = meadow.nearestWater(5, 10.5)!;
  assert.ok(shore.distance > 3 && shore.distance < 5.5 - POOL_CELL + 1e-6, `the near edge of the water in the hole (${shore.distance.toFixed(2)} off)`);
  assert.ok(Math.hypot(shore.x - 10.5, shore.y - 10.5) < 2, `beside the hole (${shore.x.toFixed(2)}, ${shore.y.toFixed(2)})`);
});
