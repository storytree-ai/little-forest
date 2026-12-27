import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, FOREST_SIZE, LASTS_AFTER, type Meadow } from "@little-forest/meadow/meadow";

import { createFish, FISH_MOST, GROWS, HATCHES_EVERY, SAD, SINKING, SWIMMING } from "./fish.ts";
import { POND_X, POND_Y, pondLife } from "./pond-life.ts";

// Fish (ADR-0040 D7): they live only in water that lasts, a pond or the river, and never in a flood that runs off again.

const MINUTE = 60;
const cellOf = (meadow: Meadow, x: number, y: number): number => Math.floor(y) * meadow.size + Math.floor(x);

test("ADR-0040 D7 fish come only once a pond has lasted, small at first and one by one, and swim in it and nowhere else", () => {
  const { meadow, fish, run } = pondLife({ herons: false });
  run(LASTS_AFTER - 2, () => assert.equal(fish.fish.length, 0, "none while it may yet run off"));
  let [longest, small] = [0, 0];
  const travelled = new Map<number, number>();
  run(HATCHES_EVERY * 4 + GROWS, () => {
    for (const one of fish.fish) {
      if (!travelled.has(one.id)) {
        small += 1;
        assert.ok(one.growth < 0.05, "a fry");
      }
      const went = Math.hypot(one.x - one.lastX, one.y - one.lastY);
      longest = Math.max(longest, went);
      travelled.set(one.id, (travelled.get(one.id) ?? 0) + went);
      assert.ok(meadow.open[cellOf(meadow, one.x, one.y)] === 1 && meadow.lasted[cellOf(meadow, one.x, one.y)]! >= LASTS_AFTER, "always in the pond");
    }
  });
  assert.ok(small >= 3 && fish.fish.length <= FISH_MOST, `${small} fish came`);
  assert.ok(fish.fish.every(({ state }) => state === SWIMMING) && fish.fish.some(({ growth }) => growth === 1));
  assert.ok(longest < 0.25, "never a jump across it");
  assert.ok([...travelled.values()].some((far) => far > 5), "they swim about");
});

test("ADR-0040 D7 no fish ever swims in short-lived flood water: on the real land only in the river and the ponds that stay, and none by one spell of rain", () => {
  const meadow = createMeadow({ seed: 7, size: FOREST_SIZE, growing: false, flowering: false });
  const river = meadow.river!;
  for (let y = meadow.size / 2; meadow.focus.x !== river.courseAt(y); ) meadow.follow(river.courseAt(y), y);
  const fish = createFish(meadow, { seed: 3 });
  const flooded = new Set<number>();
  let ever = 0;
  const run = (seconds: number): void => {
    for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) {
      meadow.tick();
      fish.tick();
      for (const { x, y } of fish.fish) {
        ever += 1;
        assert.ok(meadow.lasted[cellOf(meadow, x, y)]! >= LASTS_AFTER);
      }
    }
  };
  meadow.switchTo("rain");
  run(4 * MINUTE);
  for (const [cell, open] of meadow.open.entries()) if (open === 1) flooded.add(cell);
  assert.ok(flooded.size > 200 && ever === 0, "a flood, and no fish");
  meadow.switchTo("clear");
  run(6 * MINUTE);
  assert.ok(ever > 0, "but the river has lasted");
  assert.ok(fish.fish.some(({ x, y }) => river.within(x, y)));
});

test("ADR-0040 D7 when its water goes a fish shows it, and then is gone down out of sight; water back in time keeps it", () => {
  const { fish, run, keep } = pondLife({ old: true, herons: false });
  run(HATCHES_EVERY);
  const many = fish.fish.length;
  assert.ok(many >= 5 && fish.fish.every(({ state }) => state === SWIMMING));
  // Too shallow for them, though it is all wet still.
  keep(0.45, 0.07);
  run(8);
  assert.ok(fish.fish.length === many && fish.fish.every(({ state }) => state === SAD), "it shows");
  keep(0.45);
  run(4);
  assert.ok(fish.fish.length >= many && fish.fish.every(({ state }) => state === SWIMMING), "and is well again");
  keep(0.45, 0.07);
  let sank = false;
  run(20, () => (sank ||= fish.fish.some(({ state }) => state === SINKING)));
  assert.ok(sank);
  assert.equal(fish.fish.length, 0);
});

test("a start-over has no fish", () => {
  const { meadow, fish } = pondLife();
  fish.crowdIn(POND_X, POND_Y);
  assert.equal(fish.fish.length, 1);
  meadow.reset(2);
  fish.reset(2);
  assert.equal(fish.fish.length, 0);
});
