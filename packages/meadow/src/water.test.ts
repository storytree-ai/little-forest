import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, GRASS_FLOOR, GROUND_DRY, GROUND_WET, SPELL_SECONDS, type Meadow } from "./meadow.ts";
import { heightAt, HOLE_DEPTH, HOLE_RADIUS, HOLES_MOST, waterDistance } from "./water.ts";

// Dig (ADR-0038 D5; Mick, voice.note_bdc3cb7e8dc9: "make it a small radius ... watering holes are thin"): a tap digs a
// very small hole, one cell, that rain fills and that dries very slowly; dug from the stream it fills from it, so a
// line of holes dug out from the stream is a thin channel. The pond-and-river tap is gone.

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

// A little water hole at (x, y): dug, and a shower over it.
function waterHole(meadow: Meadow, x: number, y: number): void {
  assert.ok(meadow.digHole(x, y), "dug");
  meadow.rain(x, y);
}

const cellOf = (meadow: Meadow, x: number, y: number) => Math.floor(y) * meadow.size + Math.floor(x);
const openCells = (meadow: Meadow) => meadow.open.reduce((sum, open) => sum + open, 0);

test("a dig tap lowers the ground of the one cell she tapped: a very small hole, dry until it rains", () => {
  const meadow = dryForest();
  const cell = cellOf(meadow, 10.3, 10.8);
  const before = meadow.height[cell]!;
  assert.equal(meadow.digHole(10.3, 10.8), true);
  assert.equal(meadow.holes.length, 1);
  assert.ok(Math.abs(meadow.height[cell]! - (before - HOLE_DEPTH)) < 1e-6, "its ground is lower");
  assert.equal(meadow.height[cellOf(meadow, 11.5, 10.5)], Math.fround(heightAt(11.5 - 16, 10.5 - 16)), "the cell beside it keeps its height");
  const hole = meadow.holes[0]!;
  assert.deepEqual(hole.points, [10.5, 10.5], "in the middle of the cell she tapped");
  assert.ok(hole.radius === HOLE_RADIUS && HOLE_RADIUS <= 0.5, "about a cell across, no more");
  assert.equal(openCells(meadow), 0, "no water in it yet");
  assert.equal(meadow.digHole(10.6, 10.4), false, "a tap on her hole digs nothing more");
});

// Mick (voice.note_07a3646ccda7): "make the drying up really really slow ... you just want to make it rain every once
// in a while": one spell of rain keeps her hole wet well past a play session.
test("rain fills a hole she dug, and it dries really, really slowly: fifteen minutes on, it still holds water", () => {
  const meadow = dryForest();
  meadow.digHole(10.5, 10.5);
  const cell = cellOf(meadow, 10.5, 10.5);
  rain(meadow, 1);
  assert.equal(meadow.open[cell], 1, "one spell of rain fills it");
  assert.equal(openCells(meadow), 1, "and only it: the water stays in her hole");
  run(meadow, 15 * MINUTE);
  assert.equal(meadow.open[cell], 1, "fifteen minutes on, it still holds water");
  run(meadow, 10 * MINUTE);
  assert.equal(meadow.open[cell], 0, "left long enough with no rain, it dries");
  rain(meadow, 1);
  assert.equal(meadow.open[cell], 1, "and rain fills it again");
});

test("a hole dug beside the stream fills from it, and holes dug on out from it make a thin channel that stays full", () => {
  const meadow = createMeadow({ seed: 1, growing: false });
  const stream = meadow.stream!;
  const [ex, ey] = [stream.points.at(-2)!, stream.points.at(-1)!];
  const [px, py] = [stream.points.at(-4)!, stream.points.at(-3)!];
  const [dx, dy] = [(ex - px) / Math.hypot(ex - px, ey - py), (ey - py) / Math.hypot(ex - px, ey - py)];
  const before = openCells(meadow);
  const dug: number[] = [];
  for (let k = 1; k <= 4; k += 1) {
    const [x, y] = [ex + dx * k, ey + dy * k];
    if (dug.includes(cellOf(meadow, x, y))) continue;
    assert.equal(meadow.digHole(x, y), true, `dug ${k} out from the stream`);
    dug.push(cellOf(meadow, x, y));
    meadow.tick();
    assert.equal(meadow.open[cellOf(meadow, x, y)], 1, `it fills from the stream at once (${k} out)`);
  }
  for (const body of meadow.holes) assert.equal(body.points.length, 4, "each runs from the water it was dug from");
  assert.ok(meadow.holes.every((body) => body.radius < 0.5), "thin");
  run(meadow, 10 * MINUTE);
  for (const cell of dug) assert.equal(meadow.open[cell], 1, "with no rain for ten minutes, the channel off the stream stays full");
  assert.ok(openCells(meadow) - before <= dug.length + 4, `the water stays in the channel (${openCells(meadow) - before} more open cells)`);
});

