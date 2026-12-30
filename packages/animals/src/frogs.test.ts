import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, type Meadow, SWAMP_AFTER, SWAMP_SECONDS } from "@little-forest/meadow/meadow";

import { forestEdge } from "./edges.ts";
import { ARRIVE_LILIES, createFrogs, type Frogs, FROGS_MOST, HOME, HOP_REACH, LEAVING, SAD } from "./frogs.ts";

// Frogs (ADR-0040 D7): they come by themselves to a swamp with lilies on it, as every animal does, and leave when the water does.

const MINUTE = 60;
// A pond in the middle of a meadow of one screen, kept full.
function pond(): { meadow: Meadow; frogs: Frogs; run: (seconds: number, each?: () => void) => void; fill: () => void; drain: () => void } {
  const meadow = createMeadow({ seed: 7, landWater: false, growing: false, flowering: false, drying: false });
  for (const [x, y] of [[22.5, 22.5], [25.5, 25.5]] as const) for (let tap = 0; tap < 4; tap += 1) assert.ok(meadow.lower(x, y));
  let full = true;
  const fill = (): void => {
    full = true;
    for (const [x, y] of [[22.5, 22.5], [25.5, 25.5]] as const) for (let shower = 0; shower < 3; shower += 1) meadow.rain(x, y);
  };
  fill();
  const frogs = createFrogs(meadow, { seed: 3 });
  const cell = 22 * meadow.size + 22;
  return {
    meadow,
    frogs,
    fill,
    drain() {
      full = false;
      meadow.depth.fill(0);
    },
    run(seconds, each) {
      for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) {
        if (full && tick % 100 === 0 && meadow.depth[cell]! < 0.2) fill();
        meadow.tick();
        frogs.tick();
        each?.();
      }
    },
  };
}

test("ADR-0040 D7 frogs come by themselves, last of all, once lilies stand on long-standing water: in from the forest's edge, hopping, to the pads", () => {
  const { meadow, frogs, run } = pond();
  const edge = forestEdge(meadow.size);
  run(SWAMP_AFTER + MINUTE);
  assert.equal(frogs.frogs.length, 0, "none for the water alone");
  let [first, liliesThen, longest, midair] = [-1, 0, 0, 0];
  let second = SWAMP_AFTER + MINUTE;
  run(SWAMP_SECONDS + 2 * MINUTE - second, () => {
    second += 1 / TICK_HZ;
    for (const frog of frogs.frogs) {
      if (first < 0) {
        [first, liliesThen] = [second, meadow.lilies.length];
        assert.ok(edge.beyond(frog.x, frog.y, -0.5), "in from the edge");
      }
      longest = Math.max(longest, Math.hypot(frog.x - frog.lastX, frog.y - frog.lastY));
      if (frog.hop > 0 && frog.hop < 1) midair += 1;
    }
    assert.ok(frogs.frogs.length <= FROGS_MOST);
  });
  assert.ok(first > SWAMP_AFTER + 2 * MINUTE && liliesThen >= ARRIVE_LILIES, `the first after ${first.toFixed(0)} s, to ${liliesThen} lilies`);
  assert.ok(longest <= HOP_REACH / 4 && midair > 20, "hop by hop, never a jump across the screen");
  assert.ok(frogs.frogs.length >= 2, `${frogs.frogs.length} frogs`);
  // One on its way to another pad sits up to half a second on the water between two hops: wait that out, a few seconds at the most.
  const between = (): boolean => frogs.frogs.some(({ state, hop, pad }) => state === HOME && hop === 0 && pad === undefined);
  for (let tick = 0; tick < 5 * TICK_HZ && between(); tick += 1) run(1 / TICK_HZ);
  const home = frogs.frogs.filter(({ state }) => state === HOME);
  assert.ok(home.length > 0);
  for (const frog of home) if (frog.hop === 0) assert.ok(frog.pad !== undefined && Math.hypot(frog.pad.x - frog.x, frog.pad.y - frog.y) < 0.01, "at home on a pad");
  const pads = home.map(({ pad }) => pad!.id);
  assert.equal(new Set(pads).size, pads.length, "each on its own");

  // They live there: they puff their throats, and hop from pad to pad.
  const been = new Set<number>();
  let croaked = 0;
  run(MINUTE, () => {
    for (const { pad, croak, hop } of frogs.frogs) {
      if (pad !== undefined && hop === 0) been.add(pad.id);
      if (croak > 0) croaked += 1;
    }
  });
  assert.ok(been.size > pads.length && croaked > 0, `${been.size} pads, puffing ${croaked} ticks`);
});

test("ADR-0040 D7 the frogs leave when the water does: they sit sadly first, then hop off by the edge; and water back in time keeps them", () => {
  const { meadow, frogs, run, drain, fill } = pond();
  run(SWAMP_SECONDS + 2 * MINUTE);
  const many = frogs.frogs.length;
  assert.ok(many >= 2);
  drain();
  run(35);
  assert.equal(frogs.frogs.length, many, "none is gone at once");
  fill();
  run(MINUTE);
  assert.ok(frogs.frogs.filter(({ state }) => state === HOME).length >= many - 1, "the water back, they stay");
  drain();
  let [sad, left] = [false, false];
  let last = frogs.frogs.map(({ id, x, y }) => ({ id, x, y }));
  const edge = forestEdge(meadow.size);
  run(4 * MINUTE, () => {
    sad ||= frogs.frogs.some(({ state }) => state === SAD);
    left ||= frogs.frogs.some(({ state }) => state === LEAVING);
    for (const { id, x, y } of last) if (!frogs.frogs.some((frog) => frog.id === id)) assert.ok(edge.beyond(x, y, -0.5), "gone only at the edge");
    last = frogs.frogs.map(({ id, x, y }) => ({ id, x, y }));
  });
  assert.ok(sad && left, "it shows first");
  assert.equal(frogs.frogs.length, 0, "and then they are gone");
});

test("a start-over has no frogs, and with no lilies none ever comes", () => {
  const { meadow, frogs, run, drain } = pond();
  drain();
  run(6 * MINUTE);
  assert.equal(frogs.frogs.length, 0);
  frogs.crowdIn(24, 24);
  meadow.reset(2);
  frogs.reset(2);
  assert.equal(frogs.frogs.length, 0);
});
