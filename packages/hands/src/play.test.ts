import { test } from "node:test";
import assert from "node:assert/strict";

import { Vector3 } from "three";

import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { createMeadow, FLOWER, GREEN_GROUND, MEADOW_SIZE, PATCH_MOST, SHRUB, TREE } from "@little-forest/meadow/meadow";

import { REACH_PX, createAim } from "./aim.ts";
import { createPlay, NOTICES, SETTLE_SECONDS } from "./play.ts";
import { BEATS, createSpirit, DANCE_SECONDS } from "./spirit.ts";
import { REPEAT_MS, TAP_HOLD_MS, TAP_SLOP_PX, createTapReader } from "./taps.ts";
import { createTray, trayFirst, type Control } from "./tray.ts";

const WIDTH = 1280;
const HEIGHT = 800;

// Her hands end to end, as the game wires them: the tap reader, aimed through the game's own camera, driving the
// spirit, which walks where she taps and greens the ground where it then stands still (ADR-0046 D4); and the weather's
// switch, her only other control.
function hands() {
  const meadow = createMeadow({ seed: 3 });
  const stage = buildMeadowStage();
  stage.resize(WIDTH, HEIGHT);
  stage.camera.updateMatrixWorld();
  const spirit = createSpirit(MEADOW_SIZE / 2, MEADOW_SIZE / 2);
  const reacted: number[] = [];
  const switched: Control[] = [];
  const aim = createAim(stage.camera, meadow);
  const play = createPlay(meadow, spirit, (flower) => reacted.push(flower));
  const tray = createTray();
  tray.layout(WIDTH, HEIGHT);
  const reader = createTapReader(
    trayFirst(
      tray,
      (chosen) => {
        switched.push(chosen);
        play.switchWeather();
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
    switched,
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
      h.wait(settle);
    },
    // The game's frames for this long.
    wait(seconds: number) {
      for (let frame = 0; frame < seconds * 60; frame += 1) {
        spirit.step(1 / 60);
        play.step(1 / 60);
      }
    },
    // How many cells are green; and on till she has got where she is going.
    green: () => meadow.ground.filter((ground) => ground >= GREEN_GROUND).length,
    arrive() {
      while (spirit.travelling || play.called) h.wait(1 / 60);
    },
    reader,
    get time() {
      return time;
    },
    // Where a point of the meadow (cell units) shows on the screen, on the ground there unless lifted otherwise.
    screen(x: number, y: number, lift = meadow.heightAt(x, y)): { x: number; y: number } {
      const p = new Vector3(x - MEADOW_SIZE / 2, lift, y - MEADOW_SIZE / 2).project(stage.camera);
      return { x: ((p.x + 1) / 2) * WIDTH, y: ((1 - p.y) / 2) * HEIGHT };
    },
  };
  return h;
}

test("2.1 the spirit's position reaches the tap point on the ground", () => {
  const h = hands();
  h.tap(900, 250);
  const target = h.aim(900, 250, WIDTH, HEIGHT)!;
  assert.ok(Math.abs(h.spirit.x - target.x) < 1e-6 && Math.abs(h.spirit.y - target.y) < 1e-6);
  const seen = h.screen(h.spirit.x, h.spirit.y);
  assert.ok(Math.hypot(seen.x - 900, seen.y - 250) < 1, `the ground under the spirit is where she tapped (${seen.x.toFixed(1)}, ${seen.y.toFixed(1)})`);
});

test("2.1 ADR-0055 D1, D2 where she stops she stands idle, and only after a pause dances her greening dance, and the ground greens outward from her; it plants nothing", () => {
  const h = hands();
  h.meadow.ground.fill(0);
  const land = h.meadow.height.slice();
  h.tap(700, 300, { settle: 0 });
  h.arrive();
  assert.equal(h.green(), 0, "nothing is green as she comes to a stop");
  assert.ok(SETTLE_SECONDS >= 3, "a real pause, not a moment");
  h.wait(SETTLE_SECONDS - 0.2);
  assert.equal(h.spirit.dance, undefined, "she stands idle all through the pause");
  assert.equal(h.green(), 0, "and nothing greens");
  h.wait(0.4);
  assert.equal(h.spirit.dance, "green", "she stays, and dances");
  h.wait(DANCE_SECONDS);
  const there = Math.floor(h.spirit.y) * MEADOW_SIZE + Math.floor(h.spirit.x);
  assert.ok(h.meadow.ground[there]! >= GREEN_GROUND, "the ground she stands on is green");
  const danced = h.green();
  h.wait(8);
  assert.equal(h.spirit.dance, undefined, "she has danced once");
  const longer = h.green();
  assert.ok(longer > danced && danced > 0, `the longer she stays the wider it is (${danced}, then ${longer} cells)`);
  h.wait(60);
  const most = h.green();
  h.wait(60);
  assert.equal(h.green(), most, "up to a limit");
  assert.ok(most > longer && most <= Math.PI * PATCH_MOST ** 2, `(${most} cells)`);
  assert.equal(h.meadow.flowerCount, 0, "no plant: green is grass");
  assert.deepEqual(h.meadow.height, land, "the land as it was");
});

test("2.1 ADR-0055 D2 taps closer together than the pause never set her dancing, however many, and leave the ground as it was", () => {
  const h = hands();
  h.meadow.ground.fill(0);
  h.wait(10);
  assert.equal(h.green(), 0, "a forest just opened waits for her to walk");
  const was = structuredClone({ ground: h.meadow.ground, grass: h.meadow.grass, plants: h.meadow.flowerCount });
  // As a child taps: on the way, on the very spot she stands, and at every gap up to the pause.
  const spots = [[900, 250], [400, 300], [400, 300], [700, 500], [300, 450]] as const;
  let danced = false;
  for (const gap of [0.1, 0.6, 1, 2, 3, SETTLE_SECONDS - 0.1]) {
    for (const [x, y] of spots) {
      h.tap(x, y, { settle: 0 });
      for (; h.spirit.travelling || h.play.called; h.wait(1 / 60)) danced ||= h.spirit.dance !== undefined;
      for (let waited = 0; waited < gap - 1 / 60; waited += 1 / 60, h.wait(1 / 60)) danced ||= h.spirit.dance !== undefined;
    }
    h.tap(700, 300, { settle: 0.3 });
    h.tap(500, 300, { settle: 0.3 });
  }
  assert.equal(danced, false, "she only walked and stood");
  assert.equal(h.play.greening, undefined);
  assert.equal(h.meadow.greened, 0, "nothing toward the rabbits");
  assert.deepEqual({ ground: h.meadow.ground, grass: h.meadow.grass, plants: h.meadow.flowerCount }, was, "no growth, no plant");
});

test("2.1 ADR-0055 D2 she dances for the rain, and then stands a whole pause before she greens", () => {
  const h = hands();
  h.tap(500, 480, { settle: 0 });
  h.arrive();
  h.wait(SETTLE_SECONDS - 0.2);
  h.play.switchWeather();
  assert.equal(h.spirit.dance, "rain");
  while (h.spirit.dance === "rain") h.wait(1 / 60);
  h.wait(SETTLE_SECONDS - 0.2);
  assert.equal(h.spirit.dance, undefined);
  h.wait(0.4);
  assert.equal(h.spirit.dance, "green");
});

test("2.1 ADR-0046 D4 she leaves, and the meadow knows it: on desert the green fades behind her, and greens where she next stays", () => {
  const h = hands();
  h.meadow.switchTo("clear");
  for (let tick = 0; tick < 9000; tick += 1) h.meadow.tick();
  assert.equal(h.green(), 0, "a long drought, and all is desert");
  h.tap(500, 350, { settle: SETTLE_SECONDS + 12 });
  const was = Math.floor(h.spirit.y) * MEADOW_SIZE + Math.floor(h.spirit.x);
  for (let tick = 0; tick < 400; tick += 1) h.meadow.tick();
  assert.ok(h.meadow.ground[was]! >= GREEN_GROUND, "green as long as she stands there");
  h.tap(900, 450, { settle: SETTLE_SECONDS + 8 });
  assert.ok(h.meadow.ground[was]! > 0.7, "not gone at once");
  for (let tick = 0; tick < 300; tick += 1) h.meadow.tick();
  assert.equal(h.meadow.ground[was], 0, "faded behind her");
  assert.ok(h.meadow.ground[Math.floor(h.spirit.y) * MEADOW_SIZE + Math.floor(h.spirit.x)]! >= GREEN_GROUND, "and green where she stands now");
});

test("2.2 ADR-0051 D2 a tap is noticed at once, whatever she is at, and she sets off in her own time", () => {
  const h = hands();
  h.tap(700, 300, { settle: 0 });
  assert.ok(h.play.noticed !== undefined && h.play.noticed.through < 0.1, "standing, she has noticed before the next frame");
  const target = h.aim(700, 300, WIDTH, HEIGHT)!;
  assert.ok(Math.hypot(h.play.noticed.x - target.x, h.play.noticed.y - target.y) < 1e-6, "and where");
  const { x, y } = h.spirit;
  h.wait(NOTICES * 0.6);
  assert.deepEqual([h.spirit.x, h.spirit.y, h.play.called], [x, y, true], "she has not gone yet");
  h.wait(NOTICES * 0.6);
  assert.ok(h.spirit.travelling, "then she sets off");
  h.arrive();
  assert.equal(h.play.called, false);
  assert.equal(h.play.noticed, undefined);
  // In her dance: she finishes the skip she is in, not the whole of it.
  h.wait(SETTLE_SECONDS + DANCE_SECONDS / BEATS + 0.2);
  assert.equal(h.spirit.dance, "green");
  const skip = Math.floor(h.spirit.dancing * BEATS);
  h.tap(500, 480, { settle: 0 });
  assert.ok(h.play.noticed !== undefined, "noticed as she dances");
  let last = 0;
  for (; !h.spirit.travelling; h.wait(1 / 60)) last = h.spirit.dancing;
  assert.ok(last * BEATS > skip + 0.97 && last * BEATS < skip + 1.05, `to the end of its skip (${(last * BEATS).toFixed(2)})`);
});

test("2.2 ADR-0051 D2 the latest tap wins, and mashing never holds her where she is", () => {
  const h = hands();
  h.tap(900, 250, { settle: 0.1 });
  h.tap(400, 300, { settle: 0.1 });
  h.tap(700, 500, { settle: 0 });
  h.arrive();
  const target = h.aim(700, 500, WIDTH, HEIGHT)!;
  assert.ok(Math.hypot(h.spirit.x - target.x, h.spirit.y - target.y) < 1e-6);
  let waited = 0;
  for (; !h.spirit.travelling && waited < 5; waited += 0.1) {
    h.play.tap({ x: 20 + waited, y: 20, flower: -1 });
    h.wait(0.1);
  }
  assert.ok(waited <= NOTICES + 0.15, `off after ${waited.toFixed(1)} s, tapped all the while`);
  // On her way she turns to a new one at once, as she notices it.
  h.play.tap({ x: 30, y: 30, flower: -1 });
  h.wait(1 / 60);
  assert.ok(h.play.noticed !== undefined && h.spirit.travelling);
  h.arrive();
  assert.deepEqual([h.spirit.x, h.spirit.y], [30, 30]);
});

test("2.2 a tap she has only noticed is dropped by an event, and by a start-over", () => {
  for (const drop of ["pause", "startOver"] as const) {
    const h = hands();
    const { x, y } = h.spirit;
    h.play.tap({ x: 30, y: 30, flower: -1 });
    h.play[drop]();
    h.wait(2);
    assert.deepEqual([h.spirit.x, h.spirit.y, h.play.called, h.play.noticed], [x, y, false, undefined]);
  }
});

test("a start-over drops where she stood: nothing greens till she walks again", () => {
  const h = hands();
  h.tap(700, 300, { settle: SETTLE_SECONDS + 6 });
  h.meadow.reset(3);
  h.spirit.stand(MEADOW_SIZE / 2, MEADOW_SIZE / 2);
  h.play.startOver();
  h.wait(6);
  assert.equal(h.meadow.greened, 0);
  h.tap(700, 300, { settle: SETTLE_SECONDS + 6 });
  assert.ok(h.meadow.greened > 0);
});

test("ADR-0038 D2 a tap on a plant walks the spirit there and makes it wiggle too", () => {
  const h = hands();
  const flower = h.meadow.plant(30.5, 24.5);
  const at = h.screen(30.5, 24.5);
  h.tap(at.x, at.y);
  assert.deepEqual(h.reacted, [flower]);
  assert.equal(h.meadow.flowerCount, 1);
  assert.ok(Math.hypot(h.spirit.x - 30.5, h.spirit.y - 24.5) < 0.01, "she went where she tapped");
});

test("ADR-0038 D2, ADR-0046 D4 a walk onto water stops the spirit on its bank, not in the water, and she greens there", () => {
  const h = hands();
  waterHole(h.meadow, 28, 28);
  h.meadow.ground.fill(0);
  const land = h.meadow.height.slice();
  const water = h.screen(28.5, 28.5);
  h.tap(water.x, water.y, { settle: SETTLE_SECONDS + 6 });
  assert.deepEqual(h.meadow.height, land, "nothing more dug");
  const shore = h.meadow.nearestWater(h.spirit.x, h.spirit.y)!;
  assert.ok(shore.distance >= 0 && shore.distance < 1, `on the bank (${shore.distance.toFixed(2)} from the edge)`);
  assert.ok(h.meadow.ground[Math.floor(h.spirit.y) * MEADOW_SIZE + Math.floor(h.spirit.x)]! >= GREEN_GROUND, "and the bank she stands on is green");
});

test("ADR-0046 D4 a walk to a still thing greens where she ends up standing", () => {
  const h = hands();
  h.meadow.ground.fill(0);
  h.meadow.standStill([{ x: 28.5, y: 22.5, radius: 0.5 }]);
  const rock = h.screen(28.5, 22.5);
  h.tap(rock.x, rock.y, { settle: SETTLE_SECONDS + 6 });
  assert.ok(Math.hypot(h.spirit.x - 28.5, h.spirit.y - 22.5) < 0.01, "she walked there as ever");
  assert.ok(h.meadow.ground[22 * MEADOW_SIZE + 28]! >= GREEN_GROUND);
});

test("ADR-0039 no tap plants a flower: on lush green, wherever she taps and stands", () => {
  const h = hands();
  h.meadow.ground.fill(1);
  for (const [x, y] of [[300, 250], [700, 300], [900, 450]] as const) h.tap(x, y, { settle: SETTLE_SECONDS + 6 });
  assert.equal(h.meadow.flowerCount, 0, "nothing planted");
});

test("ADR-0013 a tap on a grown tree's crown, high over its root on the screen, is a tap on the tree", () => {
  const h = hands();
  const tree = h.meadow.plant(24.5, 24.5, TREE);
  h.meadow.flowerGrowth[tree] = 1;
  const crown = h.screen(24.5, 24.5, h.meadow.heightAt(24.5, 24.5) + 2.2);
  const root = h.screen(24.5, 24.5);
  assert.ok(Math.hypot(crown.x - root.x, crown.y - root.y) > REACH_PX + 15, "the crown stands well clear of the root on the screen");
  assert.equal(h.aim(crown.x, crown.y, WIDTH, HEIGHT)!.flower, tree);
  h.tap(crown.x, crown.y);
  assert.deepEqual(h.reacted, [tree], "it wiggles");
  assert.equal(h.meadow.flowerCount, 1, "and nothing is planted behind it");
  const flower = h.meadow.plant(30.5, 24.5, FLOWER);
  const over = h.screen(30.5, 24.5, h.meadow.heightAt(30.5, 24.5) + 2.2);
  assert.equal(h.aim(over.x, over.y, WIDTH, HEIGHT)!.flower, -1, "while the air over a low flower is free ground");
  assert.equal(h.meadow.flowerKind[flower], FLOWER);
});

test("3.1 a held tap of up to 5 s walks her on release; a drag, a second pointer and the bottom strip do not", () => {
  const h = hands();
  const at = () => ({ x: h.spirit.x, y: h.spirit.y });
  const near = (x: number, y: number): boolean => {
    const target = h.aim(x, y, WIDTH, HEIGHT)!;
    return Math.hypot(h.spirit.x - target.x, h.spirit.y - target.y) < 1e-6;
  };
  h.tap(400, 300, { hold: TAP_HOLD_MS });
  assert.ok(near(400, 300), "a 5 s hold walks her there");
  const before = at();
  h.tap(900, 300, { wander: TAP_SLOP_PX * 3 });
  assert.deepEqual(at(), before, "a drag does not");
  h.tap(640, HEIGHT - 10);
  assert.deepEqual(at(), before, "nor a touch in the inert bottom strip");
  const t = h.time;
  h.reader.down({ id: 200, x: 300, y: 500, time: t + 5000 });
  h.reader.down({ id: 201, x: 1000, y: 200, time: t + 5050 });
  h.reader.up({ id: 201, x: 1000, y: 200, time: t + 5100 });
  h.reader.up({ id: 200, x: 300, y: 500, time: t + 5150 });
  h.wait(4);
  assert.ok(near(300, 500), "a second pointer while one is down is ignored; the first walks her");
});

test("4.1 a tap on a plant, even a finger's width off, never removes or replaces it, and it wiggles as she walks there", () => {
  const h = hands();
  const plant = h.meadow.plant(24.5, 20.5, FLOWER);
  const before = { x: h.meadow.flowerX[plant], y: h.meadow.flowerY[plant], growth: h.meadow.flowerGrowth[plant] };
  const flower = h.screen(before.x!, before.y!);
  const taps = [[0, 0], [REACH_PX * 0.7, 0], [0, -REACH_PX * 0.7], [-REACH_PX * 0.5, REACH_PX * 0.5]] as const;
  for (const [dx, dy] of taps) h.tap(flower.x + dx, flower.y + dy, { settle: SETTLE_SECONDS + 6 });
  assert.equal(h.meadow.flowerCount, 1, "it stays");
  assert.deepEqual({ x: h.meadow.flowerX[plant], y: h.meadow.flowerY[plant], growth: h.meadow.flowerGrowth[plant] }, before, "untouched");
  assert.deepEqual(h.reacted, taps.map(() => plant), "it wiggles at each tap");
  h.tap(flower.x + REACH_PX * 3, flower.y, { settle: SETTLE_SECONDS + 6 });
  assert.equal(h.reacted.length, taps.length, "further off is free ground again");
});

// A plant is never in the way of a tap (ADR-0043 D5; Mick, voice.note_6bff9137f4b4).
test("4.1 ADR-0043 D5 a tap on a plant does just what it does on bare ground: the same walk, the same green where she stands", () => {
  for (const kind of [FLOWER, SHRUB, TREE] as const) {
    for (const [dx, dy] of [[0, 0], [20, -15], [-25, 10]] as const) {
      const [on, bare] = [hands(), hands()];
      for (const h of [on, bare]) h.meadow.ground.fill(0);
      const plant = on.meadow.plant(24.5, 20.5, kind);
      const at = on.screen(24.5, 20.5);
      for (const h of [on, bare]) h.tap(at.x + dx, at.y + dy, { settle: SETTLE_SECONDS + 6 });
      const said = `plant kind ${kind}, ${dx},${dy} px off`;
      assert.deepEqual([on.spirit.x, on.spirit.y], [bare.spirit.x, bare.spirit.y], `${said}: she stands in the same place`);
      assert.ok(on.green() > 0, `${said}: she greens`);
      assert.deepEqual(on.meadow.ground, bare.meadow.ground, `${said}: the same ground is green`);
      assert.deepEqual([on.reacted, bare.reacted], [[plant], []], `${said}: and the plant wiggles as well`);
    }
  }
});

test("a tap on a flower by the water leaves the spirit on the bank, as beside the flower", () => {
  const meadow = createMeadow({ seed: 3 });
  waterHole(meadow, 28, 28);
  const spirit = createSpirit(24, 24);
  const reacted: number[] = [];
  const play = createPlay(meadow, spirit, (flower) => reacted.push(flower));
  const flower = meadow.plant(31.5, 28.5, FLOWER);
  play.tap({ x: 28.5, y: 28.5, flower });
  for (let frame = 0; frame < 6 * 60; frame += 1) {
    spirit.step(1 / 60);
    play.step(1 / 60);
  }
  assert.equal(meadow.open[Math.floor(spirit.y) * meadow.size + Math.floor(spirit.x)], 0, "out of the water");
  assert.deepEqual(reacted, [flower]);
});

// ADR-0051 D9: one switch holds rain, then sun, then lets the weather be its own again; the sky never waits on her.
test("ADR-0051 D9 taps on the weather's picture hold rain, then sun, then let natural weather resume; she dances only for rain", () => {
  const h = hands();
  h.tap(500, 480, { settle: SETTLE_SECONDS + 8 });
  const at = { x: h.spirit.x, y: h.spirit.y };
  const [button] = h.tray.layout(WIDTH, HEIGHT);
  const tap = (settle: number): void => h.tap(button!.x + button!.width / 2, button!.y + button!.height / 2, { settle });
  assert.equal(h.meadow.weather, "clear", "a forest starts sunny");
  tap(0);
  assert.deepEqual(h.switched, ["weather"]);
  assert.equal(h.meadow.weather, "rain", "before she has taken a step of her dance");
  assert.equal(h.spirit.dance, "rain");
  for (let frame = 0; frame < DANCE_SECONDS * 60 + 2; frame += 1) h.spirit.step(1 / 60);
  assert.equal(h.spirit.dance, undefined);
  assert.equal(h.meadow.weather, "rain", "and it rains on once she has danced");
  assert.ok(Math.hypot(h.spirit.x - at.x, h.spirit.y - at.y) < 1e-6, "she has gone nowhere");
  tap(0);
  assert.equal(h.meadow.weather, "clear", "at once");
  assert.equal(h.meadow.weatherHeld, true, "the sun is held too");
  assert.equal(h.spirit.dance, undefined, "with no dance for the sun");
  tap(0);
  assert.equal(h.meadow.weatherHeld, false, "the next tap lets the weather be its own again");
  assert.equal(h.meadow.flowerCount, 0, "and nothing is planted");
});

test("ADR-0051 D9 mashing the switch follows its rain, sun, natural cycle, never in between; nor does it call her from where she is going", () => {
  const h = hands();
  h.meadow.ground.fill(0);
  h.tap(1000, 200, { settle: NOTICES + 0.2 });
  assert.ok(h.spirit.travelling);
  for (let taps = 1; taps <= 9; taps += 1) {
    h.play.switchWeather();
    assert.equal(h.meadow.weather, taps % 3 === 1 ? "rain" : "clear", `${taps} taps`);
    assert.equal(h.meadow.weatherHeld, taps % 3 !== 0, `${taps} taps: held rain, held sun, natural`);
    h.wait(0.1);
  }
  h.wait(8);
  const target = h.aim(1000, 200, WIDTH, HEIGHT)!;
  assert.ok(Math.hypot(h.spirit.x - target.x, h.spirit.y - target.y) < 1e-6, "she still went where she was sent (ADR-0013)");
  assert.ok(h.green() > 0, "and greened there, in the rain as in the sun");
});

test("ADR-0046 D4 switching to rain as she stands and greens, she dances for it and greens on", () => {
  const h = hands();
  h.meadow.ground.fill(0);
  h.tap(500, 480, { settle: SETTLE_SECONDS + 8 });
  const before = h.green();
  h.play.switchWeather();
  assert.equal(h.spirit.dance, "rain");
  h.wait(10);
  assert.ok(h.green() > before, `wider all the while (${before} to ${h.green()} cells)`);
});

// A little water hole at (x, y): dug twice, and a shower over it, run in.
function waterHole(meadow: ReturnType<typeof createMeadow>, x: number, y: number): void {
  assert.ok(meadow.lower(x, y) && meadow.lower(x, y), "dug");
  meadow.rain(x, y);
  for (let tick = 0; tick < 100; tick += 1) meadow.tick();
}
