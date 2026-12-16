import { test } from "node:test";
import assert from "node:assert/strict";

import { createFrameStats, FRAME_BUDGET_MS } from "./frame-stats.ts";

test("4.1 steady frames read as their rate, every percentile at the frame time", () => {
  const stats = createFrameStats();
  for (let frame = 0; frame < 120; frame += 1) stats.record(1000 / 60, 2, frame % 6 === 0 ? 1 : 0);
  const reading = stats.reading();
  assert.equal(reading.frames, 120);
  assert.ok(Math.abs(reading.fps - 60) < 0.01, `${reading.fps} fps`);
  for (const p of [reading.p50, reading.p95, reading.p99]) assert.ok(Math.abs(p - 1000 / 60) < 1e-9);
  assert.equal(reading.over, 0);
  assert.equal(reading.workMean, 2);
  assert.ok(Math.abs(reading.ticksPerSecond - 10) < 0.01, `${reading.ticksPerSecond} ticks a second`);
});

test("4.1 the p95 frame time catches the slow frames a mean hides", () => {
  const stats = createFrameStats();
  // 90 smooth frames and 10 long ones: the mean rate looks fine, the 95th percentile does not.
  for (let frame = 0; frame < 100; frame += 1) stats.record(frame % 10 === 0 ? 50 : 16, frame % 10 === 0 ? 30 : 1, 0);
  const reading = stats.reading();
  assert.equal(reading.p50, 16);
  assert.equal(reading.p95, 50);
  assert.equal(reading.over, 10, "frames over the 33.4 ms budget are counted");
  assert.ok(reading.p95 > FRAME_BUDGET_MS);
  assert.equal(reading.workP95, 30);
});

test("4.1 it reads the most recent frames only, and starts afresh when reset", () => {
  const stats = createFrameStats(60);
  for (let frame = 0; frame < 60; frame += 1) stats.record(40, 1, 0);
  for (let frame = 0; frame < 60; frame += 1) stats.record(20, 1, 0);
  assert.equal(stats.reading().p99, 20, "the old slow frames have scrolled out");
  stats.reset();
  assert.equal(stats.reading().frames, 0);
  assert.equal(stats.reading().fps, 0);
});
