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
  meadow.lower(21, 21);
  meadow.lower(21, 21);
  meadow.rain(21, 21);
  for (let tick = 0; tick < 100; tick += 1) meadow.tick();
  assert.equal(meadow.dig(21.5, 21.5), false, "not in the water");
  assert.equal(meadow.dig(-1, 5), false, "not off the meadow");
});

test("what she plants or digs on a burrow goes beside it, and a start-over fills it in", () => {
  const meadow = createMeadow({ seed: 3 });
  meadow.dig(24, 24);
  const flower = meadow.plant(24, 24, FLOWER);
  assert.ok(Math.hypot(meadow.flowerX[flower]! - 24, meadow.flowerY[flower]! - 24) >= BURROW_RADIUS + PLANT_SPREAD[FLOWER] - 1e-6, "the flower goes beside it");
  assert.equal(meadow.lower(24.2, 24.6), false, "no hole dug under it");
  meadow.reset(4);
  assert.deepEqual(meadow.burrows, []);
});

// Mick, 2026-12-21 (voice.note_31b90dc02517, ADR-0039 D5): "they naturally pick higher topology places to put their
// burrow."
test("ADR-0039 D5 with a hill and flat ground both free, a burrow's ground is on the hill", () => {
  const meadow = createMeadow({ seed: 3, growing: false });
  const flat = meadow.higherGround(24, 24, BURROW_RADIUS, 4)!;
  assert.ok(flat !== undefined, "free ground on the even glade");
  for (let tap = 0; tap < 3; tap += 1) assert.equal(meadow.raise(26.5, 24.5), true);
  const spot = meadow.higherGround(24, 24, BURROW_RADIUS, 4)!;
  assert.ok(Math.hypot(spot.x - 26.5, spot.y - 24.5) < 1, `on the hill (${spot.x.toFixed(2)}, ${spot.y.toFixed(2)})`);
  assert.ok(meadow.heightAt(spot.x, spot.y) > meadow.heightAt(24, 24) + 0.4, "high above the flat ground beside it");
  assert.equal(meadow.fits(spot.x, spot.y, BURROW_RADIUS), true, "and free");
  assert.equal(meadow.higherGround(24, 24, BURROW_RADIUS, 4, (x) => x < 25.5)!.x < 25.5, true, "only where it may go");
  assert.equal(meadow.dig(spot.x, spot.y), true);
});

// The fourth round's capture (increment_d1f69972fc8d): on her own forest, no hill raised, the burrow goes on the glade's
// natural rise, dug into its slope just below its top on the side the rabbit comes from, so it reads as dug into a hill.
test("ADR-0039 D5 on a fresh forest, the highest ground a rabbit reaches is the glade's rise, and its burrow goes into its slope", () => {
  for (const seed of [7, 8, 1, 2, 3]) {
    const meadow = createMeadow({ seed, growing: false });
    const middle = (meadow.glade.min + meadow.glade.max) / 2;
    const spot = meadow.higherGround(middle + 1, middle + 1, BURROW_RADIUS + 0.1, 8)!;
    assert.ok(spot !== undefined, `seed ${seed}: free ground`);
    const heights: number[] = [];
    for (let y = meadow.glade.min + 0.5; y < meadow.glade.max; y += 1) for (let x = meadow.glade.min + 0.5; x < meadow.glade.max; x += 1) heights.push(meadow.heightAt(x, y));
    heights.sort((a, b) => a - b);
    const at = meadow.heightAt(spot.x, spot.y);
    const median = heights[Math.floor(heights.length / 2)]!;
    assert.ok(at >= median + 0.25, `seed ${seed}: visibly higher than the glade (${at.toFixed(2)} against its middling ${median.toFixed(2)})`);
    assert.ok(heights.filter((h) => h < at).length >= 0.85 * heights.length, `seed ${seed}: above most of the glade`);
    const step = 0.3;
    const slope = Math.hypot(meadow.heightAt(spot.x + step, spot.y) - meadow.heightAt(spot.x - step, spot.y), meadow.heightAt(spot.x, spot.y + step) - meadow.heightAt(spot.x, spot.y - step)) / (2 * step);
    assert.ok(slope >= 0.15, `seed ${seed}: on the rise's slope, not its flat top (${slope.toFixed(2)})`);
  }
});
