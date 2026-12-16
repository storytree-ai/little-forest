import { test } from "node:test";
import assert from "node:assert/strict";

import { Vector3 } from "three";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { createMeadow, MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { REACH_PX, createAim } from "./aim.ts";
import { createPlay } from "./play.ts";
import { createSpirit } from "./spirit.ts";
import { REPEAT_MS, TAP_HOLD_MS, TAP_SLOP_PX, createTapReader } from "./taps.ts";
import { createTray, trayFirst, type Tool } from "./tray.ts";

const WIDTH = 1280;
const HEIGHT = 800;

// Her hands end to end, as the game wires them: the tap reader, aimed through the game's own camera, driving the
// spirit, which plants or makes things react where it lands.
function hands() {
  const meadow = createMeadow({ seed: 3 });
  const stage = buildMeadowStage();
  stage.resize(WIDTH, HEIGHT);
  stage.camera.updateMatrixWorld();
  const spirit = createSpirit(MEADOW_SIZE / 2, MEADOW_SIZE / 2);
  const reacted: number[] = [];
  const weather: [Tool, number, number][] = [];
  const aim = createAim(stage.camera, meadow);
  const play = createPlay(meadow, spirit, (flower) => reacted.push(flower), undefined, (tool, x, y) => weather.push([tool, x, y]));
  const tray = createTray();
  tray.layout(WIDTH, HEIGHT);
  const reader = createTapReader(
    trayFirst(tray, (x, y, tool) => {
      const target = aim(x, y, WIDTH, HEIGHT);
      if (target !== undefined) play.tap(target, tool);
    }),
    HEIGHT,
  );
  let time = 0;
  let id = 0;
  return {
    meadow,
    spirit,
    reacted,
    weather,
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

test("3.2 rain and sun, chosen from the tray, act where the spirit arrives, and plant nothing", () => {
  const h = hands();
  const [, rain, sun] = h.tray.layout(WIDTH, HEIGHT);
  h.tap(rain!.x + rain!.width / 2, rain!.y + rain!.height / 2);
  assert.ok(!h.spirit.travelling && h.spirit.x === MEADOW_SIZE / 2, "choosing from the tray does not send the spirit");

  const target = h.aim(500, 300, WIDTH, HEIGHT)!;
  const cell = Math.floor(target.y) * MEADOW_SIZE + Math.floor(target.x);
  const before = h.meadow.water[cell]!;
  h.tap(500, 300, { settle: 0 });
  assert.equal(h.meadow.water[cell], before, "nothing happens until the spirit gets there");
  for (let frame = 0; frame < 3 * 60; frame += 1) h.spirit.step(1 / 60);
  assert.ok(h.meadow.water[cell]! > before, "then rain falls where she tapped");
  assert.equal(h.meadow.flowerCount, 0, "and nothing is planted");
  assert.deepEqual(h.weather.map(([tool]) => tool), ["rain"]);
  assert.ok(Math.hypot(h.weather[0]![1] - target.x, h.weather[0]![2] - target.y) < 1e-6, "the rain is drawn where the spirit is");

  h.tap(sun!.x + sun!.width / 2, sun!.y + sun!.height / 2);
  const wet = h.meadow.water[cell]!;
  h.tap(500, 300);
  assert.ok(h.meadow.water[cell]! < wet, "sun dries it again");
  assert.equal(h.meadow.flowerCount, 0);

  const [seed] = h.tray.layout(WIDTH, HEIGHT);
  h.tap(seed!.x + seed!.width / 2, seed!.y + seed!.height / 2);
  h.tap(700, 300);
  assert.equal(h.meadow.flowerCount, 1, "seed plants again");
});

test("3.2 rain on what she planted waters it and never wiggles, removes or replaces it", () => {
  const h = hands();
  h.tap(640, 400);
  const flower = h.screen(h.meadow.flowerX[0]!, h.meadow.flowerY[0]!);
  const cell = Math.floor(h.meadow.flowerY[0]!) * MEADOW_SIZE + Math.floor(h.meadow.flowerX[0]!);
  const [, rain] = h.tray.layout(WIDTH, HEIGHT);
  h.tap(rain!.x + rain!.width / 2, rain!.y + rain!.height / 2);
  const before = h.meadow.water[cell]!;
  h.tap(flower.x, flower.y);
  assert.ok(h.meadow.water[cell]! > before, "it is watered");
  assert.equal(h.meadow.flowerCount, 1);
  assert.deepEqual(h.reacted, []);
});
