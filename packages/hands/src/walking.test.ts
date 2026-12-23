import { test } from "node:test";
import assert from "node:assert/strict";

import { Vector3 } from "three";

import { createFollow } from "@little-forest/look-and-sound/follow";
import { buildMeadowStage } from "@little-forest/look-and-sound/meadow-stage";
import { createMeadow, FOREST_SIZE } from "@little-forest/meadow/meadow";

import { createAim } from "./aim.ts";
import { createPlay } from "./play.ts";
import { createSpirit } from "./spirit.ts";
import { createTapReader } from "./taps.ts";

// Her taps on the bigger map, whose view moves under her finger as the camera follows her (ADR-0040 D5).

const [WIDTH, HEIGHT, MIDDLE] = [1280, 800, FOREST_SIZE / 2];

function walking() {
  const meadow = createMeadow({ seed: 5, size: FOREST_SIZE });
  const stage = buildMeadowStage();
  stage.resize(WIDTH, HEIGHT);
  const spirit = createSpirit(MIDDLE, MIDDLE);
  const follow = createFollow(FOREST_SIZE);
  const reacted: number[] = [];
  const play = createPlay(meadow, spirit, (flower) => reacted.push(flower));
  const aim = createAim(stage.camera, meadow);
  const went: { x: number; y: number }[] = [];
  let pressed = { x: 0, y: 0 };
  const reader = createTapReader(
    (x, y) => {
      const target = aim(x, y, WIDTH, HEIGHT, { x: follow.x - pressed.x, y: follow.y - pressed.y });
      if (target === undefined) return;
      went.push(target);
      play.tap(target);
    },
    HEIGHT,
    () => (pressed = { x: follow.x, y: follow.y }),
  );
  const frames = (seconds: number): void => {
    for (let frame = 0; frame < seconds * 60; frame += 1) {
      spirit.step(1 / 60);
      follow.step(1 / 60, spirit.x, spirit.y);
      meadow.follow(follow.x, follow.y);
      stage.look(follow.x - MIDDLE, follow.y - MIDDLE);
    }
  };
  // Where on the screen (x, y) in the forest is seen now.
  const seen = (x: number, y: number): { x: number; y: number } => {
    const at = new Vector3(x - MIDDLE, meadow.heightAt(x, y), y - MIDDLE).project(stage.camera);
    return { x: ((at.x + 1) / 2) * WIDTH, y: ((1 - at.y) / 2) * HEIGHT };
  };
  return { meadow, spirit, follow, play, reader, went, reacted, frames, seen };
}

test("ADR-0040 D5 a tap lands on what was under her finger when she touched it, though the view goes on moving while she holds", () => {
  const { spirit, follow, reader, went, frames, seen } = walking();
  spirit.goTo(MIDDLE + 14, MIDDLE - 9, () => {});
  frames(0.9);
  const [x, y] = [follow.x - 3, follow.y + 2];
  const at = { id: 1, ...seen(x, y) };
  const from = follow.x;
  reader.down({ ...at, time: 1000 });
  frames(0.5);
  assert.ok(Math.abs(follow.x - from) > 1.5, "the view moved on meanwhile");
  reader.up({ ...at, time: 1500 });
  assert.ok(Math.hypot(went[0]!.x - x, went[0]!.y - y) < 0.05, `she meant (${x.toFixed(2)}, ${y.toFixed(2)}), not (${went[0]!.x.toFixed(2)}, ${went[0]!.y.toFixed(2)})`);
  frames(4);
  assert.ok(Math.hypot(spirit.x - x, spirit.y - y) < 0.5, "and it walks there");
});

test("ADR-0040 D5 a plant she touched while the view moved is the one that wiggles", () => {
  const { meadow, spirit, follow, reader, reacted, frames, seen } = walking();
  meadow.plant(MIDDLE + 6, MIDDLE + 5);
  spirit.goTo(MIDDLE + 12, MIDDLE - 6, () => {});
  frames(0.8);
  const at = { id: 1, ...seen(MIDDLE + 6, MIDDLE + 5) };
  const from = follow.x;
  reader.down({ ...at, time: 1000 });
  frames(0.5);
  assert.ok(Math.abs(follow.x - from) > 1.5);
  reader.up({ ...at, time: 1500 });
  frames(4);
  assert.deepEqual(reacted, [0]);
});

test("ADR-0040 D5 tap after tap she walks several screens, and stops short of the map's edge", () => {
  const { meadow, spirit, follow, reader, frames } = walking();
  let time = 0;
  const tapRight = (): void => {
    reader.down({ id: 1, x: WIDTH * 0.85, y: HEIGHT / 2, time });
    reader.up({ id: 1, x: WIDTH * 0.85, y: HEIGHT / 2, time: time + 90 });
    time += 3000;
    frames(3);
  };
  for (let tap = 0; tap < 6; tap += 1) tapRight();
  assert.ok(Math.hypot(spirit.x - MIDDLE, spirit.y - MIDDLE) > 40, "several screens away");
  for (let tap = 0; tap < 25; tap += 1) tapRight();
  assert.ok(spirit.x <= meadow.reach.max && spirit.y >= meadow.reach.min);
  assert.ok(Math.hypot(follow.x - spirit.x, follow.y - spirit.y) < 0.01, "still in the middle of what she sees");
});
