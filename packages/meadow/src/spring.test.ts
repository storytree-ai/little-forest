import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, FOREST_SIZE, type Meadow, SPELL_SECONDS } from "./meadow.ts";
import { STREAM_SURFACE } from "./terrain.ts";
import { OPEN_ABOVE, OPEN_BELOW, streamIn } from "./water.ts";

// The one stream and its spring (ADR-0040 D6, ADR-0041 D2 and D3; Mick, voice.note_9e68d744cdcb: "Seems weird that the main
// source of water is rain"): it rises at a spring on a hill and runs with no rain at all; land she lowers beside it
// fills into a pond, and a channel led away from it turns it, and it drains wherever it then ends.

const MINUTE = 60 * TICK_HZ;
const run = (meadow: Meadow, ticks: number): void => {
  for (let t = 0; t < ticks; t += 1) meadow.tick();
};
const fresh = (seed = 5): Meadow => createMeadow({ seed, growing: false, flowering: false });
const cellOf = (meadow: Meadow, x: number, y: number) => Math.floor(y) * meadow.size + Math.floor(x);
const openCells = (meadow: Meadow): number[] => [...meadow.open.keys()].filter((cell) => meadow.open[cell] === 1);
const bedCells = (meadow: Meadow): number[] => [...meadow.bed.keys()].filter((cell) => meadow.bed[cell] === 1);
const end = (meadow: Meadow) => ({ x: meadow.stream!.points.at(-2)!, y: meadow.stream!.points.at(-1)! });
const apart = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

// A point `away` cells off the stream's first course to one side, from the place `share` of the way along it.
function beside(meadow: Meadow, share: number, away: number, side = 1): { x: number; y: number } {
  const { points } = streamIn(meadow.size);
  const k = 2 * Math.floor((share * points.length) / 2);
  const [dx, dy] = [points[k + 4]! - points[k]!, points[k + 5]! - points[k + 1]!];
  const length = Math.hypot(dx, dy);
  return { x: points[k]! - (side * dy * away) / length, y: points[k + 1]! + (side * dx * away) / length };
}
function lowerAt(meadow: Meadow, at: { x: number; y: number }, dances = 3): void {
  for (let dance = 0; dance < dances; dance += 1) assert.ok(meadow.lower(at.x, at.y), "she lowers it");
}
// Leads a channel off the stream from there, a spot at a time.
function channel(meadow: Meadow, share: number, side = 1): void {
  for (const away of [2, 4, 6, 8]) lowerAt(meadow, beside(meadow, share, away, side));
}

test("ADR-0040 D6 the stream rises at a spring on a hill, higher than the land round it, and runs down from it all the way", () => {
  for (const size of [48, FOREST_SIZE]) {
    const meadow = createMeadow({ seed: 5, size });
    const { points, surfaces } = meadow.stream!;
    assert.ok(surfaces![0]! > 0.9, `the spring's water stands high (${surfaces![0]!.toFixed(2)})`);
    for (let k = 1; k < surfaces!.length; k += 1) assert.ok(surfaces![k]! <= surfaces![k - 1]! + 1e-9, "never running uphill");
    assert.ok(Math.abs(surfaces!.at(-1)! - STREAM_SURFACE) < 1e-9, "down to the low valley");
    const [x, y] = [points[0]!, points[1]!];
    assert.ok(meadow.heightAt(x + 5, y - 5) < surfaces![0]! - 0.15, "on a hill: the land falls away from it");
    assert.ok(x >= meadow.live.minX && y < meadow.live.maxY, "one spring, near enough to walk to from where she starts");
  }
});

test("ADR-0040 D6 with no rain at all the stream runs on from its spring, and left alone for a long game it never floods the land", () => {
  for (const seed of [2, 5]) {
    const meadow = fresh(seed);
    run(meadow, 15 * MINUTE);
    for (const cell of bedCells(meadow)) assert.ok(Math.abs(meadow.height[cell]! + meadow.depth[cell]! - meadow.streamLevel[cell]!) < 1e-6, "full from end to end");
    assert.deepEqual(openCells(meadow), [], "and none of it out over the land");
    assert.ok(meadow.depth.every((depth, cell) => meadow.bed[cell] === 1 || depth === 0));
  }
});

test("ADR-0040 D6 a dip lowered beside the stream fills into a pond that stays, and the stream runs on past it as before", () => {
  const meadow = fresh();
  const course = meadow.stream!.points.slice();
  const dip = beside(meadow, 0.6, 2);
  lowerAt(meadow, dip);
  run(meadow, 30 * TICK_HZ);
  assert.equal(meadow.open[cellOf(meadow, dip.x, dip.y)], 1, "it fills from the stream");
  const pond = openCells(meadow).length;
  run(meadow, 15 * MINUTE);
  assert.equal(openCells(meadow).length, pond, `a quarter of an hour without rain, the pond is as it was (${pond} cells)`);
  assert.deepEqual(meadow.stream!.points, course, "the stream keeps its course");
});

