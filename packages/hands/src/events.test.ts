import { test } from "node:test";
import assert from "node:assert/strict";

import { createMeadow } from "@little-forest/meadow/meadow";

import { CLOSES, createEvents, EVENT_MOST, type GameEvent, OPENS } from "./events.ts";
import { createPlay, SETTLE_SECONDS } from "./play.ts";
import { createSpirit } from "./spirit.ts";

const FRAME = 1 / 60;

// An event that lasts this long, and what she tapped in it.
function lasting(seconds: number, asks = false): GameEvent & { taps: number[][] } {
  let left = seconds;
  const taps: number[][] = [];
  return {
    taps,
    step: (passed) => (left -= passed) > 0,
    look: () => ({ x: 3, y: 4 }),
    ...(asks ? { tap: (x: number, y: number) => void taps.push([x, y]) } : {}),
  };
}

test("2.6 ADR-0047 D3 an event opens with a change she can see, has her walking, and gives it back by the same move in reverse", () => {
  const said: string[] = [];
  const events = createEvents(() => said.push("begun"), () => said.push("ended"));
  assert.deepEqual([events.locked, events.shown, events.cue, events.look], [false, false, 0, undefined]);
  assert.equal(events.begin(lasting(3)), true);
  assert.ok(events.locked && events.shown, "from its first moment");
  const opening: number[] = [];
  for (let t = 0; t < 2.9; t += FRAME) {
    events.step(FRAME);
    opening.push(events.cue);
    assert.deepEqual(events.look, { x: 3, y: 4 });
  }
  assert.ok(opening[Math.round(OPENS / 2 / FRAME)]! > 0.3 && opening.at(-1) === 1, "the cue comes on");
  const closing: number[] = [];
  let ran = 0;
  while (events.locked && ran < 10) {
    events.step(FRAME);
    ran += FRAME;
    closing.push(events.cue);
    if (!events.shown) assert.equal(events.look, undefined, "the camera sets off back to her");
  }
  assert.ok(Math.abs(ran - 0.1 - CLOSES) < 0.1, `it closes in ${ran.toFixed(2)} s`);
  for (const [k, cue] of [...opening, ...closing].entries()) {
    const before = [...opening, ...closing][k - 1] ?? 0;
    assert.ok(Math.abs(cue - before) < 0.05, "never in a jump");
    if (k > opening.length) assert.ok(cue <= before, "the same way back");
  }
  assert.equal(events.cue, 0);
  assert.deepEqual(said, ["begun", "ended"]);
});

test("2.2 her taps in an event do nothing and none is kept, but for one it asks for", () => {
  const events = createEvents();
  assert.equal(events.tap({ x: 1, y: 1 }), false, "with none on, her tap is her own");
  events.begin(lasting(1));
  assert.equal(events.tap({ x: 1, y: 1 }), true, "taken, and nothing done");
  for (let t = 0; t < 1.2; t += FRAME) events.step(FRAME);
  assert.ok(!events.shown && events.locked);
  assert.equal(events.tap({ x: 1, y: 1 }), true, "nor as it gives her walking back");
  for (let t = 0; t < CLOSES; t += FRAME) events.step(FRAME);
  assert.equal(events.tap({ x: 1, y: 1 }), false);
  const asks = lasting(1, true);
  events.begin(asks);
  assert.equal(events.tap(undefined), true, "a tap off the forest is none");
  events.tap({ x: 5, y: 6 });
  assert.deepEqual(asks.taps, [[5, 6]]);
});

test("ADR-0047 D3 there are never two at once, one always ends, and starting over drops it", () => {
  let ended = 0;
  const events = createEvents(undefined, () => (ended += 1));
  events.begin(lasting(Infinity));
  assert.equal(events.begin(lasting(1)), false);
  let ran = 0;
  while (events.locked && ran < EVENT_MOST * 2) {
    events.step(0.1);
    ran += 0.1;
  }
  assert.ok(ran < EVENT_MOST + CLOSES + 1, "one that would never end is ended");
  assert.equal(ended, 1);
  events.stop();
  assert.equal(ended, 1, "nothing to stop");
  events.begin(lasting(5));
  events.step(1);
  events.stop();
  assert.deepEqual([events.locked, events.cue, ended], [false, 0, 2]);
});

test("in an event the spirit runs where it says, no faster than told, and a tap after it is hers as ever", () => {
  const spirit = createSpirit(10, 10);
  spirit.goTo(0, 0, () => assert.fail("what she was going to do is dropped"));
  spirit.chase(14, 10, 4);
  for (let frame = 0; frame < 30; frame += 1) {
    const { x, y } = spirit;
    spirit.step(FRAME);
    assert.ok(Math.hypot(spirit.x - x, spirit.y - y) <= 4 * FRAME + 1e-9);
  }
  assert.ok(Math.abs(spirit.x - 12) < 0.01 && spirit.travelling);
  for (let frame = 0; frame < 60; frame += 1) spirit.step(FRAME);
  assert.deepEqual([spirit.x, spirit.y, spirit.travelling], [14, 10, false]);
  let there = false;
  spirit.goTo(14, 12, () => (there = true));
  for (let frame = 0; frame < 180; frame += 1) spirit.step(FRAME);
  assert.ok(there);
});

test("an event stops her greening, and once it is over she greens where it left her", () => {
  const meadow = createMeadow({ seed: 3 });
  const middle = meadow.size / 2;
  const spirit = createSpirit(middle, middle);
  const play = createPlay(meadow, spirit, () => {});
  const run = (seconds: number): void => {
    for (let t = 0; t < seconds; t += FRAME) {
      spirit.step(FRAME);
      play.step(FRAME);
    }
  };
  play.tap({ x: middle + 1, y: middle, flower: -1 });
  run(SETTLE_SECONDS + 5);
  assert.ok(play.greening !== undefined);
  play.pause();
  assert.equal(play.greening, undefined);
  run(SETTLE_SECONDS + 4);
  assert.ok(play.greening !== undefined, "with no tap to ask for it");
});
