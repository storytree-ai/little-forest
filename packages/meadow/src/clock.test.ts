import { test } from "node:test";
import assert from "node:assert/strict";

import { createClock, MAX_CATCH_UP_TICKS, TICK_HZ, TICK_SECONDS } from "./clock.ts";

test("1.1 elapsed time advances a whole number of fixed ticks, whatever the frame rate", () => {
  assert.equal(TICK_HZ, 10);
  for (const fps of [24, 30, 60, 90, 120, 144]) {
    let ticks = 0;
    const clock = createClock(() => (ticks += 1));
    let alpha = 0;
    for (let frame = 0; frame < fps * 3; frame += 1) {
      alpha = clock.advance(1 / fps);
      assert.ok(alpha >= 0 && alpha < 1, `the fraction between ticks is in [0, 1) (${alpha})`);
    }
    assert.ok(Math.abs(ticks - TICK_HZ * 3) <= 1, `${fps} fps for 3 s gave ${ticks} ticks`);
  }

  let ticks = 0;
  const clock = createClock(() => (ticks += 1));
  assert.equal(clock.advance(TICK_SECONDS * 0.25), 0.25, "a quarter tick in, the fraction is a quarter");
  assert.equal(ticks, 0);
  const alpha = clock.advance(TICK_SECONDS);
  assert.equal(ticks, 1);
  assert.ok(Math.abs(alpha - 0.25) < 1e-9);
});

test("1.2 a long frame never makes the meadow jump", () => {
  for (const stall of [1, 30, 3600]) {
    let ticks = 0;
    const clock = createClock(() => (ticks += 1));
    const alpha = clock.advance(stall);
    assert.ok(ticks <= MAX_CATCH_UP_TICKS, `a ${stall} s frame ran ${ticks} ticks`);
    assert.ok(alpha >= 0 && alpha < 1);
  }
  assert.ok(MAX_CATCH_UP_TICKS <= 3, "a stalled page advances at most a few ticks");

  let ticks = 0;
  const clock = createClock(() => (ticks += 1));
  clock.advance(-5);
  clock.advance(Number.NaN);
  assert.equal(ticks, 0, "a clock that runs backwards or is not a number ticks nothing");
});
