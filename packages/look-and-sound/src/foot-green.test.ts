import { test } from "node:test";
import assert from "node:assert/strict";

import { createMeadow } from "@little-forest/meadow/meadow";

import { createFootGreen, FOOT_GREEN_SECONDS } from "./foot-green.ts";
import { buildMeadowStage, GROUND_CELLS } from "./meadow-stage.ts";

const FRAME = 1 / 30;
// How green her feet have left the ground at (x, z), in world cells, 0 to 1.
function at(green: ReturnType<typeof createFootGreen>, x: number, z: number): number {
  const { data, width } = green.texture.image as unknown as { data: Uint8Array; width: number };
  const texel = (v: number): number => Math.floor(((((v + GROUND_CELLS / 2) % GROUND_CELLS) + GROUND_CELLS) % GROUND_CELLS) * (width / GROUND_CELLS));
  return data[texel(z) * width + texel(x)]! / 255;
}
const total = (green: ReturnType<typeof createFootGreen>): number => (green.texture.image.data as unknown as Uint8Array).reduce((sum, v) => sum + v, 0);

test("2.22 ADR-0055 D3 a little green shows at her feet as she walks, and fades quickly behind her till none is left", () => {
  const green = createFootGreen(GROUND_CELLS);
  assert.equal(total(green), 0, "none before she walks");
  // Six cells in two seconds.
  for (let k = 0; k <= 60; k += 1) green.step(FRAME, { x: k * 0.1, z: 0 });
  assert.ok(at(green, 6, 0) > 0.8, "green under her");
  const behind = [6, 4.5, 3, 1.5].map((x) => at(green, x, 0));
  for (let k = 1; k < behind.length; k += 1) assert.ok(behind[k]! < behind[k - 1]!, `fainter the longer ago she passed (${behind.map((v) => v.toFixed(2))})`);
  assert.equal(at(green, 6, 2), 0, "only at her feet");
  let last = total(green);
  let took = 0;
  for (; last > 0 && took < 10; took += FRAME) {
    green.step(FRAME, undefined);
    assert.ok(total(green) <= last, "once she stands it only fades");
    last = total(green);
  }
  assert.ok(FOOT_GREEN_SECONDS <= 3 && took <= FOOT_GREEN_SECONDS + 2 * FRAME, `all of it gone in ${took.toFixed(1)} s`);
});

test("2.22 it goes with her over the bigger map, past the edge of the ground drawn, and is sent to the GPU only while there is any", () => {
  const green = createFootGreen(GROUND_CELLS);
  for (let k = 0; k < 10; k += 1) green.step(FRAME, { x: GROUND_CELLS / 2 - 0.1, z: -70 });
  assert.ok(at(green, GROUND_CELLS / 2 - 0.1, -70) > 0.8);
  assert.ok(at(green, GROUND_CELLS / 2 + 0.2, -70) > 0.3, "whole across the seam");
  while (total(green) > 0) green.step(FRAME, undefined);
  green.step(FRAME, undefined);
  const { version } = green.texture;
  for (let k = 0; k < 10; k += 1) green.step(FRAME, undefined);
  assert.equal(green.texture.version, version, "standing, it costs nothing");
});

test("2.22 her walking green is only drawn: the ground's own field, and the meadow it is painted from, are as they were", () => {
  const meadow = createMeadow({ seed: 5 });
  meadow.ground.fill(0);
  const was = { ground: meadow.ground.slice(), grass: meadow.grass.slice() };
  const stage = buildMeadowStage();
  const paint = (): Uint8Array => {
    stage.paintGrass(meadow.grass, meadow.puddle, meadow.cracked, meadow.ground);
    return (stage.field.image.data as unknown as Uint8Array).slice();
  };
  const field = paint();
  for (let k = 0; k < 60; k += 1) stage.footGreen.step(FRAME, { x: k * 0.1, z: 0 });
  assert.deepEqual(paint(), field);
  assert.deepEqual({ ground: meadow.ground, grass: meadow.grass }, was);
  assert.equal(meadow.greened, 0, "nothing toward the rabbits");
});
