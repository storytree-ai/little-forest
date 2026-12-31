import { test } from "node:test";
import assert from "node:assert/strict";

import { createSpirit } from "./spirit.ts";
import { CHASES_FOR, CHASES_WITHIN, createWork, FIRST_STAY, type Surroundings } from "./work.ts";

const FRAME = 1 / 30;
const NOTHING: Surroundings = { spot: () => undefined, rabbit: () => undefined, find: () => undefined, dry: () => true, company: () => false, fox: () => undefined };

function atWork(around: Partial<Surroundings>, random = () => 0.5) {
  const spirit = createSpirit(20, 20);
  const work = createWork(spirit, { ...NOTHING, ...around }, random);
  const run = (seconds: number, free: boolean | (() => boolean) = true, watch: () => void = () => {}): void => {
    for (let k = 0; k * FRAME < seconds; k += 1) {
      spirit.step(FRAME);
      work.step(FRAME, typeof free === "function" ? free() : free);
      watch();
    }
  };
  return { spirit, work, run };
}

test("ADR-0051 D1 left alone she stays a while, strolls to somewhere else, slowly, and stays there", () => {
  let asked = 0;
  const h = atWork({ spot: () => ({ x: 20 + 5 * ((asked += 1) % 2), y: 20 }) });
  h.run(FIRST_STAY - 1);
  assert.equal(h.work.doing, "stays");
  let [fastest, was, strolls, before] = [0, h.spirit.x, 0, "stays"];
  h.run(240, true, () => {
    fastest = Math.max(fastest, Math.abs(h.spirit.x - was) / FRAME);
    was = h.spirit.x;
    if (h.work.doing !== before && h.work.doing === "strolls") strolls += 1;
    before = h.work.doing;
  });
  assert.ok(strolls >= 4 && strolls <= 12, `now and again, not all the time (${strolls} in four minutes)`);
  assert.ok(fastest > 0.5 && fastest < 3, `at a walk (${fastest.toFixed(1)} cells a second)`);
});

test("ADR-0051 D1 she sets off nowhere while a tap or an event has her, nor while a rabbit is coming to her", () => {
  const spot = () => ({ x: 25, y: 20 });
  const busy = atWork({ spot });
  busy.run(200, false);
  assert.deepEqual([busy.spirit.x, busy.work.doing], [20, "stays"]);
  let company = true;
  const kept = atWork({ spot, company: () => company });
  kept.run(FIRST_STAY + 5);
  assert.equal(kept.spirit.x, 20, "she waits for it");
  company = false;
  kept.run(1);
  assert.equal(kept.work.doing, "strolls");
  company = true;
  const long = atWork({ spot, company: () => company });
  long.run(90);
  assert.notEqual(long.spirit.x, 20, "but not for ever");
});

test("ADR-0047 D7 she chases a rabbit in play: easing off and to a stop, never catching it, and rests before the next", () => {
  const rabbit = { x: 23, y: 20 };
  const h = atWork({ rabbit: () => 7, find: (id) => (id === 7 ? rabbit : undefined) });
  let [nearest, longest, lasted, chases, was, speed, jolt] = [Infinity, 0, 0, 0, h.spirit.x, 0, 0];
  h.run(100, true, () => {
    if (h.work.playmate !== undefined) {
      if (lasted === 0) chases += 1;
      lasted += FRAME;
      rabbit.x += 2.6 * FRAME;
      nearest = Math.min(nearest, rabbit.x - h.spirit.x);
    } else lasted = 0;
    longest = Math.max(longest, lasted);
    const now = Math.abs(h.spirit.x - was) / FRAME;
    jolt = Math.max(jolt, Math.abs(now - speed));
    [was, speed] = [h.spirit.x, now];
  });
  assert.ok(h.spirit.x > 25, "she ran after it");
  assert.ok(chases >= 1 && chases <= 3, `now and then (${chases})`);
  assert.ok(longest <= CHASES_FOR + 1.5, `short (${longest.toFixed(1)} s)`);
  assert.ok(nearest > 0.5, `never caught (${nearest.toFixed(2)} cells)`);
  assert.ok(jolt < 0.5, `no sudden start or stop (${jolt.toFixed(2)} cells a second in a frame)`);
});

test("a chase ends at the water's edge, when the rabbit is gone, and at once when a tap has her", () => {
  const rabbit = { x: 24, y: 20 };
  const water = atWork({ rabbit: () => 1, find: () => ({ x: h.x + 4, y: 20 }), dry: (x) => x < 23 });
  const h = water.spirit;
  water.run(60);
  assert.ok(h.x > 21 && h.x < 23, `she stops on the bank (${h.x.toFixed(2)})`);
  let there = true;
  const gone = atWork({ rabbit: () => (there ? 1 : undefined), find: () => (there ? rabbit : undefined) });
  while (gone.work.playmate === undefined) gone.run(FRAME);
  gone.run(0.5);
  there = false;
  gone.run(1);
  assert.equal(gone.work.doing, "stays");
  assert.equal(gone.spirit.travelling, false);
  const tapped = atWork({ rabbit: () => 1, find: () => ({ x: tapped.spirit.x + 3, y: 20 }) });
  while (tapped.work.playmate === undefined) tapped.run(FRAME);
  tapped.spirit.goTo(10, 10, () => {});
  tapped.run(6, false);
  assert.deepEqual([tapped.spirit.x, tapped.spirit.y, tapped.work.playmate], [10, 10, undefined]);
});

test("2.7 one chase after another never takes her far from where she was last left", () => {
  const h = atWork({ rabbit: () => 1, find: () => ({ x: h.spirit.x + 3, y: 20 }) });
  let furthest = 0;
  h.run(300, true, () => (furthest = Math.max(furthest, h.spirit.x - 20)));
  assert.ok(furthest > 8 && furthest < CHASES_WITHIN + 2, `${furthest.toFixed(1)} cells`);
});

test("4.11 a fox that tries near her she runs at, whatever she was at, never up to it, and stops as it goes", () => {
  const fox = { x: 26, y: 20 };
  let here = true;
  const h = atWork({ fox: () => (here ? fox : undefined), spot: () => ({ x: 14, y: 20 }) });
  h.run(0.1);
  assert.equal(h.work.doing, "shoos");
  let nearest = Infinity;
  h.run(6, true, () => (nearest = Math.min(nearest, fox.x - h.spirit.x)));
  assert.ok(h.spirit.x > 21, `she ran at it (${h.spirit.x.toFixed(1)})`);
  assert.ok(nearest > 1.5, `not up to it (${nearest.toFixed(1)})`);
  here = false;
  h.run(1);
  assert.deepEqual([h.work.doing, h.spirit.travelling, h.work.playmate], ["stays", false, undefined]);
});

test("4.11 a tap or an event has her before any fox, and she stops short of water", () => {
  const busy = atWork({ fox: () => ({ x: 26, y: 20 }) });
  busy.run(5, false);
  assert.deepEqual([busy.spirit.x, busy.work.doing], [20, "stays"]);
  const bank = atWork({ fox: () => ({ x: 28, y: 20 }), dry: (x) => x < 22 });
  bank.run(4);
  assert.ok(bank.spirit.x < 22, `${bank.spirit.x.toFixed(1)}`);
});
