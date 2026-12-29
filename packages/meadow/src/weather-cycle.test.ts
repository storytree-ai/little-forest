import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createWeatherCycle, type WeatherCycle } from "./weather-cycle.ts";

const HOUR = 60 * 60 * TICK_HZ;

// The same seeded generator the meadow uses, passed in so weather has a random stream of its own.
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function run(sky: WeatherCycle, ticks: number, turns: string[] = []): string[] {
  for (let tick = 0; tick < ticks; tick += 1) if (sky.tick()) turns.push(sky.weather);
  return turns;
}

test("ADR-0051 D9 a hands-off hour has several seeded rains and dry spells, and the same seed has the same weather", () => {
  for (const seed of [1, 7, 42]) {
    const turns = run(createWeatherCycle(random(seed)), HOUR);
    assert.equal(turns[0], "rain", `seed ${seed}: the first turn brings rain`);
    assert.ok(turns.filter((weather) => weather === "rain").length >= 3, `seed ${seed}: several rains (${turns.join(", ")})`);
    assert.ok(turns.filter((weather) => weather === "clear").length >= 3, `seed ${seed}: and several dry spells`);
    assert.deepEqual(run(createWeatherCycle(random(seed)), HOUR), turns, `seed ${seed}: repeatable from its seed`);
  }
});

test("ADR-0051 D9 the switch holds either weather until it is let go, then natural weather comes back", () => {
  const sky = createWeatherCycle(random(7));
  assert.equal(sky.weather, "clear");
  assert.equal(sky.setting, "auto");
  run(sky, HOUR / 6);
  sky.hold("rain");
  assert.equal(sky.setting, "rain");
  assert.deepEqual(run(sky, 2 * HOUR), [], "rain stays on for hours");
  sky.release();
  assert.equal(sky.setting, "auto");
  assert.ok(run(sky, HOUR / 2).includes("clear"), "once let go, the rain stops by itself");

  sky.hold("clear");
  assert.equal(sky.setting, "clear");
  assert.deepEqual(run(sky, 2 * HOUR), [], "the sun stays out for hours too");
  sky.release();
  assert.ok(run(sky, HOUR / 2).includes("rain"), "and once let go, rain comes again");
});
