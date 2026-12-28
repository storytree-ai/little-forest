import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, type Meadow } from "./meadow.ts";
import { FLOODED } from "./water.ts";

// Rain is left on till she switches it to sun (ADR-0043 D3), so however long that is it must not flood the land away
// (ADR-0040 D3, ADR-0043 D4).

const MINUTE = 60;

function run(meadow: Meadow, seconds: number): void {
  for (let t = 0; t < seconds * TICK_HZ; t += 1) meadow.tick();
}
const share = (meadow: Meadow, holds: (cell: number) => boolean): number => {
  const { minX, minY, maxX, maxY } = meadow.live;
  let n = 0;
  for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) if (holds(y * meadow.size + x)) n += 1;
  return n / ((maxX - minX) * (maxY - minY));
};

test("ADR-0040 D3 rain left on for ten minutes pools in the low ground and never floods the land away", () => {
  for (const seed of [1, 2, 3, 7]) {
    const meadow = createMeadow({ seed });
    meadow.switchTo("rain");
    run(meadow, MINUTE);
    const early = share(meadow, (cell) => meadow.open[cell] === 1);
    run(meadow, 9 * MINUTE);
    const wet = share(meadow, (cell) => meadow.open[cell] === 1);
    const deep = share(meadow, (cell) => meadow.depth[cell]! > FLOODED);
    const said = `seed ${seed}: ${(early * 100).toFixed(0)}% under water after a minute, ${(wet * 100).toFixed(0)}% after ten, ${(deep * 100).toFixed(1)}% deep`;
    assert.ok(early < 0.12, `slowly (${said})`);
    assert.ok(wet > 0.05 && wet < 0.35, `most of the land stays land (${said})`);
    assert.ok(deep < 0.05, said);
    if (seed !== 7) continue;
    run(meadow, 10 * MINUTE);
    const later = share(meadow, (cell) => meadow.open[cell] === 1);
    // It creeps on (ADR-0051 D10; long-rain.ts), to a bound.
    assert.ok(later < 0.4, `and most of it stays land however long (${(later * 100).toFixed(0)}% after twenty)`);
  }
});
