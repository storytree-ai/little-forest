import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";

import { createRabbits, DIGGING, DRINKING, GRAZING, HUNGRY, SHELTERING, SLEEPING } from "@little-forest/animals/rabbits";
import { createMeadow } from "@little-forest/meadow/meadow";

import { loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { RABBIT_JOINTS, RABBIT_PARTS, type RabbitPart } from "./rabbit-moves.ts";
import { buildRabbits } from "./rabbits.ts";

const folder = new URL("../art/assets/rabbit/", import.meta.url);
const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
const glb = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;

// One rabbit, as the game draws it from its asset, facing +x.
async function one() {
  const meadow = createMeadow({ seed: 1 });
  const rabbits = createRabbits(meadow);
  rabbits.crowdIn(24, 24);
  rabbits.heading[0] = 0;
  rabbits.home[0] = -1;
  rabbits.state[0] = GRAZING;
  const drawn = buildRabbits(await loadArtKinds([{ record, glb }]), buildMeadowStage().ramp, 48);
  const herd = () => (drawn.hungry.count === 1 ? drawn.hungry : drawn.grazing);
  const place = (seconds = 0, alpha = 1) => drawn.place(rabbits, alpha, seconds);
  // The turn of a part (or the body, ""), as drawn; and where a point of it, in the finished model's cells, is.
  const matrix = (part: RabbitPart | "") => {
    const mesh = part === "" ? herd() : (herd().userData.parts as Record<string, InstancedMesh>)[part]!;
    const m = new Matrix4();
    mesh.getMatrixAt(0, m);
    return m;
  };
  const point = (part: RabbitPart | "", x: number, y: number, z = 0) => new Vector3(x, y, z).applyMatrix4(matrix(part));
  // How far a part has turned from its rest on what it hangs on.
  const turned = (part: RabbitPart) => {
    const [body, own] = [new Quaternion().setFromRotationMatrix(rigid(matrix((RABBIT_JOINTS[part].on as RabbitPart | undefined) ?? ""))), new Quaternion().setFromRotationMatrix(rigid(matrix(part)))];
    return body.angleTo(own);
  };
  return { rabbits, drawn, place, matrix, point, turned };
}
const rigid = (m: Matrix4) => new Matrix4().extractRotation(m);
const NOSE = [0.35, 0.35] as const;
const EARTIP = [0.09, 0.78] as const;

test("ADR-0045 D1 the rabbit is made of the parts that move, each turning where its asset says", () => {
  assert.deepEqual([...record.parts!].sort(), [...RABBIT_PARTS].sort());
  for (const part of RABBIT_PARTS) {
    const { at, on } = RABBIT_JOINTS[part];
    assert.deepEqual({ at, on }, { at: record.joints![`default-${part}`]!.at, on: record.joints![`default-${part}`]!.on }, part);
  }
});

test("nibbling and lapping put its head down to the ground, on its neck, while its hind feet stay on the ground", async () => {
  const { rabbits, place, point, turned } = await one();
  place();
  const up = point("head", ...NOSE).y;
  for (const [state, column] of [[GRAZING, "munching"], [DRINKING, "drinking"]] as const) {
    rabbits.state[0] = state;
    rabbits.munching[0] = rabbits.drinking[0] = 0;
    rabbits[column][0] = 1;
    const heights: number[] = [];
    for (let k = 0; k < 12; k += 1) {
      place(10 + k * 0.05);
      heights.push(point("head", ...NOSE).y);
    }
    assert.ok(Math.max(...heights) < up * 0.55, `${column}: its nose is down (${Math.max(...heights)} from ${up})`);
    assert.ok(Math.min(...heights) > -0.03, `${column}: not in the ground (${Math.min(...heights)})`);
    assert.ok(Math.max(...heights) - Math.min(...heights) > 0.01, `${column}: and it moves there`);
    assert.ok(turned("head") > 0.3, "its head turns on its neck");
    assert.ok(Math.abs(point("hindl", -0.05, 0, -0.13).y) < 0.04, "its hind foot on the ground");
  }
});

test("a hop pushes off with the hind legs, reaches out with the front ones, and trails the ears", async () => {
  const { rabbits, place, point, turned } = await one();
  const at = (hop: number) => {
    rabbits.hop[0] = hop;
    place();
    const joint = (part: RabbitPart) => new Vector3().fromArray(RABBIT_JOINTS[part].at as number[]);
    const swing = (part: RabbitPart, foot: [number, number, number]) => point(part, ...foot).x - point("", ...(joint(part).toArray() as [number, number, number])).x;
    return { hind: swing("hindl", [-0.04, 0.02, -0.13]), fore: swing("forel", [0.16, 0.02, -0.07]), ear: turned("earl") };
  };
  const [still, off, top, land] = [at(0), at(0.25), at(0.5), at(0.75)];
  assert.ok(off.hind < still.hind - 0.08, "the hind legs push back as it leaves the ground");
  assert.ok(land.hind > off.hind + 0.1, "and come forward to land");
  assert.ok(land.fore > still.fore + 0.05, "the front legs reach out for the ground");
  assert.ok(top.ear > still.ear + 0.25, "its ears trail");
});

test("between ticks a hop glides, so it never jumps from height to height", async () => {
  const { rabbits, place, point } = await one();
  rabbits.lastX[0] = rabbits.x[0]! - 0.15;
  rabbits.hop[0] = 0.5;
  const heights = [0, 0.5, 1].map((alpha) => (place(0, alpha), point("", 0, 0).y));
  assert.ok(heights[0]! < heights[1]! && heights[1]! < heights[2]!, heights.join());
});

test("2.4 a hungry rabbit shows it in its body: head hung, ears drooped out to its sides, thin", async () => {
  const { rabbits, place, point, matrix } = await one();
  place();
  const well = { nose: point("head", ...NOSE).y, tip: point("earr", ...EARTIP, 0.12) };
  rabbits.state[0] = HUNGRY;
  place(10);
  assert.ok(point("head", ...NOSE).y < well.nose * 0.7, "its head hangs");
  const tip = point("earr", ...EARTIP, 0.12);
  assert.ok(tip.y < well.tip.y - 0.2, `its ears droop (${tip.y} from ${well.tip.y})`);
  assert.ok(new Vector3().setFromMatrixScale(matrix("")).z < 0.85, "thin");
});

test("digging, its front paws go by turns; napping, it lies low, ears back, and only breathes", async () => {
  const { rabbits, place, point, turned } = await one();
  place();
  const [back, tip] = [point("", -0.12, 0.38).y, point("earl", ...EARTIP).y];
  rabbits.state[0] = DIGGING;
  rabbits.digging[0] = 1;
  let apart = 0;
  for (let k = 0; k < 20; k += 1) {
    place(10 + k * 0.04);
    apart = Math.max(apart, Math.abs(point("forel", 0.16, 0.02).x - point("forer", 0.16, 0.02).x));
  }
  assert.ok(apart > 0.12, `(${apart})`);
  rabbits.digging[0] = 0;
  for (const state of [SLEEPING, SHELTERING]) {
    rabbits.state[0] = state;
    rabbits.tucked[0] = 1;
    place(20);
    assert.ok(point("", -0.12, 0.38).y < back - 0.05, "low");
    assert.ok(point("earl", ...EARTIP).y < tip - 0.2 && turned("earl") > 0.5, "its ears laid back");
  }
});

test("it passes smoothly from one thing to the next, never in a jump", async () => {
  const { rabbits, place, point } = await one();
  let seconds = 10;
  place(seconds);
  let last = point("head", ...NOSE);
  rabbits.munching[0] = 1;
  rabbits.heading[0] = 2;
  let most = 0;
  for (let k = 0; k < 60; k += 1) {
    place((seconds += 1 / 60));
    const now = point("head", ...NOSE);
    most = Math.max(most, now.distanceTo(last));
    last = now;
  }
  assert.ok(most < 0.15, `(${most} in a frame)`);
  assert.ok(last.y < 0.2, "and is there within a second");
});

test("ADR-0040 D8 a baby has a baby's own shape, a big head and short ears, and grows out of it", async () => {
  const { rabbits, place, matrix } = await one();
  const of = (grown: number) => {
    rabbits.grown[0] = grown;
    place();
    const [body, head, ear] = (["", "head", "earl"] as const).map((part) => new Vector3().setFromMatrixScale(matrix(part)).y);
    return { head: head! / body!, ear: ear! / head! };
  };
  const [baby, half, grown] = [of(0), of(0.5), of(1)];
  assert.ok(Math.abs(grown.head - 1) < 1e-3 && Math.abs(grown.ear - 1) < 1e-3);
  assert.ok(baby.head > 1.25 && baby.ear < 0.8, `${baby.head}, ${baby.ear}`);
  assert.ok(half.head < baby.head && half.head > grown.head, "little by little");
});

test("a rabbit going into its burrow is the whole rabbit, every part of it", async () => {
  const { drawn } = await one();
  const parts = Object.values(drawn.grazing.userData.parts as Record<string, InstancedMesh>);
  const corners = [drawn.grazing, ...parts].reduce((sum, mesh) => sum + mesh.geometry.getAttribute("position").count, 0);
  assert.equal(drawn.going.geometry.getAttribute("position").count, corners);
  assert.equal(Object.keys(drawn.hungry.userData.parts as object).length, RABBIT_PARTS.length, "and a hungry one too");
});
