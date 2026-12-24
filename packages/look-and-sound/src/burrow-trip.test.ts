import { test } from "node:test";
import assert from "node:assert/strict";

import { Matrix4, Vector3 } from "three";

import { createRabbits, GRAZING, RESTING, SLEEPING } from "@little-forest/animals/rabbits";
import { createMeadow } from "@little-forest/meadow/meadow";

import { loadArtKinds } from "./art-kinds.ts";
import { BANK_REACH, GOING_REACH, MOUTH_X, OUT_REACH, roundToMouth } from "./burrow-trip.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { BABY_SIZE, buildRabbits } from "./rabbits.ts";

const BURROW = { x: 22, y: 22 };
// The land falls toward +x, so the burrow's mouth faces that way.
const ground = (x: number) => 0.3 * (40 - x);

async function atHome() {
  const meadow = createMeadow({ seed: 1 });
  meadow.dig(BURROW.x, BURROW.y);
  const rabbits = createRabbits(meadow);
  rabbits.crowdIn(BURROW.x, BURROW.y);
  rabbits.home[0] = 0;
  rabbits.state[0] = SLEEPING;
  const drawn = buildRabbits(await loadArtKinds([]), buildMeadowStage().ramp, 48, undefined, ground);
  let seconds = 0;
  // Where the one rabbit is drawn: from the burrow's middle, out of its mouth (x) and across it (z); and its nose's way.
  const place = (alpha = 1) => {
    drawn.place(rabbits, alpha, (seconds += 1), meadow.burrows);
    const mesh = drawn.going.count === 1 ? drawn.going : drawn.grazing;
    assert.equal(drawn.going.count + drawn.grazing.count, 1);
    const matrix = new Matrix4();
    mesh.getMatrixAt(0, matrix);
    const at = new Vector3().setFromMatrixPosition(matrix);
    return { x: at.x - (BURROW.x - 24), z: at.z - (BURROW.y - 24), y: at.y, nose: new Vector3(1, 0, 0).transformDirection(matrix) };
  };
  const stand = (x: number, y: number, heading: number) => {
    rabbits.x[0] = rabbits.lastX[0] = BURROW.x + x;
    rabbits.y[0] = rabbits.lastY[0] = BURROW.y + y;
    rabbits.heading[0] = heading;
  };
  const down = (last: number, under: number) => {
    rabbits.lastUnder[0] = last;
    rabbits.under[0] = under;
  };
  return { rabbits, drawn, place, stand, down };
}

test("2.4 a rabbit going home from any side goes round its burrow's bank to the mouth, never over it, and faces in", async () => {
  for (let side = 0; side < 16; side += 1) {
    const { place, stand } = await atHome();
    const from = (side / 16) * Math.PI * 2;
    let last: { x: number; z: number } | undefined;
    for (let away = 2.5; away >= 0; away = away < 0.05 && away > 0 ? 0 : away - 0.05) {
      stand(Math.cos(from) * away, Math.sin(from) * away, from + Math.PI);
      const at = place();
      assert.ok(Math.hypot(at.x, at.z) > BANK_REACH, `clear of the bank (${at.x.toFixed(2)}, ${at.z.toFixed(2)}), from ${side}/16 at ${away.toFixed(2)}`);
      if (last) assert.ok(Math.hypot(at.x - last.x, at.z - last.z) < 0.25, `it never jumps (${side}/16 at ${away.toFixed(2)})`);
      last = at;
    }
    const door = place();
    assert.ok(door.x > MOUTH_X && Math.abs(door.z) < 0.01, `it stands before the mouth (${door.x}, ${door.z})`);
    assert.ok(door.nose.x < -0.9, "facing in");
  }
});

test("2.4 it goes in at the mouth nose first, and comes out nose first, gliding between ticks", async () => {
  const { rabbits, drawn, place, stand, down } = await atHome();
  stand(0, 0, 0.3);
  const door = place();
  let last = door.x;
  for (const under of [0.25, 0.5, 0.75, 0.95]) {
    down(under - 0.1, under);
    const at = place();
    assert.equal(drawn.going.count, 1);
    assert.ok(at.x <= last && at.nose.x < -0.9 && Math.abs(at.z) < 0.01, `straight in, nose first, at ${under}`);
    last = at.x;
  }
  assert.ok(last < MOUTH_X - 0.1, "in past the mouth");
  down(0.5, 0.6);
  const [before, between, after] = [place(0).x, place(0.5).x, place(1).x];
  assert.ok(before > between && between > after, "between ticks, part way");
  down(1, 1);
  drawn.place(rabbits, 1, 0, []);
  assert.equal(drawn.going.count + drawn.grazing.count + drawn.shadows.count, 0, "down it, nothing of it drawn");

  down(0.6, 0.5);
  assert.ok(place().nose.x > 0.9, "coming out, nose first");
  // Up, and not yet off: it does not turn back to face the hole.
  down(0, 0);
  rabbits.state[0] = GRAZING;
  const up = place();
  assert.ok(up.nose.x > 0.9 && Math.abs(up.x - door.x) < 0.01, "out before the mouth, facing out");
});

