import { test } from "node:test";
import assert from "node:assert/strict";

import { Vector3 } from "three";

import { towardCamera } from "./meadow-stage.ts";
import { POP_SECONDS, popped, THOUGHT_TURN } from "./thoughts.ts";

test("a thought pops up: from nothing, a little past its size, and settles at it", () => {
  assert.equal(popped(0), 0);
  const sizes = Array.from({ length: 61 }, (_, k) => popped((k / 60) * POP_SECONDS));
  const most = Math.max(...sizes);
  assert.ok(most > 1.05 && most < 1.3, `it goes a little past its size (${most})`);
  assert.ok(sizes.indexOf(most) < 40, "and has time to settle");
  assert.ok(Math.abs(popped(POP_SECONDS) - 1) < 1e-6);
  assert.equal(popped(100), 1);
  assert.ok(sizes.every((size, k) => k === 0 || Math.abs(size - sizes[k - 1]!) < 0.12), "with no jump");
  assert.ok(POP_SECONDS <= 0.8, "it is over soon");
});

test("the bubble's front, its +x, is turned the camera's way", () => {
  const front = new Vector3(1, 0, 0).applyQuaternion(THOUGHT_TURN);
  const toward = towardCamera().setY(0).normalize();
  assert.ok(front.distanceTo(toward) < 1e-6);
});
