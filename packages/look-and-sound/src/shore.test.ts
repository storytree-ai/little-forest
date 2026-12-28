import { test } from "node:test";
import assert from "node:assert/strict";

import { Triangle, Vector3 } from "three";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, FOREST_SIZE, type Meadow } from "@little-forest/meadow/meadow";

import { buildMeadowStage, GROUND_CELLS } from "./meadow-stage.ts";

// The water's shore as drawn: what looks like water is water, which clears every plant that is not a tree (ADR-0046 D5; Mick,
// voice.note_6c5d0956644c: "the prev play where flowers survived flooding is not what I want").

const MINUTE = 60 * TICK_HZ;

// How high the water's sheet lies over the ground, below 0 under it, at any point (x, y) in meadow cells, as its triangles run.
function drawnOver(meadow: Meadow): (x: number, y: number) => number {
  const stage = buildMeadowStage();
  stage.shapeLand(meadow);
  stage.paintWater(meadow);
  const { minX, minY } = meadow.live;
  const sheet = stage.water.geometry.getAttribute("position");
  const index = stage.water.geometry.getIndex()!;
  // Its triangles, by the square between four cells' middles each lies in.
  const squares = new Map<number, Triangle[]>();
  for (let k = 0; k < index.count; k += 3) {
    const [a, b, c] = [0, 1, 2].map((corner) => {
      const vertex = index.getX(k + corner);
      return new Vector3(sheet.getX(vertex) + GROUND_CELLS / 2, sheet.getY(vertex), sheet.getZ(vertex) + GROUND_CELLS / 2);
    }) as [Vector3, Vector3, Vector3];
    const square = Math.floor((a.z + b.z + c.z) / 3 - 0.5) * GROUND_CELLS + Math.floor((a.x + b.x + c.x) / 3 - 0.5);
    squares.set(square, [...(squares.get(square) ?? []), new Triangle(a, b, c)]);
  }
  return (x, y) => {
    const [u, v] = [x - minX, y - minY];
    for (const { a, b, c } of squares.get(Math.floor(v - 0.5) * GROUND_CELLS + Math.floor(u - 0.5))!) {
      const area = (b.x - a.x) * (c.z - a.z) - (c.x - a.x) * (b.z - a.z);
      const s = ((u - a.x) * (c.z - a.z) - (c.x - a.x) * (v - a.z)) / area;
      const t = ((b.x - a.x) * (v - a.z) - (u - a.x) * (b.z - a.z)) / area;
      if (s >= -1e-9 && t >= -1e-9 && s + t <= 1 + 1e-9) return a.y + (b.y - a.y) * s + (c.y - a.y) * t - meadow.heightAt(x, y);
    }
    throw new RangeError(`(${x}, ${y}) is off the sheet`);
  };
}

// The cells drawn, but for the outermost, with the middle of each.
function inland({ live, size }: Meadow): { cell: number; x: number; y: number }[] {
  const cells: { cell: number; x: number; y: number }[] = [];
  for (let y = live.minY + 1; y < live.maxY - 1; y += 1) for (let x = live.minX + 1; x < live.maxX - 1; x += 1) cells.push({ cell: y * size + x, x: x + 0.5, y: y + 0.5 });
  return cells;
}

for (const seed of [2, 7]) {
  test(`ADR-0046 D5 water is drawn where the meadow holds water and nowhere else, by the full river and in the rain's pools, and as it falls (seed ${seed})`, () => {
    const meadow = createMeadow({ seed, size: FOREST_SIZE, growing: false, flowering: false });
    for (const [weather, minutes] of [["rain", 3], ["clear", 2]] as const) {
      meadow.switchTo(weather);
      for (let tick = 0; tick < minutes * MINUTE; tick += 1) meadow.tick();
      const over = drawnOver(meadow);
      const cells = inland(meadow);
      const [wet, dry] = [cells.filter(({ cell }) => meadow.open[cell] === 1), cells.filter(({ cell }) => meadow.open[cell] !== 1)];
      assert.ok(wet.length > 100 && dry.some(({ cell }) => meadow.depth[cell]! > 0.02), "the river and the pools stand, and thin water runs beside them");
      const said = `after ${minutes} minutes of ${weather}`;
      assert.equal(dry.filter(({ x, y }) => over(x, y) > 0).length, 0, `${said}, no dry cell is drawn under water`);
      assert.equal(wet.filter(({ x, y }) => over(x, y) <= 0).length, 0, `${said}, no cell of water is drawn dry`);
      // Nor does the water run far into a dry cell from the one beside it, where a plant may stand off the middle.
      const around = dry.flatMap(({ x, y }) => [[0.25, 0], [-0.25, 0], [0, 0.25], [0, -0.25]].map(([dx, dy]) => over(x + dx!, y + dy!)));
      const in_ = around.filter((deep) => deep > 0.01).length / around.length;
      assert.ok(in_ < 0.005, `${said}, the shore lies between the cells (${(in_ * 100).toFixed(2)}% of the ground in dry cells under it)`);
    }
  });
}
