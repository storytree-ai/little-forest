import { test } from "node:test";
import assert from "node:assert/strict";

import { FOREST_SIZE } from "./meadow.ts";
import { forest, living, MIDDLE, MINUTE, run, walk } from "./river-walks.ts";
import { FLOODED } from "./water.ts";

test("ADR-0046 D1, ADR-0043 D4 rain left on never floods the map, by the mountains, where she starts or at its low end", () => {
  for (const [seed, places] of [[2, [24, MIDDLE, FOREST_SIZE - 24]], [7, [MIDDLE]]] as const) {
    for (const y of places) {
      const meadow = forest(seed);
      walk(meadow, y === MIDDLE ? MIDDLE : meadow.river!.courseAt(y), y);
      meadow.switchTo("rain");
      run(meadow, 12 * MINUTE);
      const cells = living(meadow);
      const [wet, deep] = [cells.filter((cell) => meadow.open[cell] === 1).length / cells.length, cells.filter((cell) => meadow.depth[cell]! > FLOODED && !meadow.river!.within((cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5)).length / cells.length];
      assert.ok(wet < 0.4, `seed ${seed} at ${y}: most of the land stays land (${(wet * 100).toFixed(0)}% under water)`);
      assert.ok(deep < 0.08, `seed ${seed} at ${y}: little of it deep (${(deep * 100).toFixed(1)}%)`);
    }
  }
});
