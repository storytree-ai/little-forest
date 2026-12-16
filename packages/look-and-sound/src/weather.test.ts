import { test } from "node:test";
import assert from "node:assert/strict";

import { Vector3 } from "three";

import { buildWeather, WEATHER_SECONDS } from "./weather.ts";

const SIZE = 48;

test("3.2 rain shows a cloud raining over where it falls, for a moment, then clears", () => {
  const weather = buildWeather(SIZE);
  weather.update(0);
  assert.equal(weather.cloud.visible, false, "a clear sky to begin with");
  weather.rain(10.5, 20.5, 5);
  weather.update(5.5);
  assert.ok(weather.cloud.visible && weather.drops.visible, "a cloud, raining");
  const over = weather.cloud.getWorldPosition(new Vector3());
  assert.ok(Math.abs(over.x - (10.5 - SIZE / 2)) < 0.5 && Math.abs(over.z - (20.5 - SIZE / 2)) < 0.5, "over where it falls");
  assert.ok(over.y > 1, "up in the sky");
  assert.equal(weather.sun.visible, false);
  weather.update(5 + WEATHER_SECONDS + 0.1);
  assert.equal(weather.cloud.visible, false, "then it clears");
});

test("3.2 sun shows a warm sun shining over where it falls, for a moment", () => {
  const weather = buildWeather(SIZE);
  weather.shine(30.5, 12.5, 2);
  weather.update(2.5);
  assert.ok(weather.sun.visible && weather.glow.visible);
  const glow = weather.glow.getWorldPosition(new Vector3());
  assert.ok(Math.abs(glow.x - (30.5 - SIZE / 2)) < 0.5 && Math.abs(glow.z - (12.5 - SIZE / 2)) < 0.5, "its warm disc on the ground where it shines");
  assert.equal(weather.cloud.visible, false);
  weather.update(2 + WEATHER_SECONDS + 0.1);
  assert.equal(weather.sun.visible, false);
  assert.equal(weather.busy(2 + WEATHER_SECONDS + 0.1), false);
  assert.equal(weather.busy(2.5), true);
});
