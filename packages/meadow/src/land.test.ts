import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { DIRT_HALF } from "./dirt.ts";
import { createMeadow, FOREST_SIZE, GREEN_GROUND, GREEN_RADIUS, SPELL_SECONDS, type Meadow } from "./meadow.ts";
import { naturalLand, RELIEF } from "./terrain.ts";
import { FLOODED } from "./water.ts";

// The land and its water (ADR-0038 D5, ADR-0039; Mick, voice.note_84d6f4bddff4: "when we get rain ... you could flood
// the map and the water will naturally go down into the lower bits of the map"): each forest opens on its own natural
// heights, rain runs down them and pools in the low ground, and rain kept up floods the land. There is no river, stream or
// spring (ADR-0043 D2; Mick, voice.note_bd292b3e751f: "we can also remove the river and stream").

const MINUTE = 60 * TICK_HZ;

function run(meadow: Meadow, ticks: number): void {
  for (let t = 0; t < ticks; t += 1) meadow.tick();
}

// She dances for rain this many times at (x, y), the middle of the land unless told.
function rain(meadow: Meadow, spells: number, x = 24.5, y = 24.5): void {
  for (let spell = 0; spell < spells; spell += 1) {
    meadow.rainNear(x, y);
    run(meadow, SPELL_SECONDS * TICK_HZ);
  }
}

// The cells of the land (inside the dirt patches' reach).
function land(meadow: Meadow): number[] {
  const half = meadow.size / 2;
  return [...meadow.open.keys()].filter(
    (cell) => Math.abs((cell % meadow.size) + 0.5 - half) <= DIRT_HALF && Math.abs(Math.floor(cell / meadow.size) + 0.5 - half) <= DIRT_HALF,
  );
}
const deep = (meadow: Meadow): number => land(meadow).filter((cell) => meadow.depth[cell]! > FLOODED).length;
const wet = (meadow: Meadow): number => land(meadow).filter((cell) => meadow.open[cell] === 1).length;

test("each new forest opens on its own natural heights, and starting over opens the next on others", () => {
  const meadow = createMeadow({ seed: 3 });
  assert.deepEqual(meadow.height, naturalLand(3, meadow.size), "its seed's own land");
  assert.deepEqual(meadow.natural, meadow.height);
  const first = meadow.height.slice();
  const changes = meadow.landChanges;
  meadow.reset(4);
  assert.ok(meadow.landChanges > changes, "the land is drawn again");
  let differ = 0;
  for (const cell of land(meadow)) if (Math.abs(meadow.height[cell]! - first[cell]!) > 0.1) differ += 1;
  assert.ok(differ > 300, `a different land (${differ} cells differ)`);
  assert.equal(createMeadow({ seed: 4 }).height.join(), meadow.height.join(), "the same as a fresh forest from that seed");
});

test("ADR-0043 D2 a new forest has no river, stream or spring: no water stands or runs anywhere in it, and nothing marks where one was", () => {
  for (const seed of [1, 2, 5, 7]) {
    const meadow = createMeadow({ seed, size: FOREST_SIZE });
    for (const gone of ["stream", "bed", "streamLevel"]) assert.equal(gone in meadow, false, `no ${gone}`);
    run(meadow, MINUTE);
    assert.ok(meadow.depth.every((depth) => depth === 0) && meadow.pools.length === 0, `seed ${seed}: dry till it rains`);
    assert.equal(meadow.nearestWater(meadow.focus.x, meadow.focus.y), undefined);
    // No valley or spring's hill: along where it ran, from beyond the left of her first screen to the glade, the land is
    // its seed's natural waves alone, within their relief.
    const { minX, minY, maxX, maxY } = meadow.live;
    for (let y = minY; y < maxY; y += 1) for (let x = minX; x < maxX; x += 1) {
      const height = meadow.height[y * meadow.size + x]!;
      assert.ok(height >= 0 && height <= RELIEF + 1e-6, `seed ${seed}: natural land at (${x}, ${y}) (${height.toFixed(2)})`);
    }
  }
});

test("ADR-0043 D2 a new forest still opens with some green in her sight, and not only where she stands", () => {
  for (const seed of [1, 2, 3, 5, 7, 8, 9, 11]) {
    const meadow = createMeadow({ seed });
    const half = meadow.size / 2;
    let [here, round] = [0, 0];
    for (let cell = 0; cell < meadow.ground.length; cell += 1) {
      if (meadow.ground[cell]! < GREEN_GROUND) continue;
      const away = Math.hypot((cell % meadow.size) + 0.5 - half, Math.floor(cell / meadow.size) + 0.5 - half);
      if (away < GREEN_RADIUS) here += 1;
      else if (away < 11) round += 1;
    }
    assert.ok(here >= 8, `seed ${seed}: she starts on green (${here} cells)`);
    assert.ok(round >= 8, `seed ${seed}: with more in sight (${round} cells)`);
  }
});

