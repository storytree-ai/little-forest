import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Color, Euler, InstancedMesh, Matrix4, MeshToonMaterial, Quaternion, Vector3 } from "three";

import { createBees, FORAGING, HUNGRY, LEAVING } from "@little-forest/animals/bees";
import { createMeadow } from "@little-forest/meadow/meadow";

import { loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { BEE_KIND, buildBees, FLY_HEIGHT, HUNGRY_HEIGHT, HUNGRY_TINT } from "./bees.ts";
import { buildMeadowStage } from "./meadow-stage.ts";

const ramp = () => (buildMeadowStage().ground.material as MeshToonMaterial).gradientMap!;

function placed(mesh: InstancedMesh, index: number): { position: Vector3; turn: Euler } {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  const position = new Vector3();
  const rotation = new Quaternion();
  matrix.decompose(position, rotation, new Vector3());
  return { position, turn: new Euler().setFromQuaternion(rotation, "YZX") };
}

// A meadow with three bees in it, set by hand: one foraging toward +y, one hungry, one on its way out.
function threeBees() {
  const meadow = createMeadow({ seed: 1 });
  const bees = createBees(meadow);
  for (let flower = 0; flower < 12; flower += 1) meadow.flowerGrowth[meadow.plant(20 + (flower % 4) * 2, 20 + Math.floor(flower / 4) * 2)] = 1;
  for (let tick = 0; tick < 3000 && bees.count < 3; tick += 1) {
    meadow.tick();
    bees.tick();
  }
  assert.equal(bees.count, 3);
  const at: [number, number, number][] = [
    [22, 22, FORAGING],
    [25, 24, HUNGRY],
    [19.5, 23, LEAVING],
  ];
  at.forEach(([x, y, state], bee) => {
    bees.x[bee] = x;
    bees.lastX[bee] = x;
    bees.y[bee] = y;
    bees.lastY[bee] = y - 0.5;
    bees.state[bee] = state;
  });
  bees.heading[0] = Math.PI / 2;
  return { meadow, bees };
}

test("2.3 bees draw hovering over the flowers where the animal arrays put them, one instanced mesh per state", async () => {
  const { bees } = threeBees();
  const drawn = buildBees(await loadArtKinds([]), ramp(), 48);
  drawn.place(bees, 1, 0);
  const meshes = drawn.group.children.filter((child): child is InstancedMesh => child instanceof InstancedMesh);
  assert.ok(meshes.includes(drawn.flying) && meshes.includes(drawn.hungry), "a mesh for bees flying well and one for hungry bees");
  assert.equal(drawn.flying.count, 1);
  assert.equal(drawn.hungry.count, 2, "a bee leaving still shows its hunger");
  assert.equal(drawn.shadows.count, 3, "a shadow under every bee, so she sees where it flies");

  const flying = placed(drawn.flying, 0);
  assert.ok(Math.abs(flying.position.x - (22 - 24)) < 0.01 && Math.abs(flying.position.z - (22 - 24)) < 0.01, "where the bee is");
  assert.ok(Math.abs(flying.position.y - FLY_HEIGHT) < 0.1, "hovering over the flowers");
  assert.ok(FLY_HEIGHT > 0.8, "above a bloom's head");
  // Its +X (its face) turned to its heading: +y in the meadow is +z in the world.
  const face = new Vector3(1, 0, 0).applyEuler(flying.turn);
  assert.ok(face.z > 0.95, `it faces the way it flies (${face.toArray()})`);

  // Halfway between ticks, it is drawn halfway along its way.
  drawn.place(bees, 0.5, 0);
  assert.ok(Math.abs(placed(drawn.flying, 0).position.z - (21.75 - 24)) < 0.01, "drawn between ticks, so it glides");
});

test("2.3 a hungry bee shows it: low, nose drooping, its colours dulled", async () => {
  const { bees } = threeBees();
  const drawn = buildBees(await loadArtKinds([]), ramp(), 48);
  drawn.place(bees, 1, 0);
  const hungry = placed(drawn.hungry, 0);
  assert.ok(Math.abs(hungry.position.x - (25 - 24)) < 0.01 && Math.abs(hungry.position.z - (24 - 24)) < 0.01, "where the hungry bee is");
  assert.ok(Math.abs(hungry.position.y - HUNGRY_HEIGHT) < 0.1 && HUNGRY_HEIGHT < FLY_HEIGHT / 2, "flying low");
  const nose = new Vector3(1, 0, 0).applyEuler(hungry.turn);
  assert.ok(nose.y < -0.2, `its nose droops (${nose.toArray()})`);
  const tint = new Color();
  drawn.hungry.getColorAt(0, tint);
  assert.equal(tint.getHex(), HUNGRY_TINT.getHex(), "dulled");
  assert.ok(HUNGRY_TINT.getHSL({ h: 0, s: 0, l: 0 }).s < 0.35, "a grey, sad tint");
});

test("2.3 bees draw through the art seam: the accepted bee asset in both states", async () => {
  const folder = new URL("../art/assets/bee/", import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
  const kinds = await loadArtKinds([{ record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
  assert.equal(record.kind, BEE_KIND);
  const drawn = buildBees(kinds, ramp(), 48);
  assert.equal(drawn.flying.userData.fromAsset, true);
  assert.equal(drawn.hungry.geometry, drawn.flying.geometry, "a hungry bee is the same bee, posed and tinted");
  assert.ok(drawn.flying.userData.parts.wings && drawn.hungry.userData.parts.wings, "with its wings, well or hungry");
});

// Mick, 2026-12-16: "the bee is too large." Drawn as the game draws it (its geometry under its instance scale), a bee
// is a little thing beside a bloom (0.4 cells tall) and a rabbit (0.75 long): under a fifth of a cell long.
test("a bee is drawn small: under a fifth of a cell long, the accepted asset and the code-drawn one alike", async () => {
  const folder = new URL("../art/assets/bee/", import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
  const asset = await loadArtKinds([{ record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
  for (const kinds of [asset, await loadArtKinds([])]) {
    const { bees } = threeBees();
    const drawn = buildBees(kinds, ramp(), 48);
    drawn.place(bees, 1, 0);
    const matrix = new Matrix4();
    drawn.flying.getMatrixAt(0, matrix);
    const size = new Vector3();
    matrix.decompose(new Vector3(), new Quaternion(), size);
    drawn.flying.geometry.computeBoundingBox();
    const box = drawn.flying.geometry.boundingBox!;
    const length = (box.max.x - box.min.x) * size.x;
    assert.ok(length < 0.2, `drawn ${length.toFixed(3)} cells long${drawn.flying.userData.fromAsset ? " (the asset)" : " (drawn in code)"}`);
    assert.ok(length > 0.12, `still big enough to find (${length.toFixed(3)} cells)`);
  }
});
