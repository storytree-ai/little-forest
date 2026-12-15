import { test } from "node:test";
import assert from "node:assert/strict";

import { createSpatialGrid } from "./spatial-grid.ts";

test("the spatial grid finds exactly the items within a radius", () => {
  const size = 16;
  const count = 200;
  const xs = new Float32Array(count);
  const ys = new Float32Array(count);
  let state = 3;
  const random = () => ((state = (state * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < count; i += 1) {
    xs[i] = random() * size;
    ys[i] = random() * size;
  }
  const grid = createSpatialGrid(size, count);
  grid.rebuild(count, xs, ys);

  for (const [x, y, radius] of [[8, 8, 2], [0, 0, 3], [15.9, 4, 1.5], [5, 12, 0.4]] as const) {
    const found: number[] = [];
    grid.query(x, y, radius, (i) => found.push(i));
    const expected = [...Array(count).keys()].filter((i) => (xs[i]! - x) ** 2 + (ys[i]! - y) ** 2 <= radius * radius);
    assert.deepEqual(found.sort((a, b) => a - b), expected, `near ${x}, ${y} within ${radius}`);
  }
});
