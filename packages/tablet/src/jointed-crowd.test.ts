import { test } from "node:test";
import assert from "node:assert/strict";

import { InstancedMesh, Matrix4, Texture } from "three";

import { addParts, loadArtKinds } from "@little-forest/look-and-sound/art-kinds";
import { RABBIT_KIND, rabbitGeometry } from "@little-forest/look-and-sound/rabbits";

import { jointedCrowd, readJoints } from "./jointed-crowd.ts";

test("4.2 ?joints asks for a crowd whose rabbits have that many moving parts; her play has none", () => {
  assert.equal(readJoints(new URLSearchParams("crowd")), 0);
  assert.equal(readJoints(new URLSearchParams("crowd&joints=8")), 8);
  assert.equal(readJoints(new URLSearchParams("joints=8")), 0, "only with the harness's crowd");
  assert.equal(readJoints(new URLSearchParams("crowd&joints=nonsense")), 0);
});

test("4.2 a jointed crowd's rabbits are the same triangles in that many parts, every one of each rabbit posed on its own", async () => {
  const crowd = jointedCrowd(await loadArtKinds([]), 6);
  const herd = crowd.kinds.draw(RABBIT_KIND, "default", 3, rabbitGeometry, new Texture());
  const parts = Object.values(herd.userData.parts) as InstancedMesh[];
  assert.equal(parts.length, 6);
  const corners = [herd, ...parts].map((mesh) => mesh.geometry.getAttribute("position").count);
  assert.equal(corners.reduce((sum, count) => sum + count, 0), rabbitGeometry().getAttribute("position").count);
  assert.ok(corners.every((count) => count > 0 && count % 3 === 0), "each whole triangles");

  for (let rabbit = 0; rabbit < 3; rabbit += 1) herd.setMatrixAt(rabbit, new Matrix4());
  crowd.pose(1);
  for (const part of parts) {
    const poses = [0, 1, 2].map((rabbit) => {
      const matrix = new Matrix4();
      part.getMatrixAt(rabbit, matrix);
      return matrix.elements.join();
    });
    assert.equal(new Set([...poses, new Matrix4().elements.join()]).size, 4, "three rabbits, three poses, none at rest");
  }
  const bees = crowd.kinds.draw("bee", "default", 2, rabbitGeometry, new Texture());
  assert.deepEqual(bees.userData.parts, {}, "nothing else is changed");
});

test("4.2 a rabbit already made of parts has them shared out afresh, none drawn twice", async () => {
  const kinds = await loadArtKinds([]);
  const parted: typeof kinds = {
    ...kinds,
    draw(...asked) {
      const herd = kinds.draw(...asked);
      addParts(herd, { head: { geometry: rabbitGeometry() } });
      return herd;
    },
  };
  const herd = jointedCrowd(parted, 4).kinds.draw(RABBIT_KIND, "default", 1, rabbitGeometry, new Texture());
  assert.equal(herd.children.length, 4);
  const corners = [herd, ...(herd.children as InstancedMesh[])].reduce((sum, mesh) => sum + mesh.geometry.getAttribute("position").count, 0);
  assert.equal(corners, 2 * rabbitGeometry().getAttribute("position").count);
});
