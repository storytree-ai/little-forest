import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { CYCLE_SECONDS, DAWN_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, timeOfDay } from "./day.ts";
import { createMeadow } from "./meadow.ts";

const at = (seconds: number) => timeOfDay(Math.round(seconds * TICK_HZ));

test("1.3 the day goes round slowly, by ticks: about ten minutes, day then dusk then night then dawn, and day again", () => {
  assert.ok(CYCLE_SECONDS >= 8 * 60 && CYCLE_SECONDS <= 12 * 60, `a cycle of ${CYCLE_SECONDS} s`);
  const order: string[] = [];
  const lasted: Record<string, number> = {};
  for (let tick = 0; tick < CYCLE_SECONDS * TICK_HZ; tick += 1) {
    const { phase, through } = timeOfDay(tick);
    assert.ok(through >= 0 && through < 1);
    if (order.at(-1) !== phase) order.push(phase);
    lasted[phase] = (lasted[phase] ?? 0) + 1 / TICK_HZ;
  }
  assert.deepEqual(order, ["day", "dusk", "night", "dawn"]);
  for (const [phase, seconds] of Object.entries({ day: DAY_SECONDS, dusk: DUSK_SECONDS, night: NIGHT_SECONDS, dawn: DAWN_SECONDS })) {
    assert.ok(Math.abs(lasted[phase]! - seconds) < 0.01, `${phase} lasts ${lasted[phase]} s`);
  }
  assert.deepEqual(at(CYCLE_SECONDS), at(0), "and round again");
  assert.deepEqual(at(3 * CYCLE_SECONDS + 400), at(400));
});

test("1.3 full night is very short, and nearly all the rest is day and a long dusk", () => {
  assert.ok(NIGHT_SECONDS >= 5 && NIGHT_SECONDS <= 15, `night lasts ${NIGHT_SECONDS} s`);
  assert.ok(DAY_SECONDS + DUSK_SECONDS >= 0.9 * CYCLE_SECONDS);
  assert.ok(DUSK_SECONDS >= 120, "dusk is long: time for a rabbit, and for her, to go home");
});

test("1.3 a new forest opens in the morning, its time goes on by its own ticks alone, and starting over is morning again", () => {
  const meadow = createMeadow({ seed: 3, size: 16 });
  assert.deepEqual(meadow.time, { phase: "day", through: 0, seconds: 0 });
  for (let tick = 0; tick < 50; tick += 1) meadow.tick();
  assert.deepEqual(meadow.time, at(5));
  meadow.reset(4);
  assert.deepEqual(meadow.time, at(0));
});
