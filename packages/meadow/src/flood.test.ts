import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, DROWNING, FLOWER, GRASS_FLOOR, GREEN_GROUND, HEALTHY, LONG_GRASS, type Meadow, type PlantKind, SHRUB, TREE } from "./meadow.ts";

// A flood clears every plant that is not a tree (ADR-0046 D5; Mick, voice.note_6c5d0956644c: "Flooding can the the natural
// clearing for anything that's not a tree"; voice.note_8ec018ebb2a5: "Flooding clears plants, doesn't need to be moving
// water"): after a warning, and never by rain that leaves no water standing.

const MINUTE = 60;
const KINDS: [string, PlantKind][] = [["a flower", FLOWER], ["a shrub", SHRUB], ["long grass", LONG_GRASS]];

function run(meadow: Meadow, seconds: number): void {
  for (let t = 0; t < seconds * TICK_HZ; t += 1) meadow.tick();
}

// All lush green in comfortable water and sun, nothing coming up in it but what a test sets.
function lushMeadow(landWater = false): Meadow {
  const meadow = createMeadow({ seed: 1, size: landWater ? 48 : 24, growing: false, flowering: false, landWater });
  meadow.ground.fill(1);
  if (!landWater) for (const column of [meadow.water, meadow.restWater]) column.fill(0.55);
  meadow.sun.fill(0.6);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  return meadow;
}

const SPOT = { x: 10.5, y: 10.5 };
const cellOf = (meadow: Meadow, { x, y }: { x: number; y: number }): number => Math.floor(y) * meadow.size + Math.floor(x);
// A full-grown plant just there, whatever stands round it.
function grown(meadow: Meadow, kind: PlantKind, at = SPOT): number {
  const plant = meadow.crowdIn(at.x, at.y, kind);
  meadow.flowerGrowth[plant] = 1;
  return plant;
}
const kindsStanding = (meadow: Meadow): number[] => Array.from(meadow.flowerKind.slice(0, meadow.flowerCount));
// Still water stands on the spot, this deep; or is gone from all the land.
function flood(meadow: Meadow): void {
  meadow.lower(SPOT.x, SPOT.y);
  for (let k = 0; k < 8; k += 1) meadow.rain(SPOT.x, SPOT.y);
}

test("3.2 still water clears every kind of plant but a tree: each droops first, then is gone, and the tree stands", () => {
  for (const [name, kind] of [...KINDS, ["a tree", TREE] as [string, PlantKind]]) {
    const meadow = lushMeadow();
    flood(meadow);
    const plant = grown(meadow, kind);
    run(meadow, 5);
    assert.equal(meadow.open[cellOf(meadow, SPOT)], 1, "under water");
    if (kind === TREE) {
      run(meadow, 5 * MINUTE);
      assert.equal(meadow.flowerCount, 1, "the tree stands through it");
      assert.equal(meadow.flowerHealth[plant], 1);
      assert.equal(meadow.harm(plant), HEALTHY);
      continue;
    }
    assert.equal(meadow.harm(plant), DROWNING, `${name} droops`);
    assert.ok(meadow.flowerHealth[plant]! > 0.5 && meadow.flowerHealth[plant]! < 1, `${name} is still alive`);
    run(meadow, 10);
    assert.equal(meadow.flowerCount, 1, `${name} is seen drooping for some time`);
    run(meadow, 30);
    assert.equal(meadow.flowerCount, 0, `${name} is cleared`);
  }
});

test("3.2 a sapling stands through a flood too", () => {
  const meadow = lushMeadow();
  flood(meadow);
  meadow.crowdIn(SPOT.x, SPOT.y, TREE);
  run(meadow, 2 * MINUTE);
  assert.deepEqual(kindsStanding(meadow), [TREE]);
});

