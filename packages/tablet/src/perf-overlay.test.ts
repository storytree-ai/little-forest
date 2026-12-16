import { test } from "node:test";
import assert from "node:assert/strict";

import { createFrameStats } from "./frame-stats.ts";
import { perfLines, wantsPerf } from "./perf-overlay.ts";

test("4.1 the overlay is a parent's, shown only on a ?perf page", () => {
  assert.equal(wantsPerf(new URLSearchParams("")), false);
  assert.equal(wantsPerf(new URLSearchParams("seed=7&ticks=60")), false);
  assert.equal(wantsPerf(new URLSearchParams("perf")), true);
  assert.equal(wantsPerf(new URLSearchParams("crowd=100:600&perf=1")), true);
});

test("4.1 the overlay reports frames per second and the p95 frame time, beside the counts on screen", () => {
  const stats = createFrameStats();
  for (let frame = 0; frame < 100; frame += 1) stats.record(frame % 20 === 0 ? 40 : 20, 3, frame % 5 === 0 ? 1 : 0);
  const lines = perfLines(stats.reading(), { animals: 50, plants: 300 }, { cap: 30, pixels: [1280, 800] });
  const text = lines.join("\n");
  assert.match(text, /\b4\d\.\d fps\b/, "frames per second");
  assert.match(text, /p95 40\.0 ms/, "the 95th-percentile frame time");
  assert.match(text, /p50 20\.0/);
  assert.match(text, /50 animals, 300 plants/);
  assert.match(text, /\b9\.\d ticks\/s/, "the meadow's tick rate");
  assert.match(text, /capped at 30/);
  assert.match(text, /1280x800/);
  assert.match(perfLines(stats.reading(), { animals: 0, plants: 0 }, { pixels: [800, 600] }).join("\n"), /800x600 px, uncapped/);
  assert.match(text, /over 33\.4 ms: 5/);
});
