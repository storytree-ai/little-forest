import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Color, Euler, InstancedMesh, Matrix4, MeshToonMaterial, Quaternion, Vector3 } from "three";

import { createRabbits, GRAZING, HUNGRY, LEAVING } from "@little-forest/animals/rabbits";
import { createMeadow } from "@little-forest/meadow/meadow";

import { loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { buildRabbits, HOP_HEIGHT, HUNGRY_TINT, RABBIT_KIND, THOUGHT_HEIGHT } from "./rabbits.ts";

const ramp = () => (buildMeadowStage().ground.material as MeshToonMaterial).gradientMap!;

function placed(mesh: InstancedMesh, index: number): { position: Vector3; turn: Euler; scale: Vector3 } {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  const position = new Vector3();
  const rotation = new Quaternion();
  const scale = new Vector3();
  matrix.decompose(position, rotation, scale);
  return { position, turn: new Euler().setFromQuaternion(rotation, "YZX"), scale };
}

// A meadow with four rabbits in it, set by hand: one munching facing +y, one mid-hop, one hungry, one on its way out.
function fourRabbits() {
  const meadow = createMeadow({ seed: 1 });
  meadow.grass.fill(0.9);
  const rabbits = createRabbits(meadow);
  for (let tick = 0; tick < 3000 && rabbits.count < 4; tick += 1) {
    meadow.tick();
    meadow.grass.fill(0.9);
    rabbits.tick();
  }
  assert.equal(rabbits.count, 4);
  const at: [number, number, number, number, number][] = [
    [22, 22, GRAZING, 1, 0],
    [24, 21, GRAZING, 0, 0.5],
    [25, 24, HUNGRY, 0, 0],
    [19.5, 23, LEAVING, 0, 0],
  ];
  at.forEach(([x, y, state, munching, hop], rabbit) => {
    rabbits.x[rabbit] = rabbits.lastX[rabbit] = x;
    rabbits.y[rabbit] = y;
    rabbits.lastY[rabbit] = y - 0.5;
    rabbits.state[rabbit] = state;
    rabbits.munching[rabbit] = munching;
    rabbits.hop[rabbit] = hop;
  });
  rabbits.heading[0] = Math.PI / 2;
  return { meadow, rabbits };
}

test("2.4 rabbits draw on the grass where the animal arrays put them, one instanced mesh per state", async () => {
  const { rabbits } = fourRabbits();
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  drawn.place(rabbits, 1, 0);
  const meshes = drawn.group.children.filter((child): child is InstancedMesh => child instanceof InstancedMesh);
  for (const mesh of [drawn.grazing, drawn.hungry, drawn.thoughts, drawn.shadows]) assert.ok(meshes.includes(mesh));
  assert.equal(drawn.grazing.count, 2);
  assert.equal(drawn.hungry.count, 2, "a rabbit leaving still shows its hunger");
  assert.equal(drawn.thoughts.count, 2, "each hungry rabbit thinks of food it has not got");
  assert.equal(drawn.shadows.count, 4);

  const munching = placed(drawn.grazing, 0);
  assert.ok(Math.abs(munching.position.x - (22 - 24)) < 0.01 && Math.abs(munching.position.z - (22 - 24)) < 0.01, "where the rabbit is");
  assert.ok(Math.abs(munching.position.y) < 0.01, "sitting on the grass");
  const face = new Vector3(1, 0, 0).applyEuler(munching.turn);
  assert.ok(face.z > 0.8, `it faces its heading (${face.toArray()})`);
  assert.ok(face.y < -0.1, `its nose is down in the grass, nibbling (${face.toArray()})`);

  const hopping = placed(drawn.grazing, 1);
  assert.ok(Math.abs(hopping.position.y - HOP_HEIGHT) < 0.01 && HOP_HEIGHT > 0.1, `mid-hop it is up in the air (${hopping.position.y})`);

  drawn.place(rabbits, 0.5, 0);
  assert.ok(Math.abs(placed(drawn.grazing, 0).position.z - (21.75 - 24)) < 0.01, "drawn between ticks, so it glides");
});

test("2.4 a hungry rabbit shows it: thin, nose to the bare ground, dulled, and a pictured empty tummy over it", async () => {
  const { rabbits } = fourRabbits();
  const drawn = buildRabbits(await loadArtKinds([]), ramp(), 48);
  drawn.place(rabbits, 1, 0);
  const well = placed(drawn.grazing, 1);
  const hungry = placed(drawn.hungry, 0);
  assert.ok(Math.abs(hungry.position.x - (25 - 24)) < 0.01 && Math.abs(hungry.position.z - (24 - 24)) < 0.01, "where the hungry rabbit is");
  assert.ok(hungry.scale.z < well.scale.z * 0.85, `thin (${hungry.scale.z} against ${well.scale.z})`);
  const nose = new Vector3(1, 0, 0).applyEuler(hungry.turn);
  assert.ok(nose.y < -0.2, `sniffing the ground (${nose.toArray()})`);
  const tint = new Color();
  drawn.hungry.getColorAt(0, tint);
  assert.equal(tint.getHex(), HUNGRY_TINT.getHex());
  assert.ok(HUNGRY_TINT.getHSL({ h: 0, s: 0, l: 0 }).s < 0.35, "a grey, sad tint");
  const thought = placed(drawn.thoughts, 0);
  assert.ok(Math.abs(thought.position.x - hungry.position.x) < 0.5 && Math.abs(thought.position.z - hungry.position.z) < 0.5, "the thought is over that rabbit");
  assert.ok(thought.position.y > THOUGHT_HEIGHT - 0.1 && THOUGHT_HEIGHT > 0.8, "above its ears");
});

test("2.4 rabbits draw through the art seam: the accepted rabbit asset in both states", async () => {
  const folder = new URL("../art/assets/rabbit/", import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
  const kinds = await loadArtKinds([{ record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
  assert.equal(record.kind, RABBIT_KIND);
  const drawn = buildRabbits(kinds, ramp(), 48);
  assert.equal(drawn.grazing.userData.fromAsset, true);
  assert.equal(drawn.hungry.geometry, drawn.grazing.geometry, "a hungry rabbit is the same rabbit, posed, thinned and tinted");
});
