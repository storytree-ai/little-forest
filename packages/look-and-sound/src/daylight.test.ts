import { test } from "node:test";
import assert from "node:assert/strict";

import { Box3, BufferGeometry, Mesh, Vector3 } from "three";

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

test("1.5 the dark is short: from its first falling to daylight again is under half a minute, and dusk stays golden till then", () => {
  const hours = Array.from({ length: CYCLE_SECONDS * TICK_HZ }, (_, tick) => timeOfDay(tick));
  const dark = hours.filter((time) => nightfall(time) > 0).length / TICK_HZ;
  assert.ok(dark > 12 && dark < 25, `${dark} s of it`);
  const nightfalls = DAY_SECONDS + DUSK_SECONDS;
  assert.ok(warmth(forestMood(1, 0, 0, at(nightfalls - 20))) > warmth(forestMood(1, 0)) + 0.3, "golden still, 20 s before night");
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

// Each outline of a flat shape: its corners in order, and how plain (0 to 1) it is drawn at each.
function outlines(geometry: BufferGeometry): { x: number; y: number; plain: number }[][] {
  const [at, colour] = [geometry.getAttribute("position"), geometry.getAttribute("color")];
  const name = (k: number): string => `${at.getX(k).toFixed(4)},${at.getY(k).toFixed(4)}`;
  const corners = new Map(Array.from({ length: at.count }, (_, k) => [name(k), { x: at.getX(k), y: at.getY(k), plain: colour?.itemSize === 4 ? colour.getW(k) : 1 }]));
  // Only an outline's edges have a face on one side alone.
  const edges = new Map<string, [string, string]>();
  const order = Array.from({ length: geometry.index?.count ?? at.count }, (_, k) => name(geometry.index?.getX(k) ?? k));
  for (let k = 0; k < order.length; k += 3) {
    const face = order.slice(k, k + 3);
    if (new Set(face).size < 3) continue;
    face.forEach((from, side) => {
      const to = face[(side + 1) % 3]!;
      if (!edges.delete(`${to} ${from}`)) edges.set(`${from} ${to}`, [from, to]);
    });
  }
  const next = new Map(edges.values());
  const loops: { x: number; y: number; plain: number }[][] = [];
  while (next.size > 0) {
    const loop: { x: number; y: number; plain: number }[] = [];
    for (let here = [...next.keys()][0]; here !== undefined && next.has(here); ) {
      loop.push(corners.get(here)!);
      const to: string = next.get(here)!;
      next.delete(here);
      here = to;
    }
    loops.push(loop);
  }
  return loops;
}

test("1.5 the moon, its glow and the stars are soft as the sun is: they thin to nothing at their outlines, which have no sharp point", () => {
  const sky = buildNightSky();
  const shapes = [sky.stars, ...(sky.moon.children as Mesh[])].map((mesh) => mesh.geometry);
  assert.ok(shapes.length >= 2);
  for (const geometry of shapes) {
    const loops = outlines(geometry);
    assert.ok(loops.length > 0);
    for (const loop of loops) {
      assert.ok(loop.every(({ plain }) => plain === 0), "no hard edge");
      loop.forEach((here, k) => {
        const [before, after] = [loop.at(k - 1)!, loop[(k + 1) % loop.length]!];
        const turn = Math.atan2(after.y - here.y, after.x - here.x) - Math.atan2(here.y - before.y, here.x - before.x);
        const sharp = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
        assert.ok(sharp < Math.PI / 3, `turns ${((sharp * 180) / Math.PI).toFixed(0)} degrees at one corner`);
      });
    }
  }
});

test("1.5 the moon is small, no bigger than the sun with its rays, its glow and all", () => {
  const { moon } = buildNightSky();
  moon.quaternion.identity();
  const size = new Box3().setFromObject(moon).getSize(new Vector3());
  assert.ok(Math.max(size.x, size.y) < 2.2, `${size.x.toFixed(2)} by ${size.y.toFixed(2)} cells`);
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
