import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Box3, type BufferAttribute, Color, Euler, InstancedMesh, Matrix4, MeshLambertMaterial, Quaternion, Vector3 } from "three";

import { BEE, BUTTERFLY, createBees, FORAGING, HUNGRY, LEAVING, SETTLED } from "@little-forest/animals/bees";
import { createMeadow, FLOWER } from "@little-forest/meadow/meadow";

import { loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { BEE_JOINTED } from "./bee-moves.ts";
import { BUTTERFLY_JOINTED } from "./butterfly-moves.ts";
import { BEE_KIND, buildBees, BUTTERFLY_HEIGHT, BUTTERFLY_KIND, FLY_HEIGHT, GUEST_FLIES, HUNGRY_HEIGHT, HUNGRY_TINT } from "./bees.ts";
import { buildMeadowStage } from "./meadow-stage.ts";

const ramp = () => buildMeadowStage().ramp;

function placed(mesh: InstancedMesh, index: number): { position: Vector3; turn: Euler } {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  const position = new Vector3();
  const rotation = new Quaternion();
  matrix.decompose(position, rotation, new Vector3());
  return { position, turn: new Euler().setFromQuaternion(rotation, "YZX") };
}

// A meadow with three bees in it, set by hand: one foraging toward +y, one hungry, one on its way out; all bees, or
// butterflies if asked.
function threeBees(kind: typeof BEE | typeof BUTTERFLY = BEE) {
  const meadow = createMeadow({ seed: 1 });
  const bees = createBees(meadow);
  for (let flower = 0; flower < 12; flower += 1) meadow.flowerGrowth[meadow.plant(20 + (flower % 4) * 2, 20 + Math.floor(flower / 4) * 2, FLOWER)] = 1;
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
  bees.kind.fill(kind);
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

test("a kind with none of it there is left out of the drawing, its parts and all, and comes back with the first", async () => {
  const drawn = buildBees(await loadArtKinds([]), ramp(), 48);
  const seen = () => [drawn.flying, drawn.hungry, drawn.butterflies, drawn.hungryButterflies].map((mesh) => mesh.visible);
  drawn.place(threeBees().bees, 1, 0);
  assert.deepEqual(seen(), [true, true, false, false]);
  drawn.place(threeBees(BUTTERFLY).bees, 1, 0);
  assert.deepEqual(seen(), [false, false, true, true]);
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
  for (const part of BEE_JOINTED) assert.ok(drawn.flying.userData.parts[part] && drawn.hungry.userData.parts[part], `with its ${part}, well or hungry`);

  // Each wing turns at its shoulder, the two alike; the body keeps still under them.
  const { bees } = threeBees();
  const [left, right]: [number[], number[]] = [[], []];
  for (let frame = 0; frame < 12; frame += 1) {
    drawn.place(bees, 1, frame / 60);
    const body = new Matrix4();
    drawn.flying.getMatrixAt(0, body);
    body.invert();
    for (const [name, z, ys] of [["wingl", -0.09, left], ["wingr", 0.09, right]] as const) {
      const at = new Matrix4();
      (drawn.flying.userData.parts[name] as InstancedMesh).getMatrixAt(0, at);
      ys.push(new Vector3(0, 0.12, z).applyMatrix4(at.premultiply(body)).y);
    }
  }
  assert.ok(Math.max(...left) - Math.min(...left) > 0.06, `the wing's tip goes up and down (${left.map((y) => y.toFixed(3))})`);
  left.forEach((y, frame) => assert.ok(Math.abs(y - right[frame]!) < 1e-4, "both wings together"));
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
    const box = new Box3();
    for (const mesh of [drawn.flying, ...Object.values(drawn.flying.userData.parts as Record<string, InstancedMesh>)]) {
      mesh.geometry.computeBoundingBox();
      box.union(mesh.geometry.boundingBox!);
    }
    const length = (box.max.x - box.min.x) * size.x;
    assert.ok(length < 0.2, `drawn ${length.toFixed(3)} cells long${drawn.flying.userData.fromAsset ? " (the asset)" : " (drawn in code)"}`);
    assert.ok(length > 0.12, `still big enough to find (${length.toFixed(3)} cells)`);
  }
});

// Mick (voice.note_a9ce9328cb56): "maybe it's bees and butterflies"; "it almost feels like they're almost a background
// thing that looks nice".
test("2.3 butterflies are drawn as butterflies, where the arrays put them, drifting a little higher than the bees; low when hungry", async () => {
  const { bees } = threeBees(BUTTERFLY);
  const drawn = buildBees(await loadArtKinds([]), ramp(), 48);
  for (const seconds of [0, 0.4, 1.1]) {
    drawn.place(bees, 1, seconds);
    assert.equal(drawn.flying.count + drawn.hungry.count, 0, "no bee is drawn for a butterfly");
    assert.equal(drawn.butterflies.count, 1);
    assert.equal(drawn.hungryButterflies.count, 2, "a butterfly leaving still shows its hunger");
    assert.equal(drawn.shadows.count, 3);
    const flying = placed(drawn.butterflies, 0).position;
    assert.ok(Math.hypot(flying.x - (22 - 24), flying.z - (22 - 24)) < 0.15, "about where the butterfly is");
    assert.ok(Math.abs(flying.y - BUTTERFLY_HEIGHT) < 0.2 && BUTTERFLY_HEIGHT > FLY_HEIGHT, "over the flowers, a little above the bees");
    assert.ok(Math.abs(placed(drawn.hungryButterflies, 0).position.y - HUNGRY_HEIGHT) < 0.1, "a hungry one low");
  }
});

test("2.3 the butterfly asset folds its wings at its body, which is never squeezed, well or hungry", async () => {
  const folder = new URL("../art/assets/butterfly/", import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
  const kinds = await loadArtKinds([{ record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
  assert.equal(record.kind, BUTTERFLY_KIND);
  const drawn = buildBees(kinds, ramp(), 48);
  assert.equal(drawn.butterflies.userData.fromAsset, true);
  // A hungry one is the same butterfly, its own colours greyed: a grey tint alone leaves blue wings a vivid navy.
  const most = (mesh: InstancedMesh, tint: Color) => {
    const colours = mesh.geometry.getAttribute("color");
    return Math.max(...Array.from({ length: colours.count }, (_, k) => new Color().fromBufferAttribute(colours as BufferAttribute, k).multiply(tint).getHSL({ h: 0, s: 0, l: 0 }).s));
  };
  for (const name of ["forel", "hindr"]) {
    const [well, hungry] = [drawn.butterflies, drawn.hungryButterflies].map((mesh) => mesh.userData.parts[name] as InstancedMesh);
    assert.deepEqual(hungry!.geometry.getAttribute("position").array, well!.geometry.getAttribute("position").array, "the same wing");
    assert.ok(most(well!, new Color("#ffffff")) > 0.5 && most(hungry!, HUNGRY_TINT) < 0.35, `greyed (${most(hungry!, HUNGRY_TINT).toFixed(2)} at its most vivid)`);
  }
  for (const part of BUTTERFLY_JOINTED) assert.ok(drawn.butterflies.userData.parts[part] && drawn.hungryButterflies.userData.parts[part], `with its ${part}, well or hungry`);

  const { bees } = threeBees(BUTTERFLY);
  for (const [mesh, least] of [[drawn.butterflies, 0.12], [drawn.hungryButterflies, 0.03]] as const) {
    const [left, right]: [number[], number[]] = [[], []];
    for (let frame = 0; frame < 60; frame += 1) {
      drawn.place(bees, 1, frame / 60);
      const body = new Matrix4();
      mesh.getMatrixAt(0, body);
      const size = new Vector3();
      body.decompose(new Vector3(), new Quaternion(), size);
      assert.ok(size.distanceTo(new Vector3(1, 1, 1)) < 1e-4, "its body keeps its size");
      body.invert();
      for (const [name, z, ys] of [["forel", -0.16, left], ["forer", 0.16, right]] as const) {
        const at = new Matrix4();
        (mesh.userData.parts[name] as InstancedMesh).getMatrixAt(0, at);
        ys.push(new Vector3(0.04, 0.05, z).applyMatrix4(at.premultiply(body)).y);
      }
    }
    assert.ok(Math.max(...left) - Math.min(...left) > least, `its wingtip rises and falls (${Math.min(...left).toFixed(3)} to ${Math.max(...left).toFixed(3)})`);
    left.forEach((y, frame) => assert.ok(Math.abs(y - right[frame]!) < 1e-4, "both sides together"));
  }
});

test("bees and butterflies sit in the scene's light: the smooth light the scenery and rabbits take, with a faint shadow, not a bright banded sprite", async () => {
  const folder = new URL("../art/assets/bee/", import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
  const asset = await loadArtKinds([{ record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
  for (const kinds of [asset, await loadArtKinds([])]) {
    const drawn = buildBees(kinds, ramp(), 48);
    for (const mesh of [drawn.flying, drawn.hungry, drawn.butterflies, drawn.hungryButterflies]) assert.ok(mesh.material instanceof MeshLambertMaterial, "in the smooth light");
    const shadow = drawn.shadows.material as MeshLambertMaterial;
    assert.ok(shadow.opacity <= 0.18, `a faint shadow (${shadow.opacity})`);
  }
});

test("ADR-0047 D2 a butterfly called to her hand flies there smoothly, sits on it, and flies back when it is called no more", async () => {
  const { bees } = threeBees(BUTTERFLY);
  const drawn = buildBees(await loadArtKinds([]), ramp(), 48);
  const hand = new Vector3(-4, 0.5, -3.5);
  const at = (): Vector3 => placed(drawn.butterflies, 0).position;
  let now = 0;
  const flies = (seconds: number, guest?: number): number => {
    let fastest = 0;
    for (let k = 0; k < seconds * 60; k += 1) {
      const was = at();
      now += 1 / 60;
      drawn.place(bees, 1, now, guest, hand);
      fastest = Math.max(fastest, at().distanceTo(was));
    }
    return fastest;
  };
  drawn.place(bees, 1, 0);
  const home = at();
  assert.ok(flies(GUEST_FLIES + 0.2, bees.id[0]) < 0.06, "never a jump");
  assert.ok(at().distanceTo(hand) < 0.12, "on her hand");
  assert.deepEqual([bees.x[0], bees.y[0]], [22, 22], "the bees themselves are left as they are");
  assert.ok(flies(GUEST_FLIES + 0.5) < 0.06);
  assert.ok(at().distanceTo(home) < 0.2, "and back at its flower");
  assert.equal(drawn.hungryButterflies.count, 2, "the others go on as they were");
});

test("2.23 a bee settled on her flies down onto her hair, sits there with its wings all but still, goes with her head, and flies off again", async () => {
  const { bees } = threeBees();
  const drawn = buildBees(await loadArtKinds([]), ramp(), 48);
  const hair = new Vector3(-2.6, 0.9, -2.4);
  const hand = new Vector3(-4, 0.5, -3.5);
  const at = (): Vector3 => placed(drawn.flying, 0).position;
  let now = 0;
  const flies = (seconds: number): number => {
    let fastest = 0;
    for (let k = 0; k < seconds * 60; k += 1) {
      const was = at();
      now += 1 / 60;
      drawn.place(bees, 1, now, undefined, hand, hair);
      fastest = Math.max(fastest, at().distanceTo(was));
    }
    return fastest;
  };
  drawn.place(bees, 1, 0, undefined, hand, hair);
  const before = at();
  bees.state[0] = SETTLED;
  bees.lastX[0] = bees.x[0]!;
  bees.lastY[0] = bees.y[0]!;
  assert.ok(flies(GUEST_FLIES + 0.2) < 0.06, "never a jump");
  assert.ok(at().distanceTo(hair) < 0.1, "on her hair");
  hair.x += 0.02;
  drawn.place(bees, 1, (now += 1 / 60), undefined, hand, hair);
  assert.ok(at().distanceTo(hair) < 0.1, "and goes with it");
  bees.state[0] = FORAGING;
  assert.ok(flies(GUEST_FLIES + 0.5) < 0.06);
  assert.ok(at().distanceTo(before) < 0.2, "and back");
});