test("rain runs downhill and pools in the low ground: two dances leave most of the land dry and make pools in the hollows near her", () => {
  for (const seed of [2, 6]) {
    const meadow = createMeadow({ seed });
    assert.equal(meadow.pools.length, 0, "a fresh forest has no pools");
    rain(meadow, 2);
    run(meadow, 20 * TICK_HZ);
    const cells = land(meadow);
    assert.ok(wet(meadow) > 0, `seed ${seed}: rain pools water`);
    assert.ok(wet(meadow) < cells.length * 0.2, `seed ${seed}: most of the land stays dry (${wet(meadow)} of ${cells.length} cells wet)`);
    for (const pool of meadow.pools) {
      const cell = Math.floor(pool.y) * meadow.size + Math.floor(pool.x);
      assert.equal(meadow.open[cell], 1, "a pool is a cell of open water");
    }
    // The pools lie in the low ground: in the lower half of the land's heights.
    const heights = cells.map((cell) => meadow.height[cell]!).sort((a, b) => a - b);
    const middling = heights[Math.floor(heights.length / 2)]!;
    const low = cells.filter((cell) => meadow.open[cell] === 1 && meadow.height[cell]! <= middling).length;
    assert.ok(low >= 0.9 * wet(meadow), `seed ${seed}: pooled in the low ground (${low} of ${wet(meadow)} in its lower half)`);
  }
});

// Mick (voice.note_2944851c59b1): "it flooded the area really, really quickly ... the sun didn't dry up the water".
test("ADR-0040 one rain dance never floods, nor dancing on and on in one place: it only widens the pools by her", () => {
  for (const seed of [1, 2, 3, 7]) {
    const meadow = createMeadow({ seed, growing: false, flowering: false });
    const cells = land(meadow).length;
    rain(meadow, 1);
    assert.equal(deep(meadow), 0, `seed ${seed}: one dance floods nothing`);
    assert.ok(wet(meadow) < cells * 0.02, `seed ${seed}: small pools at most (${wet(meadow)} of ${cells} cells)`);
    rain(meadow, 11);
    // At most the very bottom of a deep hollow, filled to its brim, stands just past the flood's line.
    assert.ok(deep(meadow) <= 2, `seed ${seed}: nor do a dozen (${deep(meadow)} cells deep)`);
    assert.ok(wet(meadow) > 0 && wet(meadow) < cells * 0.15, `seed ${seed}: a dozen leave the land mostly dry (${wet(meadow)} of ${cells})`);
  }
});

test("a flood, rain kept up all over the land, draws back visibly in the sun, then clears", () => {
  for (const seed of [2, 7]) {
    const meadow = createMeadow({ seed, growing: false, flowering: false });
    const cells = land(meadow).length;
    for (const cell of land(meadow)) meadow.depth[cell] = meadow.depth[cell]! + 0.25;
    run(meadow, 20 * TICK_HZ);
    const flood = wet(meadow);
    assert.ok(flood > cells * 0.4 && deep(meadow) > cells * 0.05, `seed ${seed}: flooded (${flood} of ${cells} wet, ${deep(meadow)} deep)`);
    run(meadow, MINUTE);
    const shrunk = wet(meadow);
    assert.ok(shrunk < flood * 0.75, `seed ${seed}: a minute on it has drawn back plainly (${flood} then ${shrunk})`);
    run(meadow, 4 * MINUTE);
    assert.equal(deep(meadow), 0, `seed ${seed}: in five minutes nothing is flooded`);
    assert.ok(wet(meadow) < cells * 0.2, `seed ${seed}: only pools are left (${wet(meadow)})`);
  }
});

// Mick (voice.note_07a3646ccda7): "make the drying up really really slow ... you just want to make it rain every once
// in a while": the pools of a few rain dances outlast a play session, shrinking as they go.
test("a pool dries really, really slowly, visibly shrinking: a few dances' pools still there ten minutes on, and gone in the end", () => {
  const meadow = createMeadow({ seed: 2 });
  rain(meadow, 3);
  run(meadow, 20 * TICK_HZ);
  const full = wet(meadow);
  assert.ok(full > 0);
  run(meadow, 10 * MINUTE);
  const later = wet(meadow);
  assert.ok(later > 0 && later < full, `ten minutes on, smaller but still there (${full} then ${later})`);
  run(meadow, 45 * MINUTE);
  assert.equal(wet(meadow), 0, "dried up in the end");
  assert.equal(meadow.pools.length, 0, "no water is left");
});

test("standing water keeps what grows out of it, and feeds the ground round it", () => {
  const meadow = createMeadow({ seed: 2, growing: false });
  rain(meadow, 2);
  run(meadow, 20 * TICK_HZ);
  const pool = meadow.pools[0]!;
  const [px, py] = [pool.x, pool.y];
  assert.equal(meadow.fits(px, py, 0.2), false, "nothing goes in the water");
  const beside = [1, -1, meadow.size, -meadow.size].map((step) => Math.floor(py) * meadow.size + Math.floor(px) + step).find((cell) => meadow.open[cell] === 0);
  if (beside !== undefined) assert.ok(meadow.fed[beside]! > 0, "the ground beside a pool is fed by it");
});

test("the rabbits drink at rain's pools: the nearest water is the nearest pool's edge", () => {
  const meadow = createMeadow({ seed: 2 });
  rain(meadow, 2);
  const shore = meadow.nearestWater(24, 24);
  assert.ok(shore !== undefined && meadow.pools.some((pool) => Math.abs(Math.hypot(pool.x - shore.x, pool.y - shore.y) - pool.radius) < 1e-6), "on a pool's edge");
  assert.ok(meadow.pools.every((pool) => Math.hypot(pool.x - 24, pool.y - 24) - pool.radius >= shore.distance - 1e-6), "and none is nearer");
});

test("starting over dries the land", () => {
  const meadow = createMeadow({ seed: 2 });
  rain(meadow, 2);
  run(meadow, 20 * TICK_HZ);
  assert.ok(wet(meadow) > 0);
  meadow.reset(4);
  assert.equal(wet(meadow), 0);
  assert.equal(meadow.pools.length, 0);
  assert.ok(meadow.depth.every((depth) => depth === 0));
});
