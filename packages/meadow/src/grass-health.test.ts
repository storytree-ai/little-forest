import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, DRY_AFTER, DRY_FROM, GRASS_FLOOR, LUSH_AFTER, type Meadow } from "./meadow.ts";

// The grass's hidden health (ADR-0051 D7): what pushes each patch's down and what pulls it up, the grass's height following it,
// and no dirt left by eating.

const SIZE = 24;
const middle = 12 * SIZE + 12;
const far = 2 * SIZE + 2;

function run(meadow: Meadow, seconds: number): void {
  for (let t = 0; t < seconds * TICK_HZ; t += 1) meadow.tick();
}

// A lush meadow, its every cell resting at this water in good sun, with none of the land's own water.
function lush(water = 0.55, drying = true): Meadow {
  const meadow = createMeadow({ seed: 1, size: SIZE, landWater: false, flowering: false, growing: false, drying });
  meadow.switchTo("clear");
  meadow.water.fill(water);
  meadow.restWater.fill(water);
  meadow.sun.fill(0.6);
  meadow.ground.fill(1);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  return meadow;
}

// The same, with every cell's health brought low, as if long grazed.
function worn(water = 0.55, drying = true): Meadow {
  const meadow = lush(water, drying);
  meadow.grassHealth.fill(0.2);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  return meadow;
}

test("2.1 the grass's height follows its health: low, it shrinks, and high, it grows, slowly either way", () => {
  const meadow = lush();
  const full = meadow.grass[middle]!;
  meadow.grassHealth[middle] = 0.4;
  run(meadow, 5);
  assert.ok(meadow.grass[middle]! < full && meadow.grass[middle]! > 0.7 * full, `it shrinks slowly (${meadow.grass[middle]!.toFixed(2)})`);
  run(meadow, 55);
  const low = meadow.grass[middle]!;
  assert.ok(low < 0.6 * full && low > 0.25 * full, `to a lower stand (${low.toFixed(2)} of ${full.toFixed(2)})`);
  assert.ok(Math.abs(meadow.grass[far]! - full) < 0.01, "where the healthy grass beside it stands as it did");
  meadow.grassHealth[middle] = 1;
  run(meadow, 60);
  assert.ok(meadow.grass[middle]! > 0.95 * full, "and well again, it grows back");
});

test("2.3 ADR-0051 D7 eating lowers the grass's health and leaves no dirt: the ground stays green, its grass short till something mends it", () => {
  const meadow = lush(0.55, false);
  const full = meadow.grass[middle]!;
  meadow.graze(12.5, 12.5, (full - GRASS_FLOOR) / 2);
  assert.ok(Math.abs(meadow.grassHealth[middle]! - 0.5) < 0.02, `half eaten, half its health (${meadow.grassHealth[middle]!.toFixed(2)})`);
  meadow.graze(2.5, 2.5, 5);
  assert.equal(meadow.grass[far], GRASS_FLOOR, "never below the floor");
  assert.ok(meadow.grassHealth[far]! < 0.01, "eaten down, none");
  run(meadow, 120);
  assert.equal(meadow.ground[middle], 1);
  assert.equal(meadow.ground[far], 1, "no dirt");
  assert.ok(Math.abs(meadow.grass[middle]! - (GRASS_FLOOR + full) / 2) < 0.03, "with no rain, no water and not her, it stands as short as they left it");
  assert.ok(meadow.grass[far]! < GRASS_FLOOR + 0.05);
});

test("2.1 ADR-0051 D7 long sun lowers it, slowly: nothing for the first minute, a little by the warning, and rain stops it", () => {
  const meadow = lush(0.6);
  run(meadow, DRY_FROM * 0.9);
  assert.equal(meadow.grassHealth[middle], 1, "for the first minute and more nothing shows");
  run(meadow, DRY_AFTER - DRY_FROM);
  const dried = meadow.grassHealth[middle]!;
  assert.ok(dried < 0.9 && dried > 0.5, `minutes of sun shrink it a little (${dried.toFixed(2)})`);
  const shaded = lush(0.6);
  shaded.sun.fill(0.4);
  run(shaded, DRY_FROM * 0.9 + DRY_AFTER - DRY_FROM);
  assert.ok(shaded.grassHealth[middle]! > dried, "less where the sun is weaker");
  meadow.switchTo("rain");
  run(meadow, 30);
  assert.ok(meadow.grassHealth[middle]! > dried, "and rain turns it round");
});

