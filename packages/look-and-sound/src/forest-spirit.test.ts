import { test } from "node:test";
import assert from "node:assert/strict";

import { InstancedMesh, Matrix4, MeshToonMaterial, Quaternion, Vector3 } from "three";

import { loadArtKinds } from "./art-kinds.ts";
import { SPIRIT_KIND, buildForestSpirit, spiritGeometry } from "./forest-spirit.ts";
import { buildMeadowStage } from "./meadow-stage.ts";

test("2.2 the forest spirit is drawn through the art seam, its code-drawn figure standing in while it has no asset", async () => {
  const kinds = await loadArtKinds([]);
  const ramp = (buildMeadowStage().ground.material as MeshToonMaterial).gradientMap!;
  const spirit = buildForestSpirit(kinds, ramp, 48);
  assert.ok(spirit.body instanceof InstancedMesh);
  assert.equal(spirit.body.count, 1);
  assert.equal(spirit.body.userData.fromAsset, false, `no ${SPIRIT_KIND} asset yet: the placeholder`);
  assert.equal((spirit.body.material as MeshToonMaterial).gradientMap, ramp, "in the game's toon material");
  const figure = spiritGeometry();
  figure.computeBoundingBox();
  const tall = figure.boundingBox!.max.y - figure.boundingBox!.min.y;
  assert.ok(tall > 0.5 && tall < 1, `about a seedling and a half tall (${tall.toFixed(2)} cells)`);
  assert.ok(new Set(Array.from(figure.getAttribute("color").array as Float32Array, (v) => v.toFixed(3))).size > 3, "more than one colour");
});

test("2.2 the spirit stands where the hands put it, floating over its shadow", async () => {
  const kinds = await loadArtKinds([]);
  const ramp = (buildMeadowStage().ground.material as MeshToonMaterial).gradientMap!;
  const spirit = buildForestSpirit(kinds, ramp, 48);
  spirit.place(30.5, 20.25, 0.6, 0);
  const matrix = new Matrix4();
  spirit.body.getMatrixAt(0, matrix);
  const at = new Vector3();
  matrix.decompose(at, new Quaternion(), new Vector3());
  assert.ok(Math.abs(at.x - (30.5 - 24)) < 1e-6 && Math.abs(at.z - (20.25 - 24)) < 1e-6, "over its meadow point");
  assert.ok(Math.abs(at.y - 0.6) < 0.1, "at its lift, give or take a gentle bob");
  assert.ok(Math.abs(spirit.shadow.position.x - at.x) < 1e-6 && Math.abs(spirit.shadow.position.z - at.z) < 1e-6);
  assert.ok(spirit.shadow.position.y < 0.2, "its shadow lies on the ground under it");
});
