import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { DIRT_HALF } from "./dirt.ts";
import { createMeadow, GREEN_GROUND, GROUND_WET, SPELL_SECONDS, type Meadow } from "./meadow.ts";
import { naturalLand } from "./terrain.ts";
import { FLOODED, STREAM_RADIUS, streamIn, waterDistance } from "./water.ts";

// The land and its water (ADR-0038 D5, ADR-0039; Mick, voice.note_84d6f4bddff4: "when we get rain ... you could flood
// the map and the water will naturally go down into the lower bits of the map"): each forest opens on its own natural
// heights, rain runs down them and pools in the low ground, rain kept up floods the land, and a thin stream runs down
// from its spring near one edge with green round it.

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

// The cells of the land (inside the dirt patches' reach), away from the stream's bed.
function land(meadow: Meadow): number[] {
  const half = meadow.size / 2;
  return [...meadow.open.keys()].filter(
    (cell) => meadow.bed[cell] === 0 && Math.abs((cell % meadow.size) + 0.5 - half) <= DIRT_HALF && Math.abs(Math.floor(cell / meadow.size) + 0.5 - half) <= DIRT_HALF,
  );
}
const deep = (meadow: Meadow): number => land(meadow).filter((cell) => meadow.depth[cell]! > FLOODED).length;
const wet = (meadow: Meadow): number => land(meadow).filter((cell) => meadow.open[cell] === 1).length;

test("each new forest opens on its own natural heights, and starting over opens the next on others", () => {
  const meadow = createMeadow({ seed: 3 });
  assert.deepEqual(meadow.height, naturalLand(3, meadow.size, meadow.stream), "its seed's own land");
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

test("a thin stream runs from its spring near one edge of the land down its valley, with green round it", () => {
  const meadow = createMeadow({ seed: 5 });
  const half = meadow.size / 2;
  const stream = meadow.stream!;
  assert.deepEqual(stream, streamIn(meadow.size));
  assert.ok(stream.radius === STREAM_RADIUS && STREAM_RADIUS <= 0.25, "thin: a ribbon half a cell wide or less");
  const [sx, sy] = [stream.points[0]! - half, stream.points[1]! - half];
  assert.ok(Math.max(Math.abs(sx), Math.abs(sy)) > DIRT_HALF - 2, "it rises at the land's edge");
  const [ex, ey] = [stream.points.at(-2)!, stream.points.at(-1)!];
  assert.ok(Math.hypot(ex - half, ey - half) < 10, "and runs into her part of the forest");
  assert.ok(meadow.allWater.includes(stream), "it is water the forest holds");
  let [green, near] = [0, 0];
  for (let cell = 0; cell < meadow.size ** 2; cell += 1) {
    const away = waterDistance([stream], (cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5);
    if (meadow.bed[cell] === 1) assert.ok(meadow.depth[cell]! === 0 || Math.abs(meadow.height[cell]! + meadow.depth[cell]! - meadow.streamLevel[cell]!) < 1e-6);
    if (away > 0 && away < 1.5) {
      near += 1;
      if (meadow.ground[cell]! >= GREEN_GROUND) green += 1;
    }
  }
  assert.ok(green / near > 0.8, `green round it from the start (${green} of ${near})`);
  assert.equal(wet(meadow), 0, "and no standing water anywhere else");
});

test("the stream never dries, and keeps the ground beside it wet and green", () => {
  const meadow = createMeadow({ seed: 5 });
  meadow.water.fill(0.3);
  meadow.restWater.fill(0.3);
  run(meadow, 8 * MINUTE);
  const stream = meadow.stream!;
  for (let cell = 0; cell < meadow.size ** 2; cell += 1) if (meadow.bed[cell] === 1) assert.ok(Math.abs(meadow.height[cell]! + meadow.depth[cell]! - meadow.streamLevel[cell]!) < 1e-6, "still full after long sunshine");
  // A cell beside the stream on the land, past its middle.
  const [x, y] = [stream.points.at(-20)!, stream.points.at(-19)!];
  const beside = Math.floor(y + 1) * meadow.size + Math.floor(x);
  assert.ok(waterDistance([stream], Math.floor(x) + 0.5, Math.floor(y + 1) + 0.5) < 1.5);
  assert.ok(meadow.water[beside]! > GROUND_WET, `the ground beside it is wet (${meadow.water[beside]!.toFixed(2)})`);
  assert.ok(meadow.ground[beside]! >= GREEN_GROUND, "and green");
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
      const cell = Math.floor(pool.points[1]!) * meadow.size + Math.floor(pool.points[0]!);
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
    assert.equal(deep(meadow), 0, `seed ${seed}: nor do a dozen`);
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
    // The spring's hill stands out of it, and its run down carries off what comes to its foot (ADR-0040 D6).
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
  assert.ok(meadow.allWater.length === 1, "only the stream is left");
});

test("standing water keeps what grows out of it, and feeds the ground round it", () => {
  const meadow = createMeadow({ seed: 2, growing: false });
  rain(meadow, 2);
  run(meadow, 20 * TICK_HZ);
  const pool = meadow.pools[0]!;
  const [px, py] = [pool.points[0]!, pool.points[1]!];
  assert.equal(meadow.fits(px, py, 0.2), false, "nothing goes in the water");
  const beside = [1, -1, meadow.size, -meadow.size].map((step) => Math.floor(py) * meadow.size + Math.floor(px) + step).find((cell) => meadow.open[cell] === 0);
  if (beside !== undefined) assert.ok(meadow.fed[beside]! > 0, "the ground beside a pool is fed by it");
});

test("the rabbits drink at any water: the nearest water is the stream in a fresh forest", () => {
  const meadow = createMeadow({ seed: 2 });
  const stream = meadow.stream!;
  const shore = meadow.nearestWater(stream.points.at(-2)! + 3, stream.points.at(-1)!);
  assert.ok(shore !== undefined && shore.distance < 3.1, "the stream's end is the water nearby");
});

test("starting over dries the land; the stream stays", () => {
  const meadow = createMeadow({ seed: 2 });
  rain(meadow, 2);
  run(meadow, 20 * TICK_HZ);
  assert.ok(wet(meadow) > 0);
  meadow.reset(4);
  assert.equal(wet(meadow), 0);
  assert.equal(meadow.allWater.length, 1);
  assert.ok(meadow.depth.every((depth, cell) => depth === 0 || meadow.bed[cell] === 1), "no water off the stream's bed");
});
