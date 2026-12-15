import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { BoxGeometry, InstancedMesh, MeshToonMaterial } from "three";

import { acceptedSources, loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { buildMeadowStage } from "./meadow-stage.ts";

const folder = new URL("../art/assets/rabbit/", import.meta.url);
const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
const bytes = readFileSync(fileURLToPath(new URL("rabbit.glb", folder)));
const glb = (): ArrayBuffer => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
const ramp = () => (buildMeadowStage().ground.material as MeshToonMaterial).gradientMap!;
const placeholder = () => new BoxGeometry(0.5, 0.5, 0.5);

test("a kind with an accepted asset is drawn with its GLB's geometry, instanced, in the game's toon material", async () => {
  const kinds = await loadArtKinds([{ record, glb: glb() }]);
  assert.ok(kinds.has("rabbit"));

  const geometry = kinds.geometry("rabbit", "default", placeholder);
  assert.equal(geometry.getAttribute("position").count, record.triangles.default! * 3, "one merged, unindexed geometry of the GLB's triangles");
  assert.equal(geometry.getAttribute("color").itemSize, 3, "corner colours as rgb");
  assert.ok(geometry.getAttribute("normal") !== undefined);
  assert.equal(geometry.getAttribute("sway").itemSize, 1, "the _SWAY weights ride along");

  const ground = ramp();
  const herd = kinds.draw("rabbit", "default", 40, placeholder, ground);
  assert.ok(herd instanceof InstancedMesh);
  assert.equal(herd.count, 40);
  assert.equal(herd.geometry, geometry);
  assert.ok(herd.material instanceof MeshToonMaterial);
  assert.equal((herd.material as MeshToonMaterial).gradientMap, ground, "the ground's own ramp");
  assert.equal((herd.material as MeshToonMaterial).vertexColors, true);
  assert.equal(herd.userData.fromAsset, true);
});

test("a kind with no asset falls back to its code-drawn placeholder", async () => {
  const kinds = await loadArtKinds([{ record, glb: glb() }]);
  const bee = placeholder();
  assert.equal(kinds.has("bee"), false);
  assert.equal(kinds.geometry("bee", "default", () => bee), bee);
  const swarm = kinds.draw("bee", "default", 12, () => bee, ramp());
  assert.equal(swarm.geometry, bee);
  assert.equal(swarm.userData.fromAsset, false);
  assert.equal(kinds.geometry("rabbit", "asleep", () => bee), bee, "a state the asset lacks falls back too");
});

test("only accepted assets reach the game, each paired with its own GLB", () => {
  const draft: ArtRecord = { ...record, id: "bee", kind: "bee", status: "draft", glb: { ...record.glb, file: "bee.glb" } };
  const sources = acceptedSources(
    { "../art/assets/rabbit/asset.json": record, "../art/assets/bee/asset.json": draft },
    { "../art/assets/rabbit/rabbit.glb": "/assets/rabbit-1a2b.glb", "../art/assets/bee/bee.glb": "/assets/bee-3c4d.glb" },
  );
  assert.deepEqual(sources, [{ record, url: "/assets/rabbit-1a2b.glb" }]);
});