test("2.4 no part of a rabbit in its burrow shows past the mouth: each point beyond it is drawn at it, ducked under its arch", async () => {
  const { rabbits, drawn, place, stand, down } = await atHome();
  stand(0, 0, 0);
  for (const grown of [0, 1]) {
    for (const outward of [false, true]) {
      for (const under of [0.3, 0.5, 0.7, 0.9, 0.99]) {
        rabbits.grown[0] = grown;
        down(outward ? Math.min(1, under + 0.1) : under - 0.1, under);
        place();
        const matrix = new Matrix4();
        drawn.going.getMatrixAt(0, matrix);
        const size = new Vector3().setFromMatrixScale(matrix);
        const [way, reach, lean] = [0, 1, 2].map((k) => drawn.going.geometry.getAttribute("trip").array[k]!);
        const middle = under >= 0.99 ? 1 : 0;
        // The furthest in a point at the rabbit's feet is drawn, along its length: at the mouth, never beyond.
        assert.equal(way, outward ? -1 : 1);
        assert.ok(lean! > 0 && size.x > 0);
        const burrow = new Matrix4();
        drawn.burrows.getMatrixAt(0, burrow);
        const deepest = new Vector3(way! * reach!, 0, 0).applyMatrix4(matrix).applyMatrix4(burrow.invert());
        assert.ok(Math.abs(deepest.x - MOUTH_X) < 0.05, `kept at the mouth (${deepest.x.toFixed(3)}) at ${under}`);
        // All but gone, even its tail is in past the mouth: nothing blinks out of sight.
        if (middle) assert.ok(reach! < -0.36, `all of it in (${reach})`);
      }
    }
  }
});

test("a baby comes out of the same mouth, standing nearer it", async () => {
  const { rabbits, place, stand } = await atHome();
  stand(0, 0, 0);
  const grown = place().x;
  rabbits.grown[0] = 0;
  const baby = place().x;
  assert.ok(baby < grown && baby > BANK_REACH && BABY_SIZE < 1, `(${baby} against ${grown})`);
});

test("past the burrow's reach a rabbit is drawn just where it is, so one grazing is at its grass", async () => {
  const { rabbits, place, stand } = await atHome();
  rabbits.state[0] = GRAZING;
  stand(-OUT_REACH, 0, 0);
  const at = place();
  assert.ok(Math.abs(at.x + OUT_REACH) < 1e-3 && Math.abs(at.z) < 1e-3);
  assert.ok(OUT_REACH <= 1.2 && GOING_REACH > OUT_REACH);
  // One resting in the open, with no home, stays put too.
  rabbits.state[0] = RESTING;
  rabbits.home[0] = -1;
  stand(0.3, 0.2, 0);
  const open = place();
  assert.ok(Math.abs(open.x - 0.3) < 1e-3 && Math.abs(open.z - 0.2) < 1e-3);
});

test("a way that crosses straight behind the burrow keeps going round the same side", () => {
  const behind = Math.PI;
  const before = roundToMouth(0.8, behind - 0.05, 0.7, GOING_REACH);
  const after = roundToMouth(0.8, behind + 0.05, 0.7, GOING_REACH);
  assert.ok(Math.hypot(before.x - after.x, before.z - after.z) < 0.2);
});

test("one that came home round the bank goes straight off from the mouth, never a lap round its burrow", async () => {
  for (const side of [-1, 1]) {
    const { rabbits, place, stand } = await atHome();
    for (let away = 2; away > 0.01; away -= 0.05) {
      stand(-away, side * 0.1 * away, Math.atan2(-side * 0.1, 1));
      place();
    }
    // At the burrow's middle, but for the rounding the meadow's own numbers leave.
    stand(-1e-4, side * 1e-5, 0);
    place();
    rabbits.state[0] = GRAZING;
    for (let away = 0.05; away < 1.5; away += 0.05) {
      stand(away * Math.cos(0.5), -side * away * Math.sin(0.5), -side * 0.5);
      const at = place();
      assert.ok(at.x > 0.5, `before the mouth all the way (${at.x.toFixed(2)}, ${at.z.toFixed(2)})`);
    }
  }
});
