import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { BLOOM, createMeadow, FLOWER, type Meadow, SHRUB } from "./meadow.ts";

const run = (meadow: Meadow, seconds: number): void => {
  for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) meadow.tick();
};

test("ADR-0051 D12 flowers open by her home overnight, in grass, in desert and in the rain, and night after night they stay few", () => {
  for (const [name, options, rains] of [["green", {}, false], ["desert", { desert: true }, false], ["rain", {}, true]] as const) {
    const meadow = createMeadow({ seed: 5, growing: false, flowering: false, ...options });
    if (rains) meadow.switchTo("rain");
    run(meadow, 60);
    const before = meadow.flowerCount;
    const opened = meadow.openBy(24, 24);
    assert.ok(opened >= 1 && opened <= 3, `${name}: ${opened}`);
    assert.equal(meadow.flowerCount, before + opened);
    run(meadow, 13);
    for (let plant = before; plant < meadow.flowerCount; plant += 1) {
      assert.equal(meadow.flowerKind[plant], FLOWER);
      assert.equal(meadow.stage(plant), BLOOM, `${name}: in bloom by the morning`);
      assert.ok(Math.hypot(meadow.flowerX[plant]! - 24, meadow.flowerY[plant]! - 24) < 4.5);
    }
    const again = meadow.openBy(24, 24);
    assert.ok(again >= 1 && again <= 3, `${name}: something new the next night too`);
  }
  const meadow = createMeadow({ seed: 5, growing: false, flowering: false });
  meadow.plant(25.5, 24.5, SHRUB);
  for (let night = 0; night < 10; night += 1) meadow.openBy(24, 24);
  assert.ok(meadow.flowerCount < 24, `a garden, not a carpet (${meadow.flowerCount})`);
});
