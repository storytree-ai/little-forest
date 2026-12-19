import { test } from "node:test";
import assert from "node:assert/strict";

import { glade } from "@little-forest/meadow/meadow";

import { EDGE_ACROSS, EDGE_DOWN, forestEdge } from "./edges.ts";

// Across her screen and down it from the meadow's middle, in cells: the fixed camera looks along the diagonal.
const across = (x: number, y: number) => (x - y) * Math.SQRT1_2;
const down = (x: number, y: number, size: number) => (x + y - size) * Math.SQRT1_2;

test("ADR-0036 D1 the edge runs all round, just past what she sees, on every side", () => {
  const size = 48;
  const edge = forestEdge(size);
  // The camera shows about 11 cells either way across and 9 up and down (scenery.ts).
  assert.ok(EDGE_ACROSS > 11 && EDGE_ACROSS < 13.5 && EDGE_DOWN > 9 && EDGE_DOWN < 11.5, "just past the screen's edges");
  const sides = new Set<string>();
  for (let t = 0; t < 1; t += 0.01) {
    const { x, y } = edge.along(t);
    const [u, v] = [across(x, y), down(x, y, size)];
    const onSide = Math.abs(Math.abs(u) - EDGE_ACROSS) < 1e-6 || Math.abs(Math.abs(v) - EDGE_DOWN) < 1e-6;
    assert.ok(onSide && Math.abs(u) <= EDGE_ACROSS + 1e-6 && Math.abs(v) <= EDGE_DOWN + 1e-6, `on the edge at ${t.toFixed(2)} (${u.toFixed(2)}, ${v.toFixed(2)})`);
    sides.add(Math.abs(Math.abs(u) - EDGE_ACROSS) < 1e-6 ? (u < 0 ? "left" : "right") : v < 0 ? "top" : "bottom");
    assert.ok(x > edge.reach.min && y > edge.reach.min && x < edge.reach.max && y < edge.reach.max, "inside the reach it names");
  }
  assert.deepEqual([...sides].sort(), ["bottom", "left", "right", "top"]);
  const { min, max } = glade(size);
  for (const [x, y] of [[min, min], [max, max], [min, max], [max, min]] as const) assert.ok(!edge.beyond(x, y), "the glade is well inside it");
});

test("ADR-0036 D1 from anywhere, the nearest point of the edge", () => {
  const size = 48;
  const edge = forestEdge(size);
  for (const [x, y] of [[24, 24], [20, 30], [30, 18], [26, 27], [15, 15], [33, 33]] as const) {
    const near = edge.nearest(x, y);
    const off = Math.hypot(near.x - x, near.y - y);
    for (let t = 0; t < 1; t += 0.002) {
      const at = edge.along(t);
      assert.ok(Math.hypot(at.x - x, at.y - y) >= off - 1e-6, `nothing along the edge is nearer to (${x}, ${y})`);
    }
    assert.ok(edge.beyond(near.x, near.y), "the nearest point is on the edge");
  }
});
