import { test } from "node:test";
import assert from "node:assert/strict";

import { bareForest, living, MINUTE, near, run, runBare, SEEDS, stream } from "./river-walks.ts";

// Bare land in the water's path washes away and planted land holds (ADR-0046 D2; Mick, voice.note_1a98e1d4b8f7: "if she greens a
// space enough, then the bare land around it washes away and turns into the river where there are no plants?").

test("ADR-0046 D2, 3.1 a long game of rain on a bare forest leaves most of the land whole, and all of it joined up to walk", () => {
  for (const seed of SEEDS) {
    const meadow = bareForest(seed);
    const { live, size, river } = meadow;
    for (let spell = 0; spell < 3; spell += 1) {
      meadow.switchTo("rain");
      runBare(meadow, 7 * MINUTE);
      meadow.switchTo("clear");
      run(meadow, 3 * MINUTE);
    }
    const cells = living(meadow);
    const whole = cells.filter((cell) => meadow.height[cell] === meadow.natural[cell]).length;
    assert.ok(whole > 0.85 * cells.length, `seed ${seed}: ${whole} of ${cells.length} cells whole`);
    // By the land that is not under the water, and the stones across the river; what hardly deep pools shut off is no matter of wear.
    const wet = (cell: number): boolean => {
      const [x, y] = [(cell % size) + 0.5, Math.floor(cell / size) + 0.5];
      const { away, half } = river!.near(x, y);
      return !river!.crossing(x, y) && (away < half || meadow.height[cell]! < meadow.natural[cell]! || (stream(meadow, cell)?.away ?? 9) < (stream(meadow, cell)?.half ?? 0));
    };
    const start = cells.find((cell) => !wet(cell) && near(meadow, cell).away > 9)!;
    const reached = new Set([start]);
    const next = [start];
    while (next.length > 0) {
      const cell = next.pop()!;
      const x = cell % size;
      for (const [to, inside] of [[cell - 1, x > live.minX], [cell + 1, x < live.maxX - 1], [cell - size, cell >= (live.minY + 1) * size], [cell + size, cell < (live.maxY - 1) * size]] as const) {
        if (!inside || wet(to) || reached.has(to)) continue;
        reached.add(to);
        next.push(to);
      }
    }
    const dry = cells.filter((cell) => !wet(cell)).length;
    assert.ok(reached.size > 0.98 * dry, `seed ${seed}: ${reached.size} of ${dry} dry cells joined`);
  }
});
