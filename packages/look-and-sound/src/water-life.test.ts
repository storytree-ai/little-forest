import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Box3, Color, type InstancedMesh, Matrix4, Vector3 } from "three";

import { type Fish, SAD, SWIMMING } from "@little-forest/animals/fish";
import { COMING, type Heron, STANDING, STRIKES_AT, STRIKING, SWALLOWING } from "@little-forest/animals/herons";

import { type ArtRecord, loadArtKinds } from "./art-kinds.ts";
import { buildFish, FISH_JOINT } from "./fish.ts";
import { buildHerons, HERON_JOINTS, HERON_KIND } from "./herons.ts";
import { drawnScale } from "./meadow-plants.ts";
import { buildMeadowStage, towardCamera } from "./meadow-stage.ts";

// The fish and the heron as drawn (ADR-0040 D7).

function asset(id: string) {
  const folder = new URL(`../art/assets/${id}/`, import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
  return { record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
}
const kinds = await loadArtKinds(["fish", "frog", "heron"].map(asset));
const { ramp } = buildMeadowStage();
const matrixOf = (mesh: InstancedMesh): Matrix4 => {
  const matrix = new Matrix4();
  mesh.getMatrixAt(0, matrix);
  return matrix;
};
const boxOf = (mesh: InstancedMesh): Box3 => new Box3().setFromBufferAttribute(mesh.geometry.getAttribute("position").clone().applyMatrix4(matrixOf(mesh)) as never);
const partOf = (mesh: InstancedMesh, name: string): InstancedMesh => (mesh.userData.parts as Record<string, InstancedMesh>)[name]!;

const fish = (more: Partial<Fish>): Fish => ({ id: 1, state: SWIMMING, x: 20, y: 20, lastX: 20, lastY: 20, heading: 0, growth: 1, leap: 0, lastLeap: 0, sunk: 0, ...more });
const heron = (more: Partial<Heron>): Heron => ({ id: 1, state: STANDING, x: 20, y: 20, lastX: 20, lastY: 20, high: 0, lastHigh: 0, heading: 0, through: 0, lastThrough: 0, reach: 1, prey: undefined, ...more });

test("ADR-0045 D1 the fish and the heron are made of the parts that move, each turning where its asset says", () => {
  assert.deepEqual(asset("fish").record.joints!["default-tail"]!.at, FISH_JOINT.at);
  const { joints } = asset("heron").record;
  assert.deepEqual(Object.keys(joints!).sort(), Object.keys(HERON_JOINTS).sort());
  for (const [name, { at }] of Object.entries(HERON_JOINTS)) assert.deepEqual(joints![name]!.at, at, name);
});

test("ADR-0040 D7 a fish swims under the top of the water yet is seen through it, leaps out in an arc, and a fry is small", () => {
  const drawn = buildFish(kinds, ramp, 48, () => 0.5);
  const seen = (one: Fish): Box3 => {
    drawn.place([one], 1, 0);
    return boxOf(drawn.fish);
  };
  const swims = seen(fish({}));
  const shift = towardCamera().normalize();
  // Slid back along the camera's sight to where it is, most of it is under the water; as drawn, none of it is behind the water.
  const really = matrixOf(drawn.fish).elements[13]! - 0.17 * shift.y;
  assert.ok(really < 0.5 - 0.1, "under the water");
  assert.ok(swims.min.y >= 0.5 - 0.01, `drawn in front of it: ${swims.min.y}`);
  const leaps = seen(fish({ id: 2, leap: 0.5, lastLeap: 0.5 }));
  assert.ok(leaps.min.y > swims.min.y + 0.5, "out of the water");
  const small = seen(fish({ id: 3, growth: 0 }));
  assert.ok(small.max.x - small.min.x < 0.5 * (swims.max.x - swims.min.x));
  drawn.place([], 1, 0);
  assert.equal(drawn.fish.visible, false, "and with none, nothing is drawn");
});

test("ADR-0040 D7 a fish whose water is going shows it: its colours dull", () => {
  const drawn = buildFish(kinds, ramp, 48);
  const red = (state: Fish["state"]): number => {
    for (let second = 0; second < 4; second += 0.1) drawn.place([fish({ state })], 1, second);
    const colour = new Color();
    drawn.fish.getColorAt(0, colour);
    return colour.r + colour.g;
  };
  const well = red(SWIMMING);
  assert.ok(red(SAD) < 0.75 * well);
});

test("ADR-0040 D7 the heron stands with its feet on the bed where it is, and flies over the land with its wings beating", () => {
  const drawn = buildHerons(kinds, ramp, 48, () => 0.3, () => 0.5);
  drawn.place(heron({}), 1, 0);
  assert.ok(drawn.standing.visible && !drawn.flying.visible);
  const feet = boxOf(partOf(drawn.standing, "legl"));
  assert.ok(Math.abs(feet.min.y - 0.3) < 0.03, `${feet.min.y}`);
  assert.ok(Math.abs((feet.min.x + feet.max.x) / 2 + 4) < 0.15 && Math.abs((feet.min.z + feet.max.z) / 2 + 4) < 0.2, "under it");
  const wing = (seconds: number): number => {
    drawn.place(heron({ id: 2, state: COMING, high: 3, lastHigh: 3 }), 1, seconds);
    return boxOf(partOf(drawn.flying, "wingl")).max.y;
  };
  const beats = Array.from({ length: 10 }, (_, k) => wing(k / 10));
  assert.ok(Math.max(...beats) - Math.min(...beats) > 0.4, "beating");
  assert.ok(Math.min(...beats) > 3 && !drawn.standing.visible);
  drawn.place(undefined, 1, 0);
  assert.ok(!drawn.flying.visible && !drawn.standing.visible);
});

test("the heron's drawn scale is how much bigger than its asset the game draws it, standing and flying, which the style sheet gives", () => {
  const drawn = buildHerons(kinds, ramp, 48);
  const sheet = readFileSync(new URL("../art/style-sheet.md", import.meta.url), "utf8");
  for (const [state, mesh, more] of [["stand", drawn.standing, {}], ["fly", drawn.flying, { state: COMING, high: 3, lastHigh: 3 }]] as const) {
    drawn.place(heron(more), 1, 0);
    const { y } = new Vector3().setFromMatrixScale(matrixOf(mesh));
    assert.ok(Math.abs(drawnScale(HERON_KIND, state) - y) < 1e-6, `${state}: ${drawnScale(HERON_KIND, state)} of ${y}`);
    assert.ok(sheet.includes(`the heron ${Number(y.toFixed(3))} times`), `the heron ${y} times`);
  }
});

test("ADR-0040 D7 it strikes just where its prey is, feet still, and holds the catch in its bill till it swallows it", () => {
  const drawn = buildHerons(kinds, ramp, 48, () => 0.3, () => 0.5);
  // The middle of what is lowest of a leg: its foot.
  const feet = (): number => {
    const leg = partOf(drawn.standing, "legl");
    const corners = leg.geometry.getAttribute("position").clone().applyMatrix4(matrixOf(leg));
    const low = boxOf(leg).min.y + 0.08;
    const xs = Array.from({ length: corners.count }, (_, k) => k).filter((k) => corners.getY(k) < low).map((k) => corners.getX(k));
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  };
  drawn.place(heron({}), 1, 0);
  const stood = feet();
  for (const reach of [0.75, 1, 1.15]) {
    drawn.place(heron({ state: STRIKING, through: STRIKES_AT + 0.05, lastThrough: STRIKES_AT + 0.05, reach, prey: "fish" }), 1, 0);
    const neck = boxOf(partOf(drawn.standing, "neck"));
    assert.ok(Math.abs(neck.min.y - 0.5) < 0.12, `its bill at the water: ${neck.min.y}`);
    const caught = new Vector3().setFromMatrixPosition(matrixOf(drawn.fish));
    assert.ok(drawn.fish.visible && !drawn.frog.visible);
    assert.ok(Math.hypot(caught.x + 4 - reach, caught.z + 4) < 0.15, `at ${(caught.x + 4).toFixed(2)} for ${reach}`);
    assert.ok(Math.abs(feet() - stood) < 0.12, "its feet stay");
  }
  const held = (through: number): number => {
    drawn.place(heron({ state: SWALLOWING, through, lastThrough: through, prey: "frog" }), 1, 0);
    return drawn.frog.visible ? new Vector3().setFromMatrixPosition(matrixOf(drawn.frog)).y : -1;
  };
  assert.ok(held(0.2) > 1.2, "up in its bill, in plain sight");
  assert.equal(held(0.9), -1, "and swallowed");
});
