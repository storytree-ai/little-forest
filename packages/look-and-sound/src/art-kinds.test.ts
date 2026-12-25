import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { BoxGeometry, Color, Euler, InstancedMesh, Matrix4, MeshLambertMaterial, MeshToonMaterial, Quaternion, ShaderLib, Vector3 } from "three";

import { acceptedSources, loadArtKinds, posePart, type ArtRecord } from "./art-kinds.ts";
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
    const ear = (kinds.draw("rabbit", "default", 1, placeholder, ramp()).userData.parts as Record<string, InstancedMesh>).earl!;
    const sway = ear.geometry.getAttribute("sway").array as Float32Array;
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

// Her character's asset has many parts, so it stands in here for a jointed creature: a head on the body, and hair on the head.
const NECK = new Vector3(0, 0.5, 0);
const TIE = new Vector3(0, 0.62, -0.08);
async function jointedPair(): Promise<{ pair: InstancedMesh; part: (name: string) => InstancedMesh; stand: (instance: number) => Matrix4; matrix: (name: string, instance: number) => Matrix4 }> {
  const folder = new URL("../art/assets/forest-spirit/", import.meta.url);
  const spirit = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(fileURLToPath(new URL(spirit.versions[spirit.drawn].glb.file, folder)));
  const joints = { "stand-head": { at: NECK.toArray() }, "stand-hairl": { at: TIE.toArray(), on: "head" } };
  const kinds = await loadArtKinds([{ record: { ...spirit, joints }, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer }]);
  const pair = kinds.draw("spirit", "stand", 2, placeholder, ramp());
  const part = (name: string) => pair.userData.parts[name] as InstancedMesh;
  // Each somewhere of its own, turned and sized as the game does; f32, as an instance's matrix is kept.
  const stand = (instance: number) => {
    pair.setMatrixAt(instance, new Matrix4().compose(new Vector3(3 * instance + 1, 0.2, -2), new Quaternion().setFromEuler(new Euler(0, 0.7 + instance, 0.2)), new Vector3().setScalar(0.5 + instance)));
    return at(pair, instance);
  };
  return { pair, part, stand, matrix: (name, instance) => at(part(name), instance) };
}
const at = (mesh: InstancedMesh, instance: number): Matrix4 => {
  const matrix = new Matrix4();
  mesh.getMatrixAt(instance, matrix);
  return matrix;
};
const near = (a: Vector3, b: Vector3): boolean => a.distanceTo(b) < 1e-5;
const nod = new Quaternion().setFromEuler(new Euler(0, 0, -0.6));
const look = new Quaternion().setFromEuler(new Euler(0, 0.9, 0));

test("two creatures of one kind hold different poses, each part turning about its joint, which stays put", async () => {
  const { pair, part, stand, matrix } = await jointedPair();
  const bodies = [stand(0), stand(1)];
  posePart(pair, "head", 0, nod);
  posePart(pair, "head", 1, look);
  const brow = new Vector3(0.1, 0.65, 0.05);
  for (const [instance, turn] of [nod, look].entries()) {
    const [body, head] = [bodies[instance]!, matrix("head", instance)];
    assert.ok(near(NECK.clone().applyMatrix4(head), NECK.clone().applyMatrix4(body)), "the joint stays where the body has it");
    const turned = brow.clone().sub(NECK).applyQuaternion(turn).add(NECK).applyMatrix4(body);
    assert.ok(near(brow.clone().applyMatrix4(head), turned), `creature ${instance}'s head has its own turn`);
    assert.ok(!near(turned, brow.clone().applyMatrix4(body)), "and has moved");
    assert.ok(at(pair, instance).equals(body), "the body has not");
  }
  assert.ok(part("head") instanceof InstancedMesh && part("head").count === 2, "one instanced mesh for both heads");
});

test("a part left alone follows its body: one never posed, one creature's among posed ones, and one posed a frame ago", async () => {
  const { pair, part, stand, matrix } = await jointedPair();
  const bodies = [stand(0), stand(1)];
  posePart(pair, "head", 0, nod);
  assert.equal(part("skirt").instanceMatrix, pair.instanceMatrix, "a part nobody poses draws from the body's own instances");
  assert.ok(matrix("head", 1).equals(bodies[1]!), "the other creature's head rides on its body");

  // The next frame another creature may have this place among the instances: no old pose is left on it.
  const uploaded = part("head").instanceMatrix.version;
  const moved = new Matrix4().makeTranslation(9, 0, 9);
  pair.setMatrixAt(0, moved);
  assert.ok(matrix("head", 0).equals(moved), "placed again, its head is back on its body");
  assert.ok(part("head").instanceMatrix.version > uploaded, "and the drawing is told");
});

test("a part on another part goes with it, posed or not, and still turns about its own joint", async () => {
  const { pair, stand, matrix } = await jointedPair();
  const body = stand(0);
  stand(1);
  posePart(pair, "head", 0, nod);
  const head = matrix("head", 0);
  assert.ok(matrix("hairl", 0).equals(head), "hair nobody poses goes with the head");
  posePart(pair, "hairl", 0, look);
  assert.ok(near(TIE.clone().applyMatrix4(matrix("hairl", 0)), TIE.clone().applyMatrix4(head)), "its tie stays on the nodding head");
  assert.ok(!matrix("hairl", 0).equals(head), "and the hair swings from it");
  posePart(pair, "head", 0, look);
  assert.ok(matrix("hairl", 0).equals(matrix("head", 0)), "the head posed again takes the hair with it");
  stand(0);
  assert.ok(matrix("hairl", 0).equals(body), "placed again, all of it is back on the body");
});

test("posing a part a kind has not got does nothing, so a placeholder can be posed as its asset will be", async () => {
  const kinds = await loadArtKinds([]);
  const herd = kinds.draw("rabbit", "default", 2, placeholder, ramp());
  posePart(herd, "head", 0, nod);
  assert.deepEqual(herd.userData.parts, {});
});
