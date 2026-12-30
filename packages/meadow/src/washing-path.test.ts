import { test } from "node:test";
import assert from "node:assert/strict";

import { bareForest, living, MINUTE, near, run, runBare, SEEDS, stream } from "./river-walks.ts";

// Bare land in the water's path washes away and planted land holds (ADR-0046 D2; Mick, voice.note_1a98e1d4b8f7: "if she greens a
// space enough, then the bare land around it washes away and turns into the river where there are no plants?").

test("ADR-0046 D2 only bare ground in the water's path goes: out of it, bare ground is as it was, and nothing wears without the rain", () => {
  for (const seed of SEEDS) {
    const meadow = bareForest(seed);
    meadow.switchTo("clear");
    run(meadow, 3 * MINUTE);
    assert.deepEqual(meadow.height, meadow.natural, `seed ${seed}: dry, nothing wears`);
    meadow.switchTo("rain");
    runBare(meadow, 8 * MINUTE);
    const cells = living(meadow);
    let gone = 0;
    for (const cell of cells) {
      if (meadow.height[cell] === meadow.natural[cell]) continue;
      gone += 1;
      const { away, half } = near(meadow, cell);
      assert.ok(away < half + 3 || (stream(meadow, cell)?.away ?? 9) < 3.8, `seed ${seed}: only by the river and its streams (cell ${cell})`);
    }
    assert.ok(gone > 20 && gone < 0.15 * cells.length, `seed ${seed}: ${gone} of ${cells.length} cells`);
  }
});