test("2.3 and 3.2 grass under water thins to its floor and its ground goes bare, slowly; once the water goes it is bare, and greens again", () => {
  const meadow = lushMeadow();
  const cell = cellOf(meadow, SPOT);
  const lush = meadow.grass[cell]!;
  flood(meadow);
  run(meadow, 5);
  assert.equal(meadow.open[cell], 1);
  assert.ok(meadow.grass[cell]! < lush && meadow.grass[cell]! > lush / 2, `it thins first (${meadow.grass[cell]!.toFixed(2)} of ${lush.toFixed(2)})`);
  assert.ok(meadow.ground[cell]! > 0.5 && meadow.ground[cell]! < 1);
  run(meadow, 40);
  assert.equal(meadow.grass[cell], GRASS_FLOOR, "to its floor, never below");
  assert.equal(meadow.ground[cell], 0, "and the ground is bare");
  meadow.depth.fill(0);
  run(meadow, 1);
  assert.equal(meadow.open[cell], 0, "the water is gone");
  assert.ok(meadow.ground[cell]! < 0.1, "and leaves bare ground, not green");
  meadow.switchTo("rain");
  run(meadow, 3 * MINUTE);
  assert.ok(meadow.ground[cell]! >= GREEN_GROUND, `which greens again through its muddy recovery (${meadow.ground[cell]!.toFixed(2)})`);
  assert.ok(meadow.grass[cell]! < 0.5, "the ground's first green comes before its grass");
  run(meadow, 3 * MINUTE);
  assert.ok(meadow.grass[cell]! > 0.5, "then the grass grows back");
});

test("3.2 a short flood clears nothing: what drooped in it recovers once the water goes", () => {
  for (const [name, kind] of KINDS) {
    const meadow = lushMeadow();
    const cell = cellOf(meadow, SPOT);
    flood(meadow);
    const plant = grown(meadow, kind);
    run(meadow, 12);
    assert.ok(meadow.flowerHealth[plant]! < 0.8, `${name} drooped`);
    meadow.depth.fill(0);
    run(meadow, MINUTE);
    assert.equal(meadow.flowerCount, 1, `${name} lives`);
    assert.equal(meadow.flowerHealth[plant], 1, `${name} is well again`);
    assert.equal(meadow.harm(plant), HEALTHY);
    assert.ok(meadow.ground[cell]! > 0.9, "and its ground is green again");
  }
});

test("3.1 and 3.2 a flood that comes from the switch alone clears all but the trees where it stands, more the longer it rains, and nothing where no water stands", () => {
  const cleared: number[] = [];
  for (const minutes of [1.5, 10]) {
    const meadow = lushMeadow(true);
    for (let y = 6.5; y < 42; y += 3) for (let x = 6.5; x < 42; x += 3) KINDS.concat([["a tree", TREE]]).forEach(([, kind], k) => grown(meadow, kind, { x: x + (k % 2) * 1, y: y + Math.floor(k / 2) }));
    const all = kindsStanding(meadow);
    const trees = all.filter((kind) => kind === TREE).length;
    const stood = Array.from(all.keys(), (plant) => ({ kind: all[plant]!, x: meadow.flowerX[plant]!, y: meadow.flowerY[plant]! }));
    const wet = new Uint8Array(meadow.open.length);
    meadow.switchTo("rain");
    for (let second = 0; second < minutes * MINUTE; second += 1) {
      run(meadow, 1);
      for (let cell = 0; cell < wet.length; cell += 1) if (meadow.open[cell] === 1 || meadow.puddle[cell] === 1) wet[cell] = 1;
    }
    const still = new Set(Array.from({ length: meadow.flowerCount }, (_, plant) => `${meadow.flowerX[plant]} ${meadow.flowerY[plant]}`));
    assert.equal(kindsStanding(meadow).filter((kind) => kind === TREE).length, trees, "every tree stands");
    const lost = stood.filter(({ x, y }) => !still.has(`${Math.fround(x)} ${Math.fround(y)}`));
    for (const { x, y } of lost) assert.equal(wet[cellOf(meadow, { x, y })], 1, "nothing goes where no water stood");
    if (minutes === 10) assert.equal(new Set(lost.map(({ kind }) => kind)).size, KINDS.length, "and every other kind goes");
    cleared.push(lost.length);
    const share = lost.length / (all.length - trees);
    assert.ok(share < 0.4, `most of the land's plants stand (${(share * 100).toFixed(0)}% cleared after ${minutes} minutes)`);
  }
  assert.ok(cleared[1]! > 2 * cleared[0]! && cleared[1]! > 10, `a long rain clears more than a short spell (${cleared.join(" then ")})`);
});