test("she never digs under anything she planted, a still thing or a burrow, nor in the water", () => {
  const meadow = dryForest();
  meadow.plant(11.5, 10.5);
  meadow.standStill([{ x: 14.5, y: 10.5, radius: 0.3 }]);
  meadow.dig(17.5, 10.5);
  assert.equal(meadow.digHole(11.5, 10.5), false, "not under her plant");
  assert.equal(meadow.digHole(14.6, 10.4), false, "not under a rock");
  assert.equal(meadow.digHole(17.5, 10.5), false, "not under a burrow");
  waterHole(meadow, 5.5, 5.5);
  assert.equal(meadow.digHole(5.5, 5.5), false, "not in the water");
  assert.equal(meadow.holes.length, 1);
  // A hole leaves room for what is planted: nothing is planted in it, wet or dry.
  meadow.digHole(20.5, 20.5);
  const beside = meadow.plant(20.5, 20.5);
  assert.ok(waterDistance(meadow.holes, meadow.flowerX[beside]!, meadow.flowerY[beside]!) >= 0, "a tap on a dry hole plants beside it");
  // And the still things stay through a start-over.
  meadow.reset(1);
  assert.equal(meadow.digHole(14.5, 10.5), false, "the rock still stands after starting over");
});

test("open water keeps the ground round it green: the fade stops near it, while a dry corner browns", () => {
  const meadow = dryForest();
  waterHole(meadow, 8.5, 8.5);
  run(meadow, 4 * MINUTE);
  const near = cellOf(meadow, 8.5 + HOLE_RADIUS + 1, 8.5);
  const further = cellOf(meadow, 8.5 + HOLE_RADIUS + 3, 8.5);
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
  const flower = meadow.plant(8.5 + HOLE_RADIUS + 0.8, 8.5);
  const thirsty = meadow.plant(26.5, 26.5);
  waterHole(meadow, 8.5, 8.5);
  run(meadow, 3 * MINUTE);
  const beside = cellOf(meadow, 8.5 + HOLE_RADIUS + 0.8, 8.5);
  assert.ok(meadow.ground[beside]! > 0.6, `brown ground beside the hole greens again (${meadow.ground[beside]!.toFixed(2)})`);
  assert.equal(meadow.flowerGrowth[flower], 1, "a plant by the water grows to bloom");
  assert.equal(meadow.flowerGrowth[thirsty], 0, "one in the dry corner has not grown");
});

test("open water grows no grass, never puddles or cracks, and starting over fills in every hole", () => {
  const meadow = dryForest();
  const cell = cellOf(meadow, 10.5, 10.5);
  const height = meadow.height[cell];
  waterHole(meadow, 10.5, 10.5);
  for (let t = 0; t < 4; t += 1) meadow.startWeather("rain"), run(meadow, 8 * TICK_HZ);
  assert.equal(meadow.grass[cell], GRASS_FLOOR, "no grass grows in the water, so the rabbits graze round it");
  assert.equal(meadow.puddle[cell], 0);
  assert.equal(meadow.cracked[cell], 0);
  meadow.reset(1);
  assert.equal(meadow.holes.length, 0);
  assert.equal(meadow.height[cell], height, "the ground is level again");
  assert.ok(meadow.open.every((open) => open === 0));
});

test("the nearest water to a point, for a rabbit to drink at", () => {
  const meadow = dryForest();
  assert.equal(meadow.nearestWater(5, 5), undefined, "no water yet");
  meadow.digHole(10.5, 10.5);
  assert.equal(meadow.nearestWater(5, 10.5), undefined, "a dry hole is no water");
  meadow.rain(10.5, 10.5);
  const shore = meadow.nearestWater(5, 10.5)!;
  assert.ok(Math.abs(shore.x - (10.5 - HOLE_RADIUS)) < 1e-6 && Math.abs(shore.y - 10.5) < 1e-6, `the near edge of the hole (${shore.x}, ${shore.y})`);
  assert.ok(Math.abs(shore.distance - (5.5 - HOLE_RADIUS)) < 1e-6);
});

test(`she can dig up to ${HOLES_MOST} holes; past that, a tap digs no more, and the forest never floods`, () => {
  const meadow = createMeadow({ seed: 1, size: 48, growing: false });
  let dug = 0;
  for (let y = 4.5; y < 44; y += 3) for (let x = 4.5; x < 44; x += 3) if (meadow.digHole(x, y)) dug += 1;
  assert.equal(dug, HOLES_MOST);
  rain(meadow, 20);
  assert.ok(openCells(meadow) < meadow.size * meadow.size * 0.08, `rain kept up, the water stays thin (${openCells(meadow)} open cells)`);
});
