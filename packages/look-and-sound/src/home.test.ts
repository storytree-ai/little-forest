import { test } from "node:test";
import assert from "node:assert/strict";

import { DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, timeOfDay } from "@little-forest/meadow/day";

import { BED_AT, buildHome, touchesHome } from "./home.ts";
import { buildNightSky } from "./night-sky.ts";
import { DOOR_SIZE, MOMENTS } from "./spirit-puppet.ts";

const at = { x: 20, y: 26, floor: 0.4 };

test("2.4 it is drawn as far as it has grown: a bed, a roof over it, then walls with a door and a window", () => {
  const home = buildHome(48);
  home.update(undefined);
  assert.equal(home.group.visible, false, "no home yet");
  const seen = (grown: number) => {
    home.update({ ...at, grown }, 1);
    return [home.bed, home.roof, home.walls].map((part) => home.group.visible && part.visible);
  };
  assert.deepEqual(seen(0), [false, false, false]);
  assert.deepEqual(seen(0.5), [true, false, false]);
  assert.deepEqual(seen(1), [true, false, false]);
  assert.deepEqual(seen(1.5), [true, true, false]);
  assert.deepEqual(seen(2.5), [true, true, true]);
  assert.deepEqual(seen(3), [true, true, true]);
});

test("2.4 by day its door is shut and its window unlit; by night it glows, her shadow in it, and her own light drifts up", () => {
  const home = buildHome(48);
  const house = { ...at, grown: 3 };
  home.update(house, 1);
  assert.equal(home.sleeper.visible, false);
  assert.equal(home.motes.visible, false);
  assert.equal(home.door.scale.x, 1);
  const colour = () => (home.window.material as unknown as { color: { r: number; g: number; b: number } }).color;
  const byDay = colour().r - colour().b;
  home.update({ ...house, lit: 1, inside: 1 }, 2);
  assert.ok(home.sleeper.visible && home.motes.visible);
  assert.ok(colour().r - colour().b > byDay + 0.4, "warm");
  home.update({ ...house, open: 1 }, 3);
  assert.ok(home.door.scale.x < 0.3, "it opens");
  home.update({ ...at, grown: 1, lit: 1, covered: 1 }, 4);
  assert.ok(home.motes.visible, "from her bed too");
});

test("2.8 the leaf stands up out of the ground by her pillow, then bows till it is over the whole of her, and is not there otherwise", () => {
  const home = buildHome(48);
  const seen = (leaf: number) => {
    home.update({ ...at, grown: 1, lit: 1, covered: 1, leaf }, 3);
    home.leaf.geometry.computeBoundingBox();
    return home.leaf.geometry.boundingBox!;
  };
  seen(0);
  assert.equal(home.leaf.visible, false);
  const up = seen(0.4).clone();
  assert.ok(home.leaf.visible && up.max.y > 1.3, `it stands tall (${up.max.y})`);
  assert.ok(up.max.x < 0.4, "and not yet over her");
  const over = seen(1).clone();
  assert.ok(over.min.x < -0.6 && over.max.x > 0.6, `from her head to her feet (${over.min.x} to ${over.max.x})`);
  assert.ok(over.min.z < BED_AT - 0.3 && over.max.z > BED_AT + 0.3, "and from side to side");
  assert.ok(over.max.y < up.max.y, "it has come down to her");
  home.update({ ...at, grown: 1 }, 4);
  assert.equal(home.leaf.visible, false);
});

test("2.4 she is drawn before her home when she stands before it or lies in it, and as ever elsewhere", () => {
  const home = buildHome(48);
  assert.equal(home.covers(20.6, 26.6), undefined);
  home.update({ ...at, grown: 3 });
  assert.ok(home.covers(20.6, 26.6)! > 0.3);
  assert.equal(home.covers(19, 25), undefined, "behind it");
  assert.equal(home.covers(24, 30), undefined);
});

test("2.4 a tap anywhere on it as it is seen is a tap on it, up to its roof, and none beside it", () => {
  // What her finger touches is read on the ground behind: so far up the screen, and across it.
  const on = (grown: number, up: number, across: number) => touchesHome({ ...at, grown }, at.x + (across - up) * Math.SQRT1_2, at.y - (across + up) * Math.SQRT1_2);
  assert.ok(!on(0, 0, 0), "not before there is any");
  assert.ok(on(1, 0, 0) && on(1, 0.3, 0.8) && !on(1, 1.8, 0) && !on(1, 0, 2.2));
  assert.ok(on(3, 1.6, 0) && on(3, -0.6, 0.9) && !on(3, 3.2, 0) && !on(3, 0.5, 2.2) && !on(3, -2, 0));
});

test("2.4 her poses: she lies down in her bed from standing and gets up again, all of her seen; goes in at the door smaller; and grows her home with her arms lifting", () => {
  assert.ok(Math.abs(MOMENTS.climbs(0).lean) < 1e-6 && MOMENTS.climbs(1).lean < -1.2);
  assert.ok(Math.abs(MOMENTS.climbs(1).lean - MOMENTS.abed(0).lean) < 0.05, "and so she lies");
  assert.ok([0, 0.3, 1, 3].every((t) => MOMENTS.abed(t).shown === 1 && MOMENTS.abed(t).size === 1));
  assert.notDeepEqual(MOMENTS.abed(0.1), MOMENTS.abed(0.13), "she breathes");
  assert.deepEqual(MOMENTS.rises(0.3), MOMENTS.climbs(0.7));
  assert.ok(Math.abs(MOMENTS.enters(0).size - 1) < 1e-6 && MOMENTS.enters(0).shown === 1);
  assert.ok(Math.abs(MOMENTS.enters(1).size - DOOR_SIZE) < 1e-6 && MOMENTS.enters(1).shown === 0);
  assert.equal(MOMENTS.sleeps(0.5).shown, 0);
  assert.ok(MOMENTS.leaves(1).size === 1 && MOMENTS.leaves(1).shown === 1 && Math.cos(MOMENTS.leaves(0.5).spin) === 1);
  assert.ok(MOMENTS.stretches(0.5).upperL > 2 && MOMENTS.stretches(0.5).nod > 0.5, "she reaches high and tips her whole head back");
  const lifts = Array.from({ length: 60 }, (_, k) => MOMENTS.raises(k / 59).upperL);
  assert.ok(Math.max(...lifts) > 2 && Math.min(...lifts) < 0.7);
});

test("1.5 the moon and stars keep their size and their place in sight as an event brings the camera nearer", () => {
  const sky = buildNightSky();
  const night = timeOfDay((DAY_SECONDS + DUSK_SECONDS + NIGHT_SECONDS / 2) * 10);
  sky.update(0, night, 1, 0, { x: 3, z: 4 }, 1.6);
  assert.ok(Math.abs(sky.group.scale.x - 1 / 1.6) < 1e-9);
});
