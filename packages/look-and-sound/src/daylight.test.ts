import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { CYCLE_SECONDS, DAWN_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, timeOfDay } from "@little-forest/meadow/day";

import { forestMood, type Mood, nightfall, NOON } from "./forest-mood.ts";
import { buildNightSky } from "./night-sky.ts";
import { buildWeather } from "./weather.ts";

const at = (seconds: number) => timeOfDay(Math.round(seconds * TICK_HZ));
const DUSK = DAY_SECONDS + DUSK_SECONDS / 2;
const NIGHT = DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS / 2;
const DAWN = CYCLE_SECONDS - DAWN_SECONDS / 2;
// The light on level ground, sky and sun together: how bright, how warm (red against blue) and how strong its colour is.
const light = ({ sky, skyIntensity, sun, sunIntensity }: Mood) => (["r", "g", "b"] as const).map((c) => sky[c] * skyIntensity + sun[c] * sunIntensity);
const bright = (mood: Mood): number => light(mood).reduce((sum, c) => sum + c, 0) / 3;
const warmth = (mood: Mood): number => (light(mood)[0]! - light(mood)[2]!) / bright(mood);
const colourful = (mood: Mood): number => (Math.max(...light(mood)) - Math.min(...light(mood))) / bright(mood);

test("1.5 the light tells the time of day: clear by day, golden at dusk, blue by night, rosy at dawn", () => {
  const [noon, dusk, night, dawn] = [forestMood(1, 0), forestMood(1, 0, 0, at(DUSK)), forestMood(1, 0, 0, at(NIGHT)), forestMood(1, 0, 0, at(DAWN))];
  assert.deepEqual(forestMood(1, 0, 0, NOON), noon, "noon is lit as the meadow always was");
  assert.ok(warmth(dusk) > warmth(noon) + 0.3, "golden");
  assert.ok(warmth(night) < -0.3, "blue");
  assert.ok(warmth(dawn) > warmth(night) + 0.3 && bright(dawn) > bright(night), "and day comes back");
});

test("1.5 rain falls by night as by day, and the hour still shows through its grey", () => {
  const [noon, dusk, night] = [NOON, at(DUSK), at(NIGHT)].map((time) => warmth(forestMood(1, 0, 1, time)));
  assert.ok(dusk! > noon! + 0.15, "dusk is warmer");
  assert.ok(night! < noon! - 0.15, "night is bluer");
});

test("1.5 night is calm: bright enough to find her by, and it comes and goes with no jump", () => {
  const noon = bright(forestMood(1, 0));
  for (const overcast of [0, 1]) assert.ok(bright(forestMood(1, 0, overcast, at(NIGHT))) > 0.35 * noon * (overcast === 0 ? 1 : 0.8), "never dark");
  for (let tick = 1; tick <= CYCLE_SECONDS * TICK_HZ; tick += 1) {
    const [before, now] = [light(forestMood(1, 0, 0, timeOfDay(tick - 1))), light(forestMood(1, 0, 0, timeOfDay(tick)))];
    for (const c of [0, 1, 2]) assert.ok(Math.abs(now[c]! - before[c]!) < 0.03, `the light jumps at ${tick / TICK_HZ} s`);
  }
});

test("4.1 a healthy dusk or night never looks like a sick forest, whose light has no colour in it at any hour", () => {
  const hours = Array.from({ length: CYCLE_SECONDS / 5 }, (_, k) => k * 5);
  const sickest = Math.max(...hours.flatMap((hour) => [colourful(forestMood(0, 1, 0, at(hour))), colourful(forestMood(0, 0, 0, at(hour)))]));
  for (const hour of [DUSK, NIGHT]) {
    const healthy = colourful(forestMood(1, 0, 0, at(hour)));
    assert.ok(healthy > 1.8 * sickest, `at ${hour} s a healthy light's colour is ${healthy}, the sickest at most ${sickest}`);
  }
});

test("4.1 a sick forest is still seen at dusk and by night: greyer than a healthy one then, and never dark", () => {
  for (const hour of [0, DUSK, NIGHT, DAWN]) {
    const [well, wobbling, collapsed] = [forestMood(1, 0, 0, at(hour)), forestMood(0, 0, 0, at(hour)), forestMood(0, 1, 0, at(hour))];
    assert.ok(bright(wobbling) < bright(well), `dimmer at ${hour} s`);
    assert.ok(bright(collapsed) < 0.8 * bright(well), `and collapsed, dimmer still at ${hour} s`);
    assert.ok(bright(collapsed) > 0.6, "but light enough to see");
  }
  assert.ok(colourful(forestMood(0, 0, 0, at(NIGHT))) < 0.6 * colourful(forestMood(1, 0, 0, at(NIGHT))));
});

test("1.5 the moon and stars come out for the night alone, the stars only over a forest that is well, and clouds hide them", () => {
  assert.equal(nightfall(at(NIGHT)), 1);
  for (const hour of [0, DAY_SECONDS / 2, DUSK]) assert.equal(nightfall(at(hour)), 0);
  const sky = buildNightSky();
  sky.update(0, at(DUSK), 1, 0);
  assert.equal(sky.group.visible, false);
  sky.update(1, at(NIGHT), 1, 0);
  assert.ok(sky.group.visible && sky.moon.visible && sky.stars.visible);
  sky.update(2, at(NIGHT), 0, 0);
  assert.ok(sky.moon.visible && !sky.stars.visible, "a sick forest's night has no stars");
  sky.update(3, at(NIGHT), 1, 1);
  assert.equal(sky.group.visible, false, "behind the rain clouds");
});

test("1.5 rain stopping by night brings no sun out", () => {
  const weather = buildWeather();
  let seconds = 0;
  const run = (raining: boolean, night: number): void => {
    for (let frame = 0; frame < 60; frame += 1) weather.update((seconds += 0.05), raining, undefined, night);
  };
  run(true, 1);
  assert.equal(weather.overcast, 1, "it rains by night as by day");
  run(false, 1);
  assert.equal(weather.sun.visible, false);
  run(true, 0);
  run(false, 0);
  assert.equal(weather.sun.visible, true, "by day it does");
});
