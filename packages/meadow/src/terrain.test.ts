import { test } from "node:test";
import assert from "node:assert/strict";

import { DIRT_HALF } from "./dirt.ts";
import {
  BRUSH_REACH,
  DEEPEST,
  GLADE_EVEN,
  HIGHEST,
  landAt,
  LAND_STEP,
  lower,
  naturalLand,
  raise,
  RELIEF,
  STREAM_SURFACE,
  streamBed,
  TALUS,
} from "./terrain.ts";
import { streamIn } from "./water.ts";

// The land with real height (ADR-0039; research_d7bf9e6fe83a (a) and (b)): each new forest opens on gently randomised
// natural heights from seeded simplex noise, its glade held even and the stream's valley carved; she lowers it with a
// small soft brush (a dug hole, with a little rim round it) and raises it (a hill), and the land settles to a natural
// slope after each tap.

const SIZE = 48;
const half = SIZE / 2;
const onLand = (cell: number): boolean => Math.abs((cell % SIZE) + 0.5 - half) <= DIRT_HALF && Math.abs(Math.floor(cell / SIZE) + 0.5 - half) <= DIRT_HALF;

// The largest step between a cell and the next across or down, among the cells `among` picks.
function steepest(height: Float32Array, among: (cell: number) => boolean = onLand): number {
  let most = 0;
  for (let cell = 0; cell < height.length; cell += 1) {
    if (!among(cell)) continue;
    const [x, y] = [cell % SIZE, Math.floor(cell / SIZE)];
    if (x + 1 < SIZE && among(cell + 1)) most = Math.max(most, Math.abs(height[cell + 1]! - height[cell]!));
    if (y + 1 < SIZE && among(cell + SIZE)) most = Math.max(most, Math.abs(height[cell + SIZE]! - height[cell]!));
  }
  return most;
}

test("each new forest opens on its own natural heights: two seeds give different land, one seed the same", () => {
  const [a, b, again] = [naturalLand(1, SIZE), naturalLand(2, SIZE), naturalLand(1, SIZE)];
  assert.deepEqual(a, again, "the same seed, the same land");
  let differ = 0;
  for (let cell = 0; cell < a.length; cell += 1) if (onLand(cell) && Math.abs(a[cell]! - b[cell]!) > 0.1) differ += 1;
  assert.ok(differ > 300, `two seeds, two different lands (${differ} cells differ by more than a tenth)`);
});

test("the natural land is gentle: hills and hollows within its relief, no slope steeper than the land settles to", () => {
  for (const seed of [1, 2, 3, 7, 11]) {
    const height = naturalLand(seed, SIZE, streamIn(SIZE));
    const bed = streamBed(SIZE, streamIn(SIZE));
    const land = [...height].filter((_, cell) => onLand(cell) && bed[cell] === 0);
    const [low, high] = [Math.min(...land), Math.max(...land)];
    assert.ok(high - low > RELIEF * 0.5, `seed ${seed}: it has hills and hollows (${low.toFixed(2)} to ${high.toFixed(2)})`);
    assert.ok(high <= RELIEF + 1e-6 && low >= STREAM_SURFACE, `seed ${seed}: within its relief, above the stream`);
    // Away from the stream's carved valley.
    const away = (cell: number) => onLand(cell) && streamIn(SIZE).points.every((_, k, p) => k % 2 === 1 || Math.hypot(p[k]! - (cell % SIZE) - 0.5, p[k + 1]! - Math.floor(cell / SIZE) - 0.5) > 4);
    assert.ok(steepest(height, away) <= TALUS, `seed ${seed}: gently, no cell more than a step above the next (${steepest(height, away).toFixed(3)})`);
  }
});

test("the glade's middle where she starts is held nearly even, whatever the seed", () => {
  for (const seed of [1, 2, 3, 7, 8, 11]) {
    const height = naturalLand(seed, SIZE);
    const glade: number[] = [];
    for (let y = half - 2; y < half + 2; y += 1) for (let x = half - 2; x < half + 2; x += 1) glade.push(height[y * SIZE + x]!);
    assert.ok(Math.max(...glade) - Math.min(...glade) <= GLADE_EVEN, `seed ${seed}: the glade is even (${(Math.max(...glade) - Math.min(...glade)).toFixed(3)})`);
  }
});

// Mick, 2026-12-21 (voice.note_31b90dc02517): "they naturally pick higher topology places to put their burrow"; the
// fourth round's capture found the glade so even that the highest ground a rabbit reached read as level.
test("each forest's glade has a gentle natural rise on its far side, away from where she starts", () => {
  const stream = streamIn(SIZE);
  for (const seed of [1, 2, 3, 7, 8, 11]) {
    const height = naturalLand(seed, SIZE, stream);
    const start = height[half * SIZE + half]!;
    let [top, topX, topY] = [-Infinity, 0, 0];
    for (let y = half - 5; y < half + 4; y += 1) {
      for (let x = half - 5; x < half + 4; x += 1) if (height[y * SIZE + x]! > top) [top, topX, topY] = [height[y * SIZE + x]!, x + 0.5, y + 0.5];
    }
    assert.ok(top - start >= 0.35, `seed ${seed}: a rise ${(top - start).toFixed(2)} above where she starts`);
    assert.ok(Math.hypot(topX - half, topY - half) >= 3, `seed ${seed}: its top away from her start (${topX}, ${topY})`);
    assert.ok(topX + topY < 2 * half, `seed ${seed}: on the glade's far side (${topX}, ${topY})`);
  }
});

