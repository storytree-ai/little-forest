import { test } from "node:test";
import assert from "node:assert/strict";

import { HOVER, createSpirit } from "./spirit.ts";

function fly(spirit: ReturnType<typeof createSpirit>, seconds: number, fps = 60): number[] {
  const lifts: number[] = [];
  for (let frame = 0; frame < Math.round(seconds * fps); frame += 1) {
    spirit.step(1 / fps);
    lifts.push(spirit.lift);
  }
  return lifts;
}

test("2.1 the spirit floats in an eased, gentle arc to the tap and acts there once, on arrival", () => {
  const spirit = createSpirit(10, 10);
  let acted = 0;
  spirit.goTo(16, 13, () => (acted += 1));
  assert.ok(spirit.travelling);
  spirit.step(1 / 60);
  const first = Math.hypot(spirit.x - 10, spirit.y - 10);
  assert.ok(first > 0 && first < 0.05, `it eases out of rest (${first.toFixed(3)} cells in the first frame)`);
  assert.equal(acted, 0, "it does not act before it gets there");
  const lifts = fly(spirit, 3);
  assert.ok(Math.max(...lifts) > HOVER + 0.2, "it rises in an arc on the way");
  assert.equal(spirit.travelling, false);
  assert.ok(Math.abs(spirit.x - 16) < 1e-9 && Math.abs(spirit.y - 13) < 1e-9, "it reaches the tap point");
  assert.ok(Math.abs(spirit.lift - HOVER) < 1e-9, "and settles at its hover");
  assert.equal(acted, 1, "and acts there once");
  fly(spirit, 1);
  assert.equal(acted, 1);
});

test("2.2 a tap while the spirit travels retargets it from where it is, rather than queuing", () => {
  const spirit = createSpirit(10, 10);
  const acts: string[] = [];
  spirit.goTo(20, 10, () => acts.push("first"));
  fly(spirit, 0.3);
  const midway = { x: spirit.x, y: spirit.y };
  assert.ok(midway.x > 10 && midway.x < 20);
  spirit.goTo(10, 18, () => acts.push("second"));
  spirit.step(1 / 60);
  assert.ok(Math.hypot(spirit.x - midway.x, spirit.y - midway.y) < 0.1, "it turns from where it is, without a jump");
  fly(spirit, 4);
  assert.deepEqual(acts, ["second"], "only the latest tap acts; the one it was heading to is dropped");
  assert.ok(Math.abs(spirit.x - 10) < 1e-9 && Math.abs(spirit.y - 18) < 1e-9);
});
