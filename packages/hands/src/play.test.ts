import { test } from "node:test";
import assert from "node:assert/strict";

import { Vector3 } from "three";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { createMeadow, FLOWER, MEADOW_SIZE, PLANT_SPREAD, TREE } from "@little-forest/meadow/meadow";

import { REACH_PX, createAim } from "./aim.ts";
import { createPlay, FREE_RADIUS } from "./play.ts";
import { createSpirit, PLANT_SECONDS } from "./spirit.ts";
import { REPEAT_MS, TAP_HOLD_MS, TAP_SLOP_PX, createTapReader } from "./taps.ts";
import { createTray, isAction, trayFirst, type Action, type Choice } from "./tray.ts";
import { POND_RADIUS } from "@little-forest/meadow/water";

const WIDTH = 1280;
const HEIGHT = 800;

// Her hands end to end, as the game wires them: the tap reader, aimed through the game's own camera, driving the
// spirit, which walks, greens, plants a flower or makes water where it lands, as her chosen action says; the action
// panel on the right-hand edge, which chooses it; and the weather controls, which bring weather to the whole forest.
// Given an action, she has chosen it on the panel first.
function hands(action?: Action) {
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
        if (isAction(chosen)) return play.choose(chosen);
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
  const h = {
    meadow,
    spirit,
    reacted,
    weather,
    made,
    play,
    tray,
    aim,
    // A press at (x, y), held, wandering by `wander` px, then lifted; then the spirit is given time to get there.
    tap(x: number, y: number, { hold = 80, wander = 0, settle = 4 } = {}) {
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
    // A tap on an action's picture on the right-hand panel.
    choose(chosen: Action) {
      const button = tray.layout(WIDTH, HEIGHT).find((b) => b.control === chosen)!;
      h.tap(button.x + button.width / 2, button.y + button.height / 2);
    },
  };
  if (action !== undefined) h.choose(action);
  return h;
}

test("2.1 the spirit's position reaches the tap point on the ground", () => {
  const h = hands();
  h.tap(300, 250);
  const target = h.aim(300, 250, WIDTH, HEIGHT)!;
  assert.ok(Math.abs(h.spirit.x - target.x) < 1e-6 && Math.abs(h.spirit.y - target.y) < 1e-6);
  const seen = h.screen(h.spirit.x, h.spirit.y);
  assert.ok(Math.hypot(seen.x - 300, seen.y - 250) < 1, `the ground under the spirit is where she tapped (${seen.x.toFixed(1)}, ${seen.y.toFixed(1)})`);
});

test("ADR-0038 D2 a tap with nothing chosen walks the spirit there and does nothing else: no seed, no greening, no water", () => {
  const h = hands();
  assert.equal(h.play.action, "walk", "walk is chosen at the start");
  h.meadow.ground.fill(0);
  for (const [x, y] of [[700, 300], [500, 500], [900, 450]] as const) {
    h.tap(x, y);
    const target = h.aim(x, y, WIDTH, HEIGHT)!;
    assert.ok(Math.hypot(h.spirit.x - target.x, h.spirit.y - target.y) < 1e-6, "she walked to the tap");
    assert.equal(h.spirit.planting, -1, "with no planting gesture");
  }
  assert.equal(h.meadow.flowerCount, 0, "nothing planted");
  assert.ok(h.meadow.ground.every((ground) => ground === 0), "nothing greened");
  assert.equal(h.meadow.waters.length, 0, "no water made");
});

test("ADR-0038 D2 a tap with nothing chosen on what she planted walks the spirit to it and makes it wiggle, nothing more", () => {
  const h = hands();
  const flower = h.meadow.plant(30.5, 24.5);
  const at = h.screen(30.5, 24.5);
  h.tap(at.x, at.y);
  assert.deepEqual(h.reacted, [flower]);
  assert.equal(h.meadow.flowerCount, 1);
  assert.ok(Math.hypot(h.spirit.x - 30.5, h.spirit.y - 24.5) < 1e-6, "she went to it");
});

test("ADR-0038 D2 a walk onto her pond stops the spirit on its bank, not in the water", () => {
  const h = hands();
  assert.equal(h.meadow.makeWater(28, 28), "pond");
  const pond = h.screen(28, 28);
  h.tap(pond.x, pond.y, { settle: 6 });
  assert.equal(h.meadow.waters.length, 1);
  const shore = h.meadow.nearestWater(h.spirit.x, h.spirit.y)!;
  assert.ok(shore.distance >= 0 && shore.distance < 1, `on the bank (${shore.distance.toFixed(2)} from the edge)`);
});

test("ADR-0038 D2 an action chosen on the right-hand panel stays chosen for tap after tap, until she picks another", () => {
  const h = hands();
  h.meadow.ground.fill(0);
  h.choose("green");
  assert.equal(h.play.action, "green");
  assert.ok(!h.spirit.travelling && h.spirit.x === MEADOW_SIZE / 2, "choosing it sends the spirit nowhere");
  const greened = () => h.meadow.ground.filter((ground) => ground === 1).length;
  h.tap(400, 300);
  const one = greened();
  h.tap(700, 300);
  h.tap(900, 500);
  assert.ok(one > 0 && greened() > 2 * one, "three taps, three greened spots");
  assert.equal(h.play.action, "green", "still chosen");
  h.choose("walk");
  const before = greened();
  h.tap(500, 500);
  assert.equal(greened(), before, "walk chosen again, she only walks");
});

test("ADR-0038 D3 with green chosen, a tap greens the ground there with the planting gesture, and plants nothing", () => {
  const h = hands("green");
  h.meadow.ground.fill(0);
  h.tap(640, 400, { settle: 0 });
  while (h.spirit.travelling) h.spirit.step(1 / 60);
  h.spirit.step(1 / 60);
  assert.ok(h.spirit.planting >= 0, "landed, it plays the planting gesture");
  assert.ok(h.meadow.ground.every((ground) => ground === 0), "and nothing is green yet");
  for (let frame = 0; frame < PLANT_SECONDS * 60 + 2; frame += 1) h.spirit.step(1 / 60);
  const there = Math.floor(h.spirit.y) * MEADOW_SIZE + Math.floor(h.spirit.x);
  assert.equal(h.meadow.ground[there], 1, "then the ground she tapped is green");
  assert.equal(h.meadow.ground[2 * MEADOW_SIZE + 2], 0, "and the ground far off is still brown");
  assert.equal(h.meadow.flowerCount, 0, "no plant: green is grass");
  // Before the spirit gets there, a weather control greens nothing by itself.
  h.meadow.ground.fill(0);
  const [rain] = h.tray.layout(WIDTH, HEIGHT);
  h.tap(rain!.x + rain!.width / 2, rain!.y + rain!.height / 2);
  assert.ok(h.meadow.ground.every((ground) => ground === 0), "a weather control greens nothing by itself");
});

test("ADR-0038 D3 with flowers chosen, a tap on green ground plants a flower where the spirit lands, after its gesture", () => {
  const h = hands("flowers");
  h.meadow.ground.fill(1);
  h.tap(700, 300, { settle: 0 });
  while (h.spirit.travelling) h.spirit.step(1 / 60);
  h.spirit.step(1 / 60);
  assert.ok(h.spirit.planting >= 0, "landed, it is planting");
  assert.equal(h.meadow.flowerCount, 0, "and nothing is in the ground yet");
  for (let frame = 0; frame < PLANT_SECONDS * 60 + 2; frame += 1) h.spirit.step(1 / 60);
  assert.equal(h.meadow.flowerCount, 1, "then a flower goes in");
  assert.equal(h.meadow.flowerKind[0], FLOWER);
  assert.equal(h.meadow.stage(0), 0, "a seedling");
  assert.equal(Math.floor(h.meadow.flowerX[0]!), Math.floor(h.spirit.x), "in the cell the spirit landed in");
  assert.equal(Math.floor(h.meadow.flowerY[0]!), Math.floor(h.spirit.y));
  for (const [x, y] of [[300, 250], [500, 250], [900, 250], [300, 450], [500, 450], [900, 450]] as const) h.tap(x, y);
  assert.equal(h.meadow.flowerCount, 7, "and another at each tap");
  for (let plant = 0; plant < h.meadow.flowerCount; plant += 1) assert.equal(h.meadow.flowerKind[plant], FLOWER, "no tap plants a shrub or a tree");
  // A tap on what she planted only wiggles it, with no gesture.
  const at = h.screen(h.meadow.flowerX[0]!, h.meadow.flowerY[0]!);
  h.tap(at.x, at.y, { settle: 0 });
  while (h.spirit.travelling) h.spirit.step(1 / 60);
  assert.equal(h.spirit.planting, -1);
  assert.deepEqual(h.reacted, [0]);
});

test("ADR-0038 D3 with flowers chosen, a tap on dirt plants nothing: the spirit just walks there, no gesture, no greening", () => {
  const h = hands("flowers");
  h.meadow.ground.fill(0);
  h.tap(640, 400, { settle: 0 });
  while (h.spirit.travelling) h.spirit.step(1 / 60);
  h.spirit.step(1 / 60);
  assert.equal(h.spirit.planting, -1, "no planting gesture");
  const target = h.aim(640, 400, WIDTH, HEIGHT)!;
  assert.ok(Math.hypot(h.spirit.x - target.x, h.spirit.y - target.y) < 1e-6, "she walked to the tap");
  assert.equal(h.meadow.flowerCount, 0, "nothing planted");
  assert.ok(h.meadow.ground.every((ground) => ground === 0), "nothing greened");
});

test("ADR-0013 a tap within a grown shrub or tree's spread makes it react: no seed goes in inside another plant", () => {
  const meadow = createMeadow({ seed: 3 });
  meadow.ground.fill(1);
  const spirit = createSpirit(10, 10);
  const reacted: number[] = [];
  const play = createPlay(meadow, spirit, (flower) => reacted.push(flower));
  play.choose("flowers");
  const tree = meadow.plant(20.5, 20.5, TREE);
  meadow.flowerGrowth[tree] = 1;
  // Inside the grown tree's spread, and just outside the free radius round a fresh sprout (a tree grows small, ADR-0038
  // D3, so its spread may be the narrower of the two).
  const off = Math.max(FREE_RADIUS, PLANT_SPREAD[TREE]) - 0.05;
  play.tap({ x: 20.5 + off, y: 20.5, flower: -1 });
  for (let frame = 0; frame < 4 * 60; frame += 1) spirit.step(1 / 60);
  assert.deepEqual(reacted, [tree], `${off.toFixed(2)} cells from a grown tree's root is inside it`);
  assert.equal(meadow.flowerCount, 1);
  const sapling = meadow.plant(30.5, 20.5, TREE);
  play.tap({ x: 30.5 + FREE_RADIUS + 0.05, y: 20.5, flower: -1 });
  for (let frame = 0; frame < 4 * 60; frame += 1) spirit.step(1 / 60);
  assert.equal(meadow.flowerCount, 3, "beside a fresh sprout there is still room");
  assert.deepEqual(reacted, [tree]);
  assert.equal(meadow.flowerX[sapling], 30.5);
});

test("ADR-0013 a tap on a grown tree's crown, high over its root on the screen, is a tap on the tree", () => {
  const h = hands();
  const tree = h.meadow.plant(24.5, 24.5, TREE);
  h.meadow.flowerGrowth[tree] = 1;
  const crown = h.screen(24.5, 24.5, 2.2);
  const root = h.screen(24.5, 24.5);
  assert.ok(Math.hypot(crown.x - root.x, crown.y - root.y) > REACH_PX + 15, "the crown stands well clear of the root on the screen");
  assert.equal(h.aim(crown.x, crown.y, WIDTH, HEIGHT)!.flower, tree);
  h.tap(crown.x, crown.y);
  assert.deepEqual(h.reacted, [tree], "it wiggles");
  assert.equal(h.meadow.flowerCount, 1, "and nothing is planted behind it");
  const flower = h.meadow.plant(30.5, 24.5, FLOWER);
  const over = h.screen(30.5, 24.5, 2.2);
  assert.equal(h.aim(over.x, over.y, WIDTH, HEIGHT)!.flower, -1, "while the air over a low flower is free ground");
  assert.equal(h.meadow.flowerKind[flower], FLOWER);
});

test("3.1 a held tap of up to 5 s plants on release; a drag, a double tap and a second pointer do not plant extra", () => {
  const h = hands("flowers");
  h.meadow.ground.fill(1);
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
  const h = hands("flowers");
  h.meadow.ground.fill(1);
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

test("with flowers chosen, a tap on green plants, whatever the weather", () => {
  const h = hands("flowers");
  h.meadow.ground.fill(1);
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

test("with green chosen, a tap on her plant greens round it and makes it react", () => {
  const h = hands("green");
  const flower = h.meadow.plant(30.5, 24.5, FLOWER);
  h.meadow.ground.fill(0);
  const at = h.screen(30.5, 24.5);
  h.tap(at.x, at.y);
  assert.deepEqual(h.reacted, [flower]);
  assert.equal(h.meadow.ground[24 * MEADOW_SIZE + 30], 1, "greened round it");
  assert.equal(h.meadow.flowerCount, 1);
});

// The water action, chosen on the panel, and then a tap on the forest.
function water(h: ReturnType<typeof hands>, x: number, y: number): void {
  h.choose("water");
  h.tap(x, y);
}

test("with water chosen on the panel, her tap sends the spirit to make a pond there, not to plant; with flowers chosen, a tap plants", () => {
  const h = hands();
  h.choose("water");
  assert.equal(h.play.action, "water", "the water action is lit");
  assert.ok(!h.spirit.travelling && h.spirit.x === MEADOW_SIZE / 2, "the control itself sends the spirit nowhere");
  assert.equal(h.meadow.waters.length, 0, "and makes no water by itself");
  h.tap(400, 300, { settle: 0 });
  assert.equal(h.play.action, "water", "it stays chosen");
  assert.equal(h.meadow.waters.length, 0, "the water comes when the spirit gets there, not before");
  for (let frame = 0; frame < 3 * 60; frame += 1) h.spirit.step(1 / 60);
  const there = h.aim(400, 300, WIDTH, HEIGHT)!;
  assert.deepEqual(h.made, ["pond"]);
  assert.ok(Math.hypot(h.meadow.waters[0]!.points[0]! - there.x, h.meadow.waters[0]!.points[1]! - there.y) < 1e-6, "a pond where she tapped");
  assert.equal(h.meadow.flowerCount, 0, "and nothing planted");
  h.meadow.ground.fill(1);
  h.choose("flowers");
  h.tap(900, 300);
  assert.equal(h.meadow.flowerCount, 1, "with flowers chosen, the next tap on green plants");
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

test("once the water is made the spirit steps out of it onto the nearest free bank, not standing in it", () => {
  const h = hands();
  const settle = () => {
    for (let frame = 0; frame < 6 * 60; frame += 1) h.spirit.step(1 / 60);
  };
  const out = (what: string) => {
    const shore = h.meadow.nearestWater(h.spirit.x, h.spirit.y)!;
    assert.ok(!h.spirit.travelling, `${what}: it has stopped`);
    assert.ok(shore.distance >= 0, `${what}: out of the water (${shore.distance.toFixed(2)} from its edge)`);
    assert.ok(shore.distance < 1, `${what}: on the bank beside it, not off somewhere (${shore.distance.toFixed(2)})`);
  };
  const pond = h.screen(MEADOW_SIZE / 2, MEADOW_SIZE / 2);
  water(h, pond.x, pond.y);
  settle();
  assert.deepEqual(h.made, ["pond"]);
  out("after the pond");
  const beside = h.screen(MEADOW_SIZE / 2 + POND_RADIUS + 3, MEADOW_SIZE / 2 + 1);
  water(h, beside.x, beside.y);
  settle();
  assert.deepEqual(h.made, ["pond", "river"]);
  out("after the river");
  // A water tap on her water makes none, and the spirit does not stay standing in it either.
  water(h, pond.x, pond.y);
  settle();
  assert.deepEqual(h.made, ["pond", "river"]);
  out("after a water tap on her pond");
});

test("a water tap on what she planted makes no water over it, and loses nothing", () => {
  const h = hands("flowers");
  h.meadow.ground.fill(1);
  h.tap(640, 400);
  const flower = h.screen(h.meadow.flowerX[0]!, h.meadow.flowerY[0]!);
  water(h, flower.x, flower.y);
  assert.equal(h.meadow.flowerCount, 1);
  for (const body of h.meadow.waters) assert.ok(Math.hypot(body.points[0]! - h.meadow.flowerX[0]!, body.points[1]! - h.meadow.flowerY[0]!) > body.radius, "no water over her plant");
});

test("with flowers chosen, a tap on a rock or on her pond: the spirit runs to the nearest free ground beside it and plants there", () => {
  const meadow = createMeadow({ seed: 3 });
  meadow.ground.fill(1);
  meadow.standStill([{ x: 20, y: 20, radius: 0.5 }]);
  const spirit = createSpirit(14, 14);
  const play = createPlay(meadow, spirit, () => {});
  play.choose("flowers");
  const kind = FLOWER;
  play.tap({ x: 20, y: 20, flower: -1 });
  for (let frame = 0; frame < 6 * 60; frame += 1) spirit.step(1 / 60);
  assert.equal(meadow.flowerCount, 1, "the seed went in");
  assert.equal(meadow.flowerKind[0], kind);
  const [px, py] = [meadow.flowerX[0]!, meadow.flowerY[0]!];
  assert.ok(Math.hypot(px - 20, py - 20) >= 0.5 + PLANT_SPREAD[kind] - 1e-4, "beside the rock, not in it");
  assert.ok(Math.hypot(spirit.x - px, spirit.y - py) < 0.05, "where the spirit knelt");
  assert.equal(meadow.makeWater(28, 28), "pond");
  play.tap({ x: 28, y: 28, flower: -1 });
  for (let frame = 0; frame < 8 * 60; frame += 1) spirit.step(1 / 60);
  assert.equal(meadow.flowerCount, 2);
  assert.ok(Math.hypot(meadow.flowerX[1]! - 28, meadow.flowerY[1]! - 28) >= POND_RADIUS, "on the shore");
});