test("the stream runs in a carved valley: its bed is the lowest ground, and every cell beside it stands above its water", () => {
  const stream = streamIn(SIZE);
  const height = naturalLand(4, SIZE, stream);
  const bed = streamBed(SIZE, stream);
  const beds = [...bed.keys()].filter((cell) => bed[cell] === 1);
  assert.ok(beds.length > 20, `a bed along its course (${beds.length} cells)`);
  for (let cell = 0; cell < height.length; cell += 1) {
    if (bed[cell] === 1) assert.ok(height[cell]! < STREAM_SURFACE, "its bed lies under its water");
    else assert.ok(height[cell]! > STREAM_SURFACE, "nothing else lies under the stream's water, so it never spills");
  }
  // The bed's cells run on from one to the next, across or down, so water runs along it.
  for (const cell of beds) {
    const joined = [1, -1, SIZE, -SIZE].some((step) => bed[cell + step] === 1);
    assert.ok(joined, "each bed cell joins the next");
  }
});

test("between cells the land runs smoothly through each cell's own height", () => {
  const height = naturalLand(5, SIZE);
  for (const [x, y] of [[10, 12], [24, 24], [30, 7]] as const) {
    assert.ok(Math.abs(landAt(height, SIZE, x + 0.5, y + 0.5) - height[y * SIZE + x]!) < 1e-6, "at a cell's middle, its height");
  }
  let most = 0;
  for (let x = 12; x < 36; x += 0.05) most = Math.max(most, Math.abs(landAt(height, SIZE, x + 0.05, 20.3) - landAt(height, SIZE, x, 20.3)));
  assert.ok(most < 0.05, `no step between nearby points (${most.toFixed(3)})`);
});

test("a dig lowers the tapped cell most, a small soft hole with a little rim of the dug soil round it", () => {
  const natural = naturalLand(6, SIZE);
  const height = natural.slice();
  const cell = 20 * SIZE + 30;
  assert.equal(lower(height, natural, SIZE, 30.4, 20.6), true);
  const dug = natural[cell]! - height[cell]!;
  assert.ok(dug > 0.75 * LAND_STEP && dug <= LAND_STEP + 1e-6, `about a step down at her cell (${dug.toFixed(3)})`);
  let [deepest, rim] = [cell, 0];
  for (let other = 0; other < height.length; other += 1) {
    if (natural[other]! - height[other]! > natural[deepest]! - height[deepest]!) deepest = other;
    const away = Math.hypot((other % SIZE) - 30, Math.floor(other / SIZE) - 20);
    if (away > BRUSH_REACH + 1) assert.ok(Math.abs(height[other]! - natural[other]!) < 1e-6, "the land further off is as it was");
    if (away > 1.1 && away < 2) rim = Math.max(rim, height[other]! - natural[other]!);
  }
  assert.equal(deepest, cell, "her cell is the deepest");
  assert.ok(rim > 0, "a little rim of soil round the hole");
  for (let tap = 0; tap < 8; tap += 1) lower(height, natural, SIZE, 30.4, 20.6);
  assert.ok(natural[cell]! - height[cell]! <= DEEPEST + 1e-6, "dug only so deep");
  assert.ok(natural[cell]! - height[cell]! > 2 * LAND_STEP, "deep enough to read as a hole");
  assert.ok(steepest(height) <= TALUS + 1e-6, `the hole's sides settle to a bowl, not a well (${steepest(height).toFixed(3)})`);
});

test("a raise makes a round hill, highest where she tapped, and only so high", () => {
  const natural = naturalLand(6, SIZE);
  const height = natural.slice();
  const cell = 26 * SIZE + 18;
  for (let tap = 0; tap < 3; tap += 1) assert.equal(raise(height, natural, SIZE, 18.5, 26.5), true);
  const risen = height[cell]! - natural[cell]!;
  assert.ok(risen > 2 * LAND_STEP, `a hill (${risen.toFixed(2)} up)`);
  for (const step of [1, -1, SIZE, -SIZE]) {
    assert.ok(height[cell]! - natural[cell]! >= height[cell + step]! - natural[cell + step]!, "highest at her cell");
    assert.ok(height[cell + step]! > natural[cell + step]!, "its sides rise with it");
  }
  for (let tap = 0; tap < 10; tap += 1) raise(height, natural, SIZE, 18.5, 26.5);
  assert.ok(height[cell]! - natural[cell]! <= HIGHEST + 1e-6, "only so high");
  assert.ok(steepest(height) <= TALUS + 1e-6, `its sides settle to a natural slope (${steepest(height).toFixed(3)})`);
});

test("the stream's bed is never dug or raised, nor settled into", () => {
  const stream = streamIn(SIZE);
  const natural = naturalLand(8, SIZE, stream);
  const bed = streamBed(SIZE, stream);
  const height = natural.slice();
  const first = [...bed.keys()].find((cell) => bed[cell] === 1 && onLand(cell))!;
  const [x, y] = [(first % SIZE) + 0.5, Math.floor(first / SIZE) + 0.5];
  assert.equal(lower(height, natural, SIZE, x, y, bed), false, "no dig in the stream");
  assert.equal(raise(height, natural, SIZE, x, y, bed), false, "no hill in it either");
  lower(height, natural, SIZE, x + 1, y, bed);
  lower(height, natural, SIZE, x + 1, y, bed);
  for (let cell = 0; cell < height.length; cell += 1) if (bed[cell] === 1) assert.equal(height[cell], natural[cell], "its bed stays as it is");
});
