import { test } from "node:test";
import assert from "node:assert/strict";

import { createFlow, FLOW_STEP } from "./flow.ts";

// The water over the land (ADR-0039; research_d7bf9e6fe83a (c)): "virtual pipes" shallow water (O'Brien and Hodgins
// 1995; Mei, Decaudin and Hu 2007), the model Timberborn's water is built on. Each cell holds a depth and a flow to each
// of its four neighbours, which grows with the difference in water surface; water runs downhill, settles level in the
// hollows and spills over when one fills.

const SIZE = 16;
const seconds = (count: number): number => Math.round(count / FLOW_STEP);

// A slope down toward x = 0, with a hollow dug at (3, 8).
function slope(): Float32Array {
  const height = new Float32Array(SIZE * SIZE);
  for (let cell = 0; cell < height.length; cell += 1) height[cell] = 0.05 * (cell % SIZE);
  height[8 * SIZE + 3] = -0.4;
  return height;
}

const total = (depth: Float32Array): number => depth.reduce((sum, d) => sum + d, 0);

test("water poured on a slope runs down it and ends in the hollow below", () => {
  const height = slope();
  const flow = createFlow(SIZE);
  for (let y = 6; y <= 10; y += 1) flow.depth[y * SIZE + 12] = 0.1;
  for (let step = 0; step < seconds(30); step += 1) flow.step(height, 0, 0);
  const hollow = 8 * SIZE + 3;
  assert.ok(flow.depth[hollow]! > 0.1, `the hollow holds water (${flow.depth[hollow]!.toFixed(3)})`);
  assert.ok(flow.depth[8 * SIZE + 12]! < 0.01, "none is left where it was poured");
  let deepest = 0;
  for (let cell = 0; cell < flow.depth.length; cell += 1) if (flow.depth[cell]! > flow.depth[deepest]!) deepest = cell;
  assert.equal(deepest, hollow, "the hollow is the deepest water");
});

test("water is kept: none made or lost as it runs, but for rain, drying and the stream", () => {
  const height = slope();
  const flow = createFlow(SIZE);
  for (let cell = 0; cell < flow.depth.length; cell += 7) flow.depth[cell] = 0.2;
  const before = total(flow.depth);
  for (let step = 0; step < seconds(20); step += 1) flow.step(height, 0, 0);
  assert.ok(Math.abs(total(flow.depth) - before) < 1e-3 * before, `${before.toFixed(4)} then ${total(flow.depth).toFixed(4)}`);
  for (let step = 0; step < seconds(10); step += 1) flow.step(height, 0.01, 0);
  assert.ok(Math.abs(total(flow.depth) - before - 0.01 * 10 * SIZE * SIZE) < 0.01 * before, "rain adds its own and no more");
  const wet = total(flow.depth);
  for (let step = 0; step < seconds(10); step += 1) flow.step(height, 0, 0.0001);
  assert.ok(wet - total(flow.depth) > 0 && wet - total(flow.depth) <= 0.001 * SIZE * SIZE + 1e-3, "drying takes a little off each wet cell, no more");
});

test("deep water sinks away faster than shallow, down to a pool's depth, and none dries where nothing is taken", () => {
  const height = new Float32Array(SIZE * SIZE).fill(0.5);
  const flow = createFlow(SIZE);
  const after = (from: number, sinks: number): number => {
    flow.clear();
    flow.depth.fill(from);
    for (let step = 0; step < seconds(60); step += 1) flow.step(height, 0, 0.0001, { over: 0.1, sinks });
    return from - flow.depth[0]!;
  };
  assert.ok(Math.abs(after(0.08, 0.02) - 0.006) < 1e-3, "a pool only dries slowly");
  assert.ok(after(0.5, 0.02) > 0.2, "a flood sinks plainly in a minute");
  assert.ok(0.5 - after(0.5, 0.02) > 0.1, "and never past a pool's depth");
});

