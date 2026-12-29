import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { BLOOM, createMeadow, FLOWER, HEALTHY, type Meadow, SHRUB, TREE } from "./meadow.ts";

const run = (meadow: Meadow, seconds: number): void => {
  for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) meadow.tick();
};
const plantAt = (meadow: Meadow, x: number, y: number): number => {
  for (let plant = 0; plant < meadow.flowerCount; plant += 1) if (meadow.flowerX[plant] === x && meadow.flowerY[plant] === y) return plant;
  return -1;
};

function twoTrees(options: Parameters<typeof createMeadow>[0]): { meadow: Meadow; home: { x: number; y: number }; other: { x: number; y: number } } {
  const meadow = createMeadow({ seed: 3, growing: false, flowering: false, ...options });
  meadow.switchTo("clear");
  const [a, b] = [meadow.plant(24.5, 24.5, TREE), meadow.plant(27.5, 24.5, TREE)];
  const at = (plant: number) => ({ x: meadow.flowerX[plant]!, y: meadow.flowerY[plant]! });
  return { meadow, home: at(a), other: at(b) };
}

test("ADR-0048 D5 a long drought clears every other tree, and never her home tree", () => {
  const { meadow, home, other } = twoTrees({});
  meadow.settle(home.x, home.y);
  run(meadow, 14 * 60);
  assert.ok(meadow.desert[Math.floor(home.y) * meadow.size + Math.floor(home.x)]! > 0.9, "it is desert all round it");
  assert.equal(plantAt(meadow, other.x, other.y), -1, "the other is gone");
  const stands = plantAt(meadow, home.x, home.y);
  assert.ok(stands >= 0, "her home stands");
  assert.equal(meadow.flowerKind[stands], TREE);
  assert.equal(meadow.harm(stands), HEALTHY);
});

test("ADR-0048 D5 a long flood never clears her home tree", () => {
  const { meadow, home } = twoTrees({});
  meadow.settle(home.x, home.y);
  for (let k = 0; k < 6; k += 1) meadow.lower(home.x + 1.5, home.y);
  meadow.switchTo("rain");
  run(meadow, 12 * 60);
  assert.ok(plantAt(meadow, home.x, home.y) >= 0);
});

test("ADR-0048 D3 a young tree she makes her home is grown at once, and a start-over leaves no home", () => {
  const { meadow, home } = twoTrees({});
  assert.ok(meadow.stage(plantAt(meadow, home.x, home.y)) !== BLOOM);
  meadow.settle(home.x, home.y);
  assert.equal(meadow.stage(plantAt(meadow, home.x, home.y)), BLOOM);
  assert.deepEqual(meadow.home, home);
  meadow.reset(9);
  assert.equal(meadow.home, undefined);
});

test("ADR-0048 D4 flowers open by her door overnight, in grass, in desert and in the rain, and night after night they stay few", () => {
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