test("3.2 a puddle on soaked ground drowns what stands in it as open water does, but for a tree", () => {
  const meadow = lushMeadow();
  const plants = ([...KINDS.map(([, kind]) => kind), TREE] as PlantKind[]).map((kind, k) => grown(meadow, kind, { x: 4.5 + k * 4, y: 10.5 }));
  for (const plant of plants) meadow.water[cellOf(meadow, { x: meadow.flowerX[plant]!, y: 10.5 })] = meadow.restWater[cellOf(meadow, { x: meadow.flowerX[plant]!, y: 10.5 })] = 0.95;
  run(meadow, 10);
  assert.deepEqual(plants.map((plant) => meadow.harm(plant)), [DROWNING, DROWNING, DROWNING, HEALTHY]);
  run(meadow, MINUTE);
  assert.deepEqual(kindsStanding(meadow), [TREE]);
});

test("3.1 rain that leaves no water standing clears nothing", () => {
  const meadow = lushMeadow();
  for (const [k, [, kind]] of KINDS.entries()) grown(meadow, kind, { x: 6.5 + k * 3, y: 6.5 });
  meadow.switchTo("rain");
  run(meadow, 10 * MINUTE);
  assert.ok(meadow.open.every((open) => open === 0) && meadow.puddle.every((wet) => wet === 0), "none stands");
  // The flower may have seeded others since.
  assert.deepEqual(kindsStanding(meadow).slice(0, 3), KINDS.map(([, kind]) => kind));
  assert.ok(meadow.flowerHealth.slice(0, 3).every((health) => health === 1));
  assert.ok(meadow.ground.every((ground) => ground > 0.99));
});

test("3.2 what the forest was set out with is washed as a plant is: spared by a short flood, and once cleared, gone till a start-over", () => {
  const meadow = lushMeadow();
  const cell = cellOf(meadow, SPOT);
  flood(meadow);
  run(meadow, 12);
  assert.ok(meadow.washed[cell]! > 0.2 && meadow.washed[cell]! < 0.6, `on its way (${meadow.washed[cell]})`);
  meadow.depth.fill(0);
  run(meadow, 20);
  assert.equal(meadow.washed[cell], 0, "a short flood is made good");
  flood(meadow);
  run(meadow, 45);
  assert.equal(meadow.washed[cell], 1);
  meadow.depth.fill(0);
  run(meadow, MINUTE);
  assert.equal(meadow.washed[cell], 1, "what it cleared stays cleared");
  assert.equal(meadow.washed[cellOf(meadow, { x: 20.5, y: 20.5 })], 0, "only where the water stood");
  meadow.reset(1);
  assert.equal(meadow.washed[cell], 0);
});

test("3.2 land she comes back to has been flooded as the rest was: what stands under its water has been cleared, but for the trees", () => {
  const meadow = createMeadow({ seed: 7, size: 144, growing: false, flowering: false });
  const { minX, minY } = meadow.live;
  for (let y = minY + 1; y < minY + 20; y += 1) for (let x = minX + 1; x < minX + 20; x += 1) grown(meadow, (x + y) % 2 === 0 ? FLOWER : TREE, { x: x + 0.5, y: y + 0.5 });
  meadow.follow(120, 120);
  meadow.switchTo("rain");
  run(meadow, 8 * MINUTE);
  meadow.follow(72, 72);
  meadow.tick();
  let flooded = 0;
  for (let plant = 0; plant < meadow.flowerCount; plant += 1) {
    if (meadow.open[cellOf(meadow, { x: meadow.flowerX[plant]!, y: meadow.flowerY[plant]! })] === 0) continue;
    flooded += 1;
    assert.equal(meadow.flowerKind[plant], TREE, "only trees stand in the water");
  }
  assert.ok(flooded > 3, `some do (${flooded})`);
});