test("water on flat ground stays still, and a filled hollow spills over its lowest side", () => {
  const height = new Float32Array(SIZE * SIZE).fill(0.5);
  const flow = createFlow(SIZE);
  flow.depth.fill(0.05);
  for (let step = 0; step < seconds(5); step += 1) flow.step(height, 0, 0);
  assert.ok(flow.depth.every((d) => Math.abs(d - 0.05) < 1e-4), "level water does not move");
  // A bowl at (8, 8) with a low lip on its left, overfilled.
  height.fill(0.5);
  for (let y = 6; y <= 10; y += 1) for (let x = 6; x <= 10; x += 1) height[y * SIZE + x] = 0.2;
  height[8 * SIZE + 5] = 0.3;
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < 5; x += 1) height[y * SIZE + x] = 0;
  flow.depth.fill(0);
  for (let y = 6; y <= 10; y += 1) for (let x = 6; x <= 10; x += 1) flow.depth[y * SIZE + x] = 0.3;
  for (let step = 0; step < seconds(30); step += 1) flow.step(height, 0, 0);
  assert.ok(flow.depth[8 * SIZE + 0]! > 0.02, "spilled over its lip and ran on down");
  assert.ok(flow.depth[3 * SIZE + 8]! < 1e-3, "not over its high sides");
  const surface = height[8 * SIZE + 8]! + flow.depth[8 * SIZE + 8]!;
  assert.ok(surface < 0.36, `the bowl's water falls to about its lip (${surface.toFixed(3)})`);
});

test("held cells keep their water at its surface: a source and a sink, so a hollow dug beside them fills from them", () => {
  const height = new Float32Array(SIZE * SIZE).fill(0.5);
  const held = new Uint8Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y += 1) [held[y * SIZE + 2], height[y * SIZE + 2]] = [1, 0];
  const flow = createFlow(SIZE);
  flow.hold(held, 0.1);
  height[8 * SIZE + 3] = -0.2;
  for (let step = 0; step < seconds(20); step += 1) flow.step(height, 0, 0);
  assert.ok(Math.abs(height[8 * SIZE + 3]! + flow.depth[8 * SIZE + 3]! - 0.1) < 0.02, "the hollow beside fills to the held water's surface");
  for (let y = 0; y < SIZE; y += 1) assert.ok(Math.abs(flow.depth[y * SIZE + 2]! - 0.1) < 1e-6, "the held water stays as it is");
  // Water running into it is taken away.
  for (let x = 3; x < SIZE; x += 1) height[4 * SIZE + x] = 0.2 + 0.02 * x;
  for (let x = 3; x < SIZE; x += 1) flow.depth[4 * SIZE + x] = 0.05;
  for (let step = 0; step < seconds(40); step += 1) flow.step(height, 0, 0);
  assert.ok(flow.depth[4 * SIZE + 10]! < 0.01, "what ran down to it is gone into it");
});

test("held cells carry away only so much a second: more than that rising in them, they overflow", () => {
  const height = new Float32Array(SIZE * SIZE).fill(0.5);
  const held = new Uint8Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y += 1) for (let x = 0; x < SIZE; x += 1) height[y * SIZE + x] = 0.2 + 0.01 * x;
  for (let y = 0; y < SIZE; y += 1) [held[y * SIZE], height[y * SIZE]] = [1, 0];
  const flow = createFlow(SIZE);
  flow.hold(held, 0.1, 0.05);
  for (let step = 0; step < seconds(60); step += 1) flow.step(height, 0.02, 0);
  assert.ok(flow.depth[8 * SIZE]! > 0.2, `heavy rain overfills them (${flow.depth[8 * SIZE]!.toFixed(3)})`);
  assert.ok(flow.depth[8 * SIZE + 1]! > 0.06, "and they spill onto their banks");
  for (let step = 0; step < seconds(600); step += 1) flow.step(height, 0, 0);
  assert.ok(Math.abs(flow.depth[8 * SIZE]! - 0.1) < 1e-3, "and with the rain over they fall back to their surface");
});

test("ADR-0040 D2 rain told where it falls adds water only there, and the sun dries only where it does not fall", () => {
  const flow = createFlow(SIZE);
  const height = new Float32Array(SIZE * SIZE);
  // Falling on the left column fully, on the one beside it half.
  const falling = new Float32Array(SIZE * SIZE);
  for (let y = 0; y < SIZE; y += 1) [falling[y * SIZE], falling[y * SIZE + 1]] = [1, 0.5];
  flow.step(height, 0.03, 0, undefined, falling);
  const row = 8 * SIZE;
  assert.ok(Math.abs(total(flow.depth) - SIZE * 1.5 * 0.03 * FLOW_STEP) < 2e-4, `only its own share of the rain (${total(flow.depth)})`);
  assert.equal(flow.depth[row + 8], 0, "none far from it");
  flow.clear();
  flow.depth.fill(0.05);
  flow.step(height, 0, 0.03, undefined, falling);
  assert.ok(Math.abs(flow.depth[row]! - 0.05) < 1e-7, "no sun under the rain");
  assert.ok(Math.abs(flow.depth[row + 8]! - (0.05 - 0.03 * FLOW_STEP)) < 1e-6, "sun beyond it");
});
