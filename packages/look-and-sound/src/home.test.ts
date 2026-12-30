import { test } from "node:test";
import assert from "node:assert/strict";

import { DAY_SECONDS, DUSK_SECONDS, timeOfDay } from "@little-forest/meadow/day";

import { buildHome } from "./home.ts";
import { buildNightSky } from "./night-sky.ts";
import { footprint, sceneryPieces, type SceneryPiece, steppedAside } from "./scenery.ts";
import { DOOR_SIZE, MOMENTS } from "./spirit-puppet.ts";

const at = { x: 20, y: 26, floor: 0.4 };

test("ADR-0048 D4 the door is there by day, shut, its window unlit and nobody in it; by night it glows, her shadow in it", () => {
  const home = buildHome(48);
  home.update(undefined);
  assert.equal(home.group.visible, false, "no home yet");
  home.update(at, 1);
  assert.ok(home.group.visible && home.door.visible);
  assert.equal(home.sleeper.visible, false);
  assert.equal(home.door.scale.x, 1);
  const colour = () => (home.window.material as unknown as { color: { r: number; g: number; b: number } }).color;
  const byDay = colour().r - colour().b;
  home.update(at, 2, 1, 0, 1, 1);
  assert.ok(home.sleeper.visible);
  assert.ok(colour().r - colour().b > byDay + 0.4, "warm");
  home.update(at, 3, 1, 1);
  assert.ok(home.door.scale.x < 0.3, "it opens");
});

test("ADR-0048 D4 she is drawn before her door when she stands before it, and as ever elsewhere", () => {
  const home = buildHome(48);
  assert.equal(home.covers(20.6, 26.6), undefined);
  home.update(at);
  assert.ok(home.covers(20.6, 26.6)! > 1);
  assert.equal(home.covers(19.4, 25.4), undefined, "behind the tree");
  assert.equal(home.covers(24, 30), undefined);
});

test("ADR-0048 D4 what would hide her door steps aside, no further than it must, and nothing is lost", () => {
  const pieces = sceneryPieces(48);
  for (const home of pieces.filter(({ kind }) => kind === "pine")) {
    const moved = pieces.map((piece) => steppedAside(piece, home));
    assert.equal(moved[pieces.indexOf(home)], home, "the tree itself stays");
    const down = ({ x, y }: SceneryPiece): number => (x - home.x + y - home.y) * Math.SQRT1_2;
    const across = ({ x, y }: SceneryPiece): number => (x - home.x - y + home.y) * Math.SQRT1_2;
    moved.forEach((piece, k) => {
      assert.ok(Math.hypot(piece.x - pieces[k]!.x, piece.y - pieces[k]!.y) < 1.2);
      if (piece.kind === "pine" && down(piece) > 0.05 && down(piece) < 2.6) assert.ok(Math.abs(across(piece)) > 0.75, "clear of the door");
    });
  }
  const [home, hides] = [{ x: 0, y: 0 }, { kind: "pine", id: "pine-01", x: 1, y: 0.8, scale: 1 } as const];
  assert.ok(footprint(hides).solid);
  const [half, whole] = [steppedAside(hides, home, 0.5), steppedAside(hides, home)];
  assert.ok(half.x > hides.x && whole.x > half.x, "little by little");
});

test("ADR-0048 D4 her poses: her back to us as she touches the tree, small as the door inside it, unseen asleep, then a stretch", () => {
  assert.ok(Math.cos(MOMENTS.touches(0.6).spin) < -0.99 && MOMENTS.touches(0.5).glow > 0.9);
  assert.ok(Math.abs(MOMENTS.enters(0).size - 1) < 1e-6 && MOMENTS.enters(0).shown === 1);
  assert.ok(Math.abs(MOMENTS.enters(1).size - DOOR_SIZE) < 1e-6 && MOMENTS.enters(1).shown === 0);
  assert.equal(MOMENTS.sleeps(0.5).shown, 0);
  assert.ok(MOMENTS.leaves(1).size === 1 && MOMENTS.leaves(1).shown === 1 && Math.cos(MOMENTS.leaves(0.5).spin) === 1);
  assert.ok(MOMENTS.stretches(0.5).upperL > 2 && MOMENTS.stretches(0.5).nod > 0.5, "she reaches high and tips her whole head back");
});

test("1.5 the moon and stars keep their size and their place in sight as an event brings the camera nearer", () => {
  const sky = buildNightSky();
  const night = timeOfDay((DAY_SECONDS + DUSK_SECONDS + 5) * 10);
  sky.update(0, night, 1, 0, { x: 3, z: 4 }, 1.6);
  assert.ok(Math.abs(sky.group.scale.x - 1 / 1.6) < 1e-9);
});
