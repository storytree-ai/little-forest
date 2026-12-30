import { test } from "node:test";
import assert from "node:assert/strict";

import type { Meadow } from "./meadow.ts";
import { bareForest, living, MINUTE, near, run, runBare, SEEDS, stream } from "./river-walks.ts";

// Bare land in the water's path washes away and planted land holds (ADR-0046 D2; Mick, voice.note_1a98e1d4b8f7: "if she greens a
// space enough, then the bare land around it washes away and turns into the river where there are no plants?").

test("ADR-0046 D2 her rain makes streams that run down unbroken into the river, and dry up in the sun after it", () => {
  for (const seed of SEEDS) {
    const meadow = bareForest(seed);
    const { river, size } = meadow;
    const { minY, maxY } = meadow.live;
    const brook = river!.brooks.find(({ points }) => points.every(({ y }) => y > minY && y < maxY))!;
    assert.ok(brook !== undefined, `seed ${seed}: one near her`);
    const cells = [...new Set(brook.points.filter((_, k) => k < brook.points.length - 5).map(({ x, y }) => Math.floor(y) * size + Math.floor(x)))];
    const out = cells.filter((cell) => near(meadow, cell).away > near(meadow, cell).half);
    assert.ok(out.length > 4 && out.every((cell) => meadow.open[cell] === 0), `seed ${seed}: none before it rains`);
    meadow.switchTo("rain");
    runBare(meadow, 2 * MINUTE);
    assert.ok(out.every((cell) => meadow.open[cell] === 1), `seed ${seed}: from its head to the river, water all the way`);
    const mouth = out[0]!;
    const into = [-1, 0, 1].flatMap((j) => [-1, 0, 1].map((i) => mouth + j * size + i)).filter((cell) => meadow.open[cell] === 1 && near(meadow, cell).away < near(meadow, cell).half);
    assert.ok(into.length > 0, `seed ${seed}: and joins it`);
    let last = -Infinity;
    for (const cell of out) {
      const surface = meadow.height[cell]! + meadow.depth[cell]!;
      assert.ok(surface > last - 0.02, `seed ${seed}: falling to the river`);
      last = surface;
    }
    meadow.switchTo("clear");
    run(meadow, 5 * MINUTE);
    assert.ok(out.every((cell) => meadow.open[cell] === 0), `seed ${seed}: dry again`);
  }
});

test("ADR-0046 D2 over bare ground a stream is wide and muddy and shifts; its banks planted, it keeps to one narrow channel and runs clear", () => {
  for (const seed of SEEDS) {
    const [bare, planted] = [bareForest(seed), bareForest(seed)];
    const { minY, maxY } = bare.live;
    const brook = bare.river!.brooks.find(({ points }) => points.every(({ y }) => y > minY && y < maxY))!;
    const beside = living(bare).filter((cell) => stream(bare, cell)?.brook.points[0]!.y === brook.points[0]!.y && near(bare, cell).away > near(bare, cell).half + 3 && stream(bare, cell)!.along < brook.long - 2);
    const own = new Set(beside.filter((cell) => stream(bare, cell)!.away < stream(bare, cell)!.half));
    const wide = (meadow: Meadow): number[] => beside.filter((cell) => meadow.open[cell] === 1 && (own.has(cell) || meadow.height[cell]! < meadow.natural[cell]! - 0.05));
    const muddy = (meadow: Meadow): number => wide(meadow).reduce((sum, cell) => sum + meadow.mud[cell]!, 0) / wide(meadow).length;
    // Two minutes of rain on both, bare; then one is planted. The bare one is held bare: this check is about the water.
    bare.switchTo("rain");
    runBare(bare, 2 * MINUTE);
    planted.switchTo("rain");
    run(planted, 2 * MINUTE);
    assert.ok(muddy(bare) > 0.4, `seed ${seed}: muddy (${muddy(bare).toFixed(2)})`);
    for (const cell of living(planted)) if (stream(planted, cell) !== undefined && planted.open[cell] === 0) planted.ground[cell] = 1;
    let [widest, came, went] = [0, 0, 0];
    let last = wide(bare);
    for (let half = 0; half < 7; half += 1) {
      runBare(bare, MINUTE / 2);
      const now = wide(bare);
      widest = Math.max(widest, now.length);
      came += now.filter((cell) => !last.includes(cell)).length;
      went += last.filter((cell) => !now.includes(cell)).length;
      last = now;
    }
    run(planted, 3.5 * MINUTE);
    const settled = wide(planted).length;
    assert.ok(widest > 1.8 * own.size, `seed ${seed}: wide (${widest} cells, its own channel ${own.size})`);
    assert.ok(came > 2 && went > 2, `seed ${seed}: it shifts (${came} cells taken and ${went} left)`);
    assert.ok(settled <= 1.2 * own.size, `seed ${seed}: planted, it keeps to its own (${settled} cells of ${own.size})`);
    assert.ok(muddy(planted) < 0.5 * muddy(bare), `seed ${seed}: and runs clear (${muddy(planted).toFixed(2)}, bare ${muddy(bare).toFixed(2)})`);
  }
});