test("ADR-0041 D3 a channel led away from the stream turns it: it runs to a new end, its old course below there dries, and it drains there and floods nothing", () => {
  for (const [seed, share, side] of [[5, 0.6, 1], [2, 0.7, -1]] as const) {
    const meadow = fresh(seed);
    const [first, junction] = [end(meadow), beside(meadow, share, 0)];
    channel(meadow, share, side);
    const said = `seed ${seed}`;
    run(meadow, MINUTE);
    const tip = beside(meadow, share, 8, side);
    assert.ok(apart(end(meadow), tip) < 3, `${said}: it ends down her channel (${apart(end(meadow), tip).toFixed(1)} cells from its tip)`);
    assert.ok(apart(end(meadow), first) > 6, `${said}: a new end`);
    const { points } = meadow.stream!;
    for (let k = 2; k < points.length; k += 2) assert.ok(Math.hypot(points[k]! - points[k - 2]!, points[k + 1]! - points[k - 1]!) < 0.8, `${said}: one unbroken course`);
    assert.equal(meadow.depth[cellOf(meadow, first.x, first.y)], 0, `${said}: its old end is dry`);
    assert.ok(meadow.depth[cellOf(meadow, junction.x, junction.y)]! > 0, `${said}: it still runs to where it turns`);
    const wet = openCells(meadow);
    run(meadow, 15 * MINUTE);
    assert.deepEqual(openCells(meadow), wet, `${said}: fifteen minutes on, not a cell more is under water, nor less`);
    for (const cell of wet) assert.ok(meadow.height[cell]! < STREAM_SURFACE, `${said}: all of it in land she lowered`);
    // Rain on the new end drains there as it did at the old one.
    for (let spell = 0; spell < 6; spell += 1) meadow.rainNear(end(meadow).x, end(meadow).y), run(meadow, SPELL_SECONDS * TICK_HZ);
    run(meadow, 5 * MINUTE);
    for (const cell of wet) {
      const over = meadow.height[cell]! + meadow.depth[cell]! - STREAM_SURFACE;
      assert.ok(over < OPEN_BELOW, `${said}: her rain on it drains away (${over.toFixed(3)} over)`);
    }
  }
});

test("ADR-0041 D3 the stream's end moves a little at a time, never out ahead of its water, and filling the channel in sends it back", () => {
  const meadow = fresh();
  const course = meadow.stream!.points.slice();
  channel(meadow, 0.6);
  let before = meadow.stream!.points;
  for (let tick = 0; tick < MINUTE; tick += 1) {
    meadow.tick();
    const { points } = meadow.stream!;
    if (points === before) continue;
    assert.ok(Math.abs(points.length - before.length) <= 2 * 4, "a cell at a time at most");
    const { x, y } = end(meadow);
    const cell = cellOf(meadow, x, y);
    assert.ok(meadow.bed[cell] === 1 || meadow.depth[cell]! > OPEN_ABOVE / 2, "in water at its end");
    before = points;
  }
  assert.notDeepEqual(meadow.stream!.points, course);
  for (const away of [2, 3, 4, 6]) for (let dance = 0; dance < 4; dance += 1) meadow.raise(beside(meadow, 0.6, away).x, beside(meadow, 0.6, away).y);
  run(meadow, MINUTE);
  assert.deepEqual(meadow.stream!.points, course, "back in its first course");
  for (const cell of bedCells(meadow)) assert.ok(meadow.depth[cell]! > 0, "and full again to its first end");
});

test("she can shape the land round the spring's hill, but the spring's own banks hold, so its water never spills down the hill", () => {
  const meadow = fresh();
  for (const share of [0, 0.05, 0.12, 0.2]) for (const away of [1.3, 2.2, -1.3, -2.2]) for (let dance = 0; dance < 3; dance += 1) {
    const { x, y } = beside(meadow, share, Math.abs(away), Math.sign(away));
    if (x > 0 && y < meadow.size) meadow.lower(x, y);
  }
  run(meadow, 20 * MINUTE);
  for (const cell of openCells(meadow)) assert.ok(meadow.height[cell]! < STREAM_SURFACE, "water only where it lies below the stream's own valley");
});

test("starting over puts the stream back in its first course, whatever she had made of it", () => {
  const meadow = fresh();
  channel(meadow, 0.6);
  run(meadow, MINUTE);
  meadow.reset(5);
  assert.deepEqual(meadow.stream, streamIn(meadow.size));
  run(meadow, 10);
  assert.deepEqual(openCells(meadow), []);
});

test("ADR-0040 D5 steering works the same on the big map, and holds while she is off somewhere else", () => {
  const meadow = createMeadow({ seed: 5, size: FOREST_SIZE, growing: false, flowering: false });
  channel(meadow, 0.6);
  run(meadow, MINUTE);
  const turned = meadow.stream!.points;
  assert.notDeepEqual(turned, streamIn(FOREST_SIZE).points);
  const wet = openCells(meadow);
  meadow.follow(200, 60);
  run(meadow, MINUTE);
  meadow.follow(120, 120);
  run(meadow, MINUTE);
  assert.deepEqual(meadow.stream!.points, turned);
  assert.deepEqual(openCells(meadow), wet);
});
