import { test } from "node:test";
import assert from "node:assert/strict";

import { createSpirit, PLANT_SECONDS } from "./spirit.ts";

function fly(spirit: ReturnType<typeof createSpirit>, seconds: number, fps = 60): void {
  for (let frame = 0; frame < Math.round(seconds * fps); frame += 1) spirit.step(1 / fps);
}

test("2.1 the spirit runs along the ground, easing in and out, to the tap and acts there once, on arrival", () => {
  const spirit = createSpirit(10, 10);
  let acted = 0;
  spirit.goTo(16, 13, () => (acted += 1));
  assert.ok(spirit.travelling);
  spirit.step(1 / 60);
  const first = Math.hypot(spirit.x - 10, spirit.y - 10);
  assert.ok(first > 0 && first < 0.05, `it eases out of rest (${first.toFixed(3)} cells in the first frame)`);
  assert.equal(acted, 0, "it does not act before it gets there");
  assert.equal("lift" in spirit, false, "a running shadow-girl, not a floating ghost: it has no height over the ground");
  fly(spirit, 3);
  assert.equal(spirit.travelling, false);
  assert.ok(Math.abs(spirit.x - 16) < 1e-9 && Math.abs(spirit.y - 13) < 1e-9, "it reaches the tap point");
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

test("ADR-0032 D3 sent to plant, the spirit plays its planting gesture where it lands, and only then the seed goes in", () => {
  assert.ok(PLANT_SECONDS >= 0.5 && PLANT_SECONDS <= 1.2, `a moment she can see, never a wait (${PLANT_SECONDS} s)`);
  const spirit = createSpirit(10, 10);
  let planted = 0;
  spirit.goTo(13, 12, () => (planted += 1), PLANT_SECONDS);
  assert.equal(spirit.planting, -1, "it runs there first");
  fly(spirit, 1.2);
  assert.equal(spirit.travelling, false, "it has arrived");
  assert.ok(Math.abs(spirit.x - 13) < 1e-9 && Math.abs(spirit.y - 12) < 1e-9);
  const progress: number[] = [];
  while (spirit.planting >= 0) {
    assert.equal(planted, 0, "no seed in while it is planting");
    progress.push(spirit.planting);
    spirit.step(1 / 60);
  }
  assert.ok(progress.length > 0 && progress.every((p, k) => p >= 0 && p <= 1 && (k === 0 || p > progress[k - 1]!)), "its gesture plays through, start to end");
  assert.equal(planted, 1, "then the seed goes in, once");
  fly(spirit, 1);
  assert.equal(planted, 1);

  spirit.goTo(15, 12, () => (planted += 1));
  fly(spirit, 1.5);
  assert.equal(spirit.planting, -1, "sent with no gesture, it acts as it lands");
  assert.equal(planted, 2);
});

test("ADR-0032 D3 a tap during the planting gesture drops it: the spirit runs to the new spot, and only that tap acts", () => {
  const spirit = createSpirit(10, 10);
  const acts: string[] = [];
  spirit.goTo(11, 10, () => acts.push("first"), PLANT_SECONDS);
  while (spirit.travelling) spirit.step(1 / 60);
  spirit.step(1 / 60);
  assert.ok(spirit.planting >= 0);
  spirit.goTo(14, 10, () => acts.push("second"), PLANT_SECONDS);
  assert.equal(spirit.planting, -1, "it leaves off planting");
  assert.ok(spirit.travelling);
  fly(spirit, 3);
  assert.deepEqual(acts, ["second"]);
});
