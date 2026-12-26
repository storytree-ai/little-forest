import { test } from "node:test";
import assert from "node:assert/strict";

import { DirectionalLight, HemisphereLight } from "three";

import { applyMood, forestMood, moodLevel, NOON } from "./forest-mood.ts";
import { buildMeadowStage } from "./meadow-stage.ts";

const warmth = (mood: ReturnType<typeof forestMood>): number => mood.sky.r - mood.sky.b;
const greenShare = (mood: ReturnType<typeof forestMood>): number => mood.sky.g / (mood.sky.r + mood.sky.g + mood.sky.b);

test("4.1 a balanced forest is lit as the meadow always was: warm and bright", () => {
  const stage = buildMeadowStage();
  const sky = stage.scene.children.find((child): child is HemisphereLight => child instanceof HemisphereLight)!;
  const sun = stage.scene.children.find((child): child is DirectionalLight => child instanceof DirectionalLight)!;
  const mood = forestMood(1, 0);
  assert.equal(mood.sky.getHex(), sky.color.getHex());
  assert.equal(mood.skyIntensity, sky.intensity);
  assert.equal(mood.sun.getHex(), sun.color.getHex());
  assert.equal(mood.sunIntensity, sun.intensity);
  assert.ok(warmth(mood) > 0, "warm");
});

test("4.1 as the forest wobbles its light cools, dims and mutes the meadow's greens; never by a number on screen", () => {
  const levels = [1, 0.85, 0.7, 0.55, 0.4, 0.25, 0];
  const moods = levels.map((health) => forestMood(health, 0));
  for (let k = 1; k < moods.length; k += 1) {
    assert.ok(warmth(moods[k]!) <= warmth(moods[k - 1]!) + 1e-9, `cooler at ${levels[k]}`);
    assert.ok(moods[k]!.skyIntensity <= moods[k - 1]!.skyIntensity, `dimmer at ${levels[k]}`);
    assert.ok(greenShare(moods[k]!) <= greenShare(moods[k - 1]!) + 1e-9, `greens muted at ${levels[k]}`);
  }
  assert.ok(warmth(moods.at(-1)!) < warmth(moods[0]!) - 0.05, "clearly cooler");
  assert.ok(moods.at(-1)!.skyIntensity < moods[0]!.skyIntensity * 0.85, "clearly dimmer");
  // A small wobble in a healthy forest changes nothing to see.
  assert.equal(forestMood(0.93, 0).sky.getHex(), forestMood(1, 0).sky.getHex());
  assert.equal(moodLevel(0.95), 1);
  assert.equal(moodLevel(0.2), 0);
});

test("4.2 a hush falls gently over a collapsed meadow: dimmer than any wobble, and ashen, quiet rather than alarming", () => {
  const wobbling = forestMood(0, 0);
  const hush = forestMood(0, 1);
  assert.ok(hush.skyIntensity < wobbling.skyIntensity * 0.75 && hush.sunIntensity < wobbling.sunIntensity * 0.5, "dim");
  assert.ok(Math.max(hush.sky.r, hush.sky.g, hush.sky.b) < 1.2 * Math.min(hush.sky.r, hush.sky.g, hush.sky.b), "with next to no colour in it");
  assert.ok(hush.skyIntensity > 0.3, "never dark: she can still see her meadow");
  const half = forestMood(0, 0.5);
  assert.ok(half.skyIntensity < wobbling.skyIntensity && half.skyIntensity > hush.skyIntensity, "it falls by degrees");
});

test("4.1 applying a mood sets the stage's lights", () => {
  const stage = buildMeadowStage();
  applyMood(stage.scene, forestMood(0, 1));
  const sky = stage.scene.children.find((child): child is HemisphereLight => child instanceof HemisphereLight)!;
  assert.equal(sky.color.getHex(), forestMood(0, 1).sky.getHex());
  assert.equal(sky.intensity, forestMood(0, 1).skyIntensity);
});

test("ADR-0043 D3 rain greys the light over the whole forest at once, cooler and dimmer than the sun's but never dark", () => {
  const [sunny, rainy] = [forestMood(1, 0, 0), forestMood(1, 0, 1)];
  assert.deepEqual(sunny, forestMood(1, 0));
  assert.ok(warmth(rainy) < 0 && warmth(sunny) > 0, "cool under the rain, warm in the sun");
  assert.ok(rainy.sunIntensity < 0.6 * sunny.sunIntensity, "the sun behind the clouds");
  assert.ok(rainy.skyIntensity > 0.7 * sunny.skyIntensity, "but light enough to play by");
});

test("the burst of sunshine as the rain stops warms and brightens the light a little, in any mood", () => {
  for (const [health, hush] of [[1, 0], [0.2, 0], [0, 1]] as const) {
    const [plain, shining] = [forestMood(health, hush), forestMood(health, hush, 0, NOON, 1)];
    assert.ok(warmth(shining) > warmth(plain) + 0.02 && shining.sunIntensity > 1.15 * plain.sunIntensity, "felt");
    assert.ok(shining.skyIntensity < 1.2 * plain.skyIntensity && shining.sunIntensity < 1.5 * plain.sunIntensity, "never a glare");
  }
});
