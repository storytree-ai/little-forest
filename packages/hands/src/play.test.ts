import { test } from "node:test";
import assert from "node:assert/strict";

import { Vector3 } from "three";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { createMeadow, MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { REACH_PX, createAim } from "./aim.ts";
import { createPlay } from "./play.ts";
import { createSpirit } from "./spirit.ts";
import { REPEAT_MS, TAP_HOLD_MS, TAP_SLOP_PX, createTapReader } from "./taps.ts";
import { createTray, trayFirst, type Choice } from "./tray.ts";
import { POND_RADIUS } from "@little-forest/meadow/water";

const WIDTH = 1280;
const HEIGHT = 800;

// Her hands end to end, as the game wires them: the tap reader, aimed through the game's own camera, driving the
// spirit, which plants or makes things react where it lands; and the weather controls, which bring weather to the
// whole forest.
function hands() {
  const meadow = createMeadow({ seed: 3 });
  const stage = buildMeadowStage();
  stage.resize(WIDTH, HEIGHT);
  stage.camera.updateMatrixWorld();
  const spirit = createSpirit(MEADOW_SIZE / 2, MEADOW_SIZE / 2);
  const reacted: number[] = [];
  const weather: Choice[] = [];
  const made: string[] = [];
  const aim = createAim(stage.camera, meadow);
  const play = createPlay(meadow, spirit, (flower) => reacted.push(flower), undefined, (kind) => made.push(kind));
  const tray = createTray();
  tray.layout(WIDTH, HEIGHT);
  const reader = createTapReader(
    trayFirst(
      tray,
      (chosen) => {
        if (chosen === "water") return play.water();
        weather.push(chosen);
        meadow.startWeather(chosen);
      },
      (x, y) => {
        const target = aim(x, y, WIDTH, HEIGHT);
        if (target !== undefined) play.tap(target);
      },
    ),
    HEIGHT,
  );
  let time = 0;
  let id = 0;
  return {
    meadow,
    spirit,
    reacted,
    weather,
    made,
    play,
    tray,
    aim,
    // A press at (x, y), held, wandering by `wander` px, then lifted; then the spirit is given time to get there.
    tap(x: number, y: number, { hold = 80, wander = 0, settle = 3 } = {}) {
      id += 1;
      reader.down({ id, x, y, time });
      reader.move({ id, x: x + wander, y, time: time + hold / 2 });
      reader.up({ id, x: x + wander, y, time: time + hold });
      time += hold + REPEAT_MS * 2;
      for (let frame = 0; frame < settle * 60; frame += 1) spirit.step(1 / 60);
    },
    reader,
    get time() {
      return time;
    },
    // Where a point of the meadow (cell units) shows on the screen.
    screen(x: number, y: number, lift = 0): { x: number; y: number } {
      const p = new Vector3(x - MEADOW_SIZE / 2, lift, y - MEADOW_SIZE / 2).project(stage.camera);
      return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
    },
  };
}

test("2.1 the spirit's position reaches the tap point on the ground", () => {
  const h = hands();
  h.tap(300, 250);
  const target = h.aim(300, 250, WIDTH, HEIGHT)!;
  assert.ok(Math.abs(h.spirit.x - target.x) < 1e-6 && Math.abs(h.spirit.y - target.y) < 1e-6);
  const seen = h.screen(h.spirit.x, h.spirit.y);
  assert.ok(Math.hypot(seen.x - 300, seen.y - 250) < 1, `the ground under the spirit is where she tapped (${seen.x.toFixed(1)}, ${seen.y.toFixed(1)})`);
});

test("3.1 a tap with nothing selected plants a seedling on free ground, where the spirit lands", () => {
  const h = hands();
  assert.equal(h.meadow.flowerCount, 0);
  h.tap(700, 300);
  assert.equal(h.meadow.flowerCount, 1, "the meadow gains a plant");
  const flower = 0;
  assert.equal(h.meadow.stage(flower), 0, "a seedling");
  assert.equal(Math.floor(h.meadow.flowerX[flower]!), Math.floor(h.spirit.x), "in the cell the spirit landed in");
  assert.equal(Math.floor(h.meadow.flowerY[flower]!), Math.floor(h.spirit.y));
  h.tap(500, 500);
  assert.equal(h.meadow.flowerCount, 2, "and another, somewhere else");
});

test("3.1 a held tap of up to 5 s plants on release; a drag, a double tap and a second pointer do not plant extra", () => {
  const h = hands();
  h.tap(400, 300, { hold: TAP_HOLD_MS });
  assert.equal(h.meadow.flowerCount, 1, "a 5 s hold plants");

  h.tap(900, 300, { wander: TAP_SLOP_PX * 3 });
  assert.equal(h.meadow.flowerCount, 1, "a drag does not plant");

  const t = h.time;
  h.reader.down({ id: 100, x: 600, y: 500, time: t });
  h.reader.up({ id: 100, x: 600, y: 500, time: t + 60 });
  h.reader.down({ id: 101, x: 603, y: 502, time: t + 200 });
  h.reader.up({ id: 101, x: 603, y: 502, time: t + 260 });
  for (let frame = 0; frame < 180; frame += 1) h.spirit.step(1 / 60);
  assert.equal(h.meadow.flowerCount, 2, "a double tap plants once");

  h.reader.down({ id: 200, x: 300, y: 500, time: t + 5000 });
  h.reader.down({ id: 201, x: 1000, y: 200, time: t + 5050 });
  h.reader.up({ id: 201, x: 1000, y: 200, time: t + 5100 });
  h.reader.up({ id: 200, x: 300, y: 500, time: t + 5150 });
  for (let frame = 0; frame < 180; frame += 1) h.spirit.step(1 / 60);
  assert.equal(h.meadow.flowerCount, 3, "a second pointer while one is down is ignored; the first plants");

  h.tap(640, HEIGHT - 10);
  assert.equal(h.meadow.flowerCount, 3, "a touch in the inert bottom strip does nothing");
});

test("4.1 a tap on what she planted, even a finger's width off, makes it react and never removes or replaces it", () => {
  const h = hands();
  h.tap(640, 400);
  assert.equal(h.meadow.flowerCount, 1);
  const before = { x: h.meadow.flowerX[0], y: h.meadow.flowerY[0], growth: h.meadow.flowerGrowth[0] };
  const flower = h.screen(before.x!, before.y!);

  for (const [dx, dy] of [[0, 0], [REACH_PX * 0.7, 0], [0, -REACH_PX * 0.7], [-REACH_PX * 0.5, REACH_PX * 0.5]] as const) {
    h.tap(flower.x + dx, flower.y + dy);
  }
  assert.equal(h.meadow.flowerCount, 1, "nothing is planted over it");
  assert.deepEqual({ x: h.meadow.flowerX[0], y: h.meadow.flowerY[0], growth: h.meadow.flowerGrowth[0] }, before, "and it is untouched");
  assert.deepEqual(h.reacted, [0, 0, 0, 0], "it reacts to each tap instead");

  h.tap(flower.x + REACH_PX * 3, flower.y);
  assert.equal(h.meadow.flowerCount, 2, "further off is free ground again");
});

test("rain from the top-left control falls on the whole forest at once; the spirit stays put and nothing is planted", () => {
  const h = hands();
  const [rain, sun] = h.tray.layout(WIDTH, HEIGHT);
  const near = Math.floor(h.spirit.y) * MEADOW_SIZE + Math.floor(h.spirit.x);
  const far = 2 * MEADOW_SIZE + 2;
  const before = [h.meadow.water[near]!, h.meadow.water[far]!];
  h.tap(rain!.x + rain!.width / 2, rain!.y + rain!.height / 2);
  assert.deepEqual(h.weather, ["rain"]);
  assert.equal(h.meadow.weather, "rain", "it is raining over the forest");
  assert.ok(!h.spirit.travelling && h.spirit.x === MEADOW_SIZE / 2, "the spirit is not sent anywhere");
  assert.equal(h.meadow.flowerCount, 0, "and nothing is planted");
  for (let t = 0; t < 30; t += 1) h.meadow.tick();
  assert.ok(h.meadow.water[near]! > before[0]! && h.meadow.water[far]! > before[1]!, "near the spirit and far from it, the ground is wetter");

  h.tap(sun!.x + sun!.width / 2, sun!.y + sun!.height / 2);
  assert.equal(h.meadow.weather, "sun", "sun takes over");
  assert.equal(h.meadow.flowerCount, 0);
});

test("a tap on the forest still plants, whatever the weather", () => {
  const h = hands();
  const [rain, sun] = h.tray.layout(WIDTH, HEIGHT);
  h.tap(rain!.x + rain!.width / 2, rain!.y + rain!.height / 2);
  h.tap(640, 400);
  assert.equal(h.meadow.flowerCount, 1, "planted in the rain");
  h.tap(sun!.x + sun!.width / 2, sun!.y + sun!.height / 2);
  h.tap(900, 300);
  assert.equal(h.meadow.flowerCount, 2, "and in the sun");
  const flower = h.screen(h.meadow.flowerX[0]!, h.meadow.flowerY[0]!);
  h.tap(flower.x, flower.y);
  assert.deepEqual(h.reacted, [0], "a tap on what she planted still makes it react");
  assert.equal(h.meadow.flowerCount, 2);
});

test("ADR-0032 where she taps, the spirit greens the brown ground as it plants; a tap on her plant greens there too", () => {
  const h = hands();
  h.meadow.ground.fill(0);
  h.tap(640, 400);
  const there = Math.floor(h.spirit.y) * MEADOW_SIZE + Math.floor(h.spirit.x);
  assert.equal(h.meadow.ground[there], 1, "the brown patch she tapped is green");
  assert.equal(h.meadow.ground[2 * MEADOW_SIZE + 2], 0, "and the ground far off is still brown");
  h.meadow.ground.fill(0);
  const flower = h.screen(h.meadow.flowerX[0]!, h.meadow.flowerY[0]!);
  h.tap(flower.x, flower.y);
  assert.equal(h.meadow.ground[there], 1, "a tap on what she planted greens round it again");

  // Before the spirit gets there, nothing has changed.
  h.meadow.ground.fill(0);
  const [rain] = h.tray.layout(WIDTH, HEIGHT);
  h.tap(rain!.x + rain!.width / 2, rain!.y + rain!.height / 2);
  assert.ok(h.meadow.ground.every((ground) => ground === 0), "a weather control greens nothing by itself");
});

// The water control, a tap on its picture and then one on the forest.
function water(h: ReturnType<typeof hands>, x: number, y: number): void {
  const [, , control] = h.tray.layout(WIDTH, HEIGHT);
  h.tap(control!.x + control!.width / 2, control!.y + control!.height / 2);
  h.tap(x, y);
}

test("after the water control, her tap sends the spirit to make a pond there, not to plant; then a tap plants again", () => {
  const h = hands();
  const [, , control] = h.tray.layout(WIDTH, HEIGHT);
  h.tap(control!.x + control!.width / 2, control!.y + control!.height / 2);
  assert.ok(h.play.armed, "the water control is lit, waiting for her tap");
  assert.ok(!h.spirit.travelling && h.spirit.x === MEADOW_SIZE / 2, "the control itself sends the spirit nowhere");
  assert.equal(h.meadow.waters.length, 0, "and makes no water by itself");
  h.tap(400, 300, { settle: 0 });
  assert.ok(!h.play.armed, "her tap used it");
  assert.equal(h.meadow.waters.length, 0, "the water comes when the spirit gets there, not before");
  for (let frame = 0; frame < 3 * 60; frame += 1) h.spirit.step(1 / 60);
  const there = h.aim(400, 300, WIDTH, HEIGHT)!;
  assert.deepEqual(h.made, ["pond"]);
  assert.ok(Math.hypot(h.meadow.waters[0]!.points[0]! - there.x, h.meadow.waters[0]!.points[1]! - there.y) < 1e-6, "a pond where she tapped");
  assert.equal(h.meadow.flowerCount, 0, "and nothing planted");
  h.tap(900, 300);
  assert.equal(h.meadow.flowerCount, 1, "the next tap plants, as ever");
  assert.equal(h.meadow.waters.length, 1);
});

test("a pond, then the water control and a tap near it: a river runs from the pond to her tap", () => {
  const h = hands();
  const pond = h.screen(MEADOW_SIZE / 2, MEADOW_SIZE / 2);
  water(h, pond.x, pond.y);
  const beside = h.screen(MEADOW_SIZE / 2 + POND_RADIUS + 3, MEADOW_SIZE / 2 + 1);
  water(h, beside.x, beside.y);
  assert.deepEqual(h.made, ["pond", "river"]);
  assert.equal(h.meadow.flowerCount, 0);
});

test("a water tap on what she planted makes no water over it, and loses nothing", () => {
  const h = hands();
  h.tap(640, 400);
  const flower = h.screen(h.meadow.flowerX[0]!, h.meadow.flowerY[0]!);
  water(h, flower.x, flower.y);
  assert.equal(h.meadow.flowerCount, 1);
  for (const body of h.meadow.waters) assert.ok(Math.hypot(body.points[0]! - h.meadow.flowerX[0]!, body.points[1]! - h.meadow.flowerY[0]!) > body.radius, "no water over her plant");
});
