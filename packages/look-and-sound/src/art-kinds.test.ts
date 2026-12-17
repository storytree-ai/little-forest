import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { BoxGeometry, Color, InstancedMesh, Matrix4, MeshLambertMaterial, MeshToonMaterial, ShaderLib } from "three";

import { acceptedSources, loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { buildMeadowStage } from "./meadow-stage.ts";

const folder = new URL("../art/assets/rabbit/", import.meta.url);
const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
const glb = (tool = record.drawn): ArrayBuffer => {
  const bytes = readFileSync(fileURLToPath(new URL(record.versions[tool].glb.file, folder)));
  return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
};
const ramp = () => buildMeadowStage().ramp;
const placeholder = () => new BoxGeometry(0.5, 0.5, 0.5);

test("a kind with an accepted asset is drawn with its drawn version's GLB, instanced, in the game's toon material", async () => {
  assert.equal(record.drawn, "sculta", "the game draws the Sculta rabbit");
  const kinds = await loadArtKinds([{ record: { ...record, light: undefined }, glb: glb() }]);
  assert.ok(kinds.has("rabbit"));

  const geometry = kinds.geometry("rabbit", "default", placeholder);
  assert.equal(geometry.getAttribute("position").count, record.versions.sculta.triangles.default! * 3, "one merged, unindexed geometry of the GLB's triangles");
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

test("either tool's version reaches the game through the same seam", async () => {
  for (const tool of ["blender", "sculta"] as const) {
    const kinds = await loadArtKinds([{ record, glb: glb(tool) }]);
    const geometry = kinds.geometry("rabbit", "default", placeholder);
    assert.equal(geometry.getAttribute("position").count, record.versions[tool].triangles.default! * 3, tool);
    assert.equal(geometry.getAttribute("sway").count, geometry.getAttribute("position").count, `${tool}: a sway weight on every corner`);
    const sway = geometry.getAttribute("sway").array as Float32Array;
    assert.ok(sway.some((weight) => weight > 0.5), `${tool}: the ears sway`);
  }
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

test("only accepted assets reach the game, each paired with its own drawn version's GLB", () => {
  const draft: ArtRecord = { ...record, id: "bee", kind: "bee", status: "draft" };
  const glbs = {
    "../art/assets/rabbit/rabbit-blender.glb": "/assets/rabbit-blender-1a2b.glb",
    "../art/assets/rabbit/rabbit-sculta.glb": "/assets/rabbit-sculta-5e6f.glb",
    "../art/assets/bee/rabbit-sculta.glb": "/assets/bee-3c4d.glb",
  };
  const records = { "../art/assets/rabbit/asset.json": record, "../art/assets/bee/asset.json": draft };
  assert.deepEqual(acceptedSources(records, glbs), [{ record, url: "/assets/rabbit-sculta-5e6f.glb" }]);
  const blender: ArtRecord = { ...record, drawn: "blender" };
  assert.deepEqual(acceptedSources({ "../art/assets/rabbit/asset.json": blender }, glbs), [{ record: blender, url: "/assets/rabbit-blender-1a2b.glb" }], "asset.json's drawn says which");
});

test("a named part (the bee's wings) is drawn as its own InstancedMesh, following the body's instances", async () => {
  const folder = new URL("../art/assets/bee/", import.meta.url);
  const bee = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  for (const tool of ["blender", "sculta"] as const) {
    const bytes = readFileSync(fileURLToPath(new URL(bee.versions[tool].glb.file, folder)));
    const kinds = await loadArtKinds([{ record: bee, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
    assert.ok(kinds.has("bee", "default") && !kinds.has("bee", "hungry"), `${tool}: has() knows the states`);
    const swarm = kinds.draw("bee", "default", 5, placeholder, ramp());
    assert.equal(swarm.geometry.getAttribute("position").count, bee.versions[tool].triangles.default! * 3, `${tool}: the body without its wings`);
    const wings = swarm.userData.parts.wings as InstancedMesh;
    assert.ok(wings instanceof InstancedMesh && wings.parent === swarm, `${tool}: the wings ride on the body`);
    assert.equal(wings.geometry.getAttribute("position").count, bee.versions[tool].triangles["default-wings"]! * 3, `${tool}: the wings' own geometry`);
    assert.equal(wings.material, swarm.material);

    const where = new Matrix4().makeTranslation(1, 2, 3);
    swarm.setMatrixAt(2, where);
    swarm.setColorAt(2, new Color("#9aa0b8"));
    swarm.count = 3;
    const got = new Matrix4();
    wings.getMatrixAt(2, got);
    assert.ok(got.equals(where), `${tool}: each wing pair is where its bee is`);
    assert.equal(wings.count, 3);
    assert.equal(wings.instanceColor, swarm.instanceColor, `${tool}: and tinted as its bee is`);
  }
});

test("an asset whose asset.json names the smooth light is drawn in the scenery's Lambert light, its sway kept", async () => {
  assert.equal(record.light, "smooth", "the rabbit takes the scenery's smooth light, tried beside the flattened pieces");
  const smooth: ArtRecord = { ...record, light: "smooth" };
  const kinds = await loadArtKinds([{ record: smooth, glb: glb() }]);
  const herd = kinds.draw("rabbit", "default", 4, placeholder, ramp());
  assert.ok(herd.material instanceof MeshLambertMaterial, "smooth light, no bands");
  assert.equal((herd.material as MeshLambertMaterial).vertexColors, true);
  const shader = { uniforms: {} as Record<string, unknown>, vertexShader: ShaderLib.lambert.vertexShader, fragmentShader: ShaderLib.lambert.fragmentShader };
  (herd.material as MeshLambertMaterial).onBeforeCompile(shader as never, undefined as never);
  assert.ok(shader.vertexShader.includes("swayTime") && "swayTime" in shader.uniforms, "the ears still sway");

  const toon = await loadArtKinds([{ record: { ...record, light: "toon" }, glb: glb() }]);
  assert.ok(toon.draw("rabbit", "default", 4, placeholder, ramp()).material instanceof MeshToonMaterial, "toon names the banded light");
  assert.ok(kinds.draw("rabbit", "hungry", 4, placeholder, ramp()).material instanceof MeshLambertMaterial, "a state the asset lacks still takes its kind's light");
  const bee = kinds.draw("bee", "default", 4, placeholder, ramp());
  assert.ok(bee.material instanceof MeshToonMaterial, "a kind with no asset keeps the toon light");
});