test("2.1 ADR-0051 D7 too little water lowers it, the drier the faster; ground with enough holds", () => {
  const [enough, dry, drier] = [lush(0.55, false), lush(0.3, false), lush(0.1, false)];
  for (const meadow of [enough, dry, drier]) run(meadow, 120);
  assert.equal(enough.grassHealth[middle], 1);
  assert.ok(dry.grassHealth[middle]! < 0.95 && drier.grassHealth[middle]! < dry.grassHealth[middle]!, `${dry.grassHealth[middle]!.toFixed(2)}, ${drier.grassHealth[middle]!.toFixed(2)}`);
  assert.ok(drier.grassHealth[middle]! > 0.4, "over minutes, not at once");
});

test("2.1 ADR-0051 D7 her working near raises it, only where she works", () => {
  const meadow = worn(0.55, false);
  for (let t = 0; t < 40 * TICK_HZ; t += 1) {
    meadow.stay(12.5, 12.5, t / TICK_HZ);
    meadow.tick();
  }
  assert.ok(Math.abs(meadow.grassHealth[far]! - 0.2) < 1e-6, "away from her it is as it was");
  assert.ok(meadow.grassHealth[middle]! > 0.4, `by her it mends (${meadow.grassHealth[middle]!.toFixed(2)})`);
  // What is eaten under her feet comes back while she stays, slowly.
  meadow.graze(12.5, 12.5, 1);
  const eaten = meadow.grassHealth[middle]!;
  const stay = (from: number, to: number): void => {
    for (let t = from * TICK_HZ; t < to * TICK_HZ; t += 1) meadow.stay(12.5, 12.5, t / TICK_HZ), meadow.tick();
  };
  stay(40, 45);
  assert.ok(meadow.grassHealth[middle]! < eaten + 0.2, "not at once");
  stay(45, 105);
  assert.ok(meadow.grassHealth[middle]! > eaten + 0.3, "but it does");
});

test("2.1 ADR-0051 D7 water near by raises it with nobody there, the nearer the faster, and holds it through long sun", () => {
  const meadow = worn();
  for (let dug = 0; dug < 3; dug += 1) assert.ok(meadow.lower(12.5, 12.5), "a hollow for the pool");
  // Kept full, but by no rain on the grass round it.
  const keep = (seconds: number): void => {
    for (let second = 0; second < seconds; second += 1) {
      meadow.depth[middle] = 0.2;
      run(meadow, 1);
    }
  };
  keep(30);
  assert.equal(meadow.open[middle], 1, "a pool stands");
  let beside = middle;
  while (meadow.open[beside] === 1) beside += 1;
  const [near, off] = [meadow.grassHealth[beside]!, meadow.grassHealth[beside + 3]!];
  keep(300);
  assert.ok(meadow.grassHealth[beside]! > near + 0.3, `beside it mends (${near.toFixed(2)} to ${meadow.grassHealth[beside]!.toFixed(2)})`);
  assert.ok(meadow.grassHealth[beside + 3]! - off < meadow.grassHealth[beside]! - near && meadow.grassHealth[beside + 3]! > off, "less, further off");
  assert.ok(meadow.grassHealth[far]! < 0.2, "and beyond its reach the sun wears it on");
});

test("2.1 ADR-0051 D7 rain raises it everywhere, and for a while after it stops", () => {
  const [meadow, left] = [worn(0.55, false), worn(0.55, false)];
  meadow.switchTo("rain");
  run(meadow, 45);
  run(left, 45);
  const rained = meadow.grassHealth[far]!;
  assert.ok(rained > 0.3 && rained < 0.6, `slowly (${rained.toFixed(2)})`);
  meadow.switchTo("clear");
  run(meadow, 45);
  assert.ok(meadow.grassHealth[far]! > rained + 0.1, "the ground still wet from it");
  assert.ok(Math.abs(left.grassHealth[far]! - 0.2) < 1e-6, "where none fell it is as it was");
  run(meadow, 200);
  const after = meadow.grassHealth[far]!;
  run(meadow, 60);
  assert.ok(Math.abs(meadow.grassHealth[far]! - after) < 1e-6, "but not for ever");
});

test("2.1 grass worn short counts as lush no more, so nothing comes up in it till it mends", () => {
  const meadow = lush(0.55, false);
  run(meadow, LUSH_AFTER);
  assert.ok(meadow.lushFor[middle]! >= LUSH_AFTER - 1);
  meadow.graze(12.5, 12.5, 1);
  run(meadow, 1);
  assert.equal(meadow.lushFor[middle], 0);
});

test("4.2 a start-over forgets how worn the grass was, and a forest that opens as desert opens with none", () => {
  const meadow = worn();
  meadow.reset(3);
  assert.ok(meadow.grassHealth.every((health) => health === 1));
  const sandy = createMeadow({ seed: 3, desert: true });
  assert.ok(sandy.grassHealth.every((health) => health === 0));
});
