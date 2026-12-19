import { test } from "node:test";
import assert from "node:assert/strict";

import { BURROW_RADIUS, createMeadow, FLOWER, PLANT_SPREAD, TREE } from "./meadow.ts";

// A burrow (Mick's voice note, 2026-12-17: "once they're generally happy they can make a little burrow where their home
// is at"): the rabbits dig it, and the meadow keeps it as a thing with a footprint like any other, so nothing she
// plants or makes goes in it and it stays until she starts over.

test("a burrow is dug only on free ground, and then holds its footprint", () => {
  const meadow = createMeadow({ seed: 3 });
  const changes = meadow.changes;
  assert.equal(meadow.dig(24, 24), true);
  assert.deepEqual(meadow.burrows, [{ x: 24, y: 24, radius: BURROW_RADIUS, solid: false }], "low and soft: a rabbit goes into it");
  assert.ok(meadow.changes > changes, "where things stand has changed");
  assert.equal(meadow.fits(24.2, 24, PLANT_SPREAD[FLOWER]), false, "nothing fits in it");
  assert.equal(meadow.dig(24.3, 24.2), false, "not in another burrow");
  const tree = meadow.plant(26, 26, TREE);
  assert.equal(meadow.dig(26.2, 26), false, "not under a tree");
  assert.ok(tree >= 0);
  meadow.digHole(21, 21);
  meadow.rain(21, 21);
  assert.equal(meadow.dig(21.5, 21.5), false, "not in the water");
  meadow.digHole(31, 31);
  assert.equal(meadow.dig(31.5, 31.5), false, "not in a hole she dug");
  assert.equal(meadow.dig(-1, 5), false, "not off the meadow");
});

test("what she plants or digs on a burrow goes beside it, and a start-over fills it in", () => {
  const meadow = createMeadow({ seed: 3 });
  meadow.dig(24, 24);
  const flower = meadow.plant(24, 24, FLOWER);
  assert.ok(Math.hypot(meadow.flowerX[flower]! - 24, meadow.flowerY[flower]! - 24) >= BURROW_RADIUS + PLANT_SPREAD[FLOWER] - 1e-6, "the flower goes beside it");
  assert.equal(meadow.digHole(24.2, 24.6), false, "no hole dug under it");
  meadow.reset(4);
  assert.deepEqual(meadow.burrows, []);
});
