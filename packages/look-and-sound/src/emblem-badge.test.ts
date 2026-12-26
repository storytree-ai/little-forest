import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { type InstancedMesh, Matrix4, Vector3 } from "three";

import { FOREST_SIZE } from "@little-forest/meadow/meadow";

import { type ArtRecord, loadArtKinds } from "./art-kinds.ts";
import { badgeSquare, buildEmblemBadge, emblemAway } from "./emblem-badge.ts";
import { buildEmblemTree, CROWN_HEIGHT, emblemAt } from "./emblem-tree.ts";
import { buildMeadowStage } from "./meadow-stage.ts";

const stage = buildMeadowStage();
stage.resize(1280, 800);
const folder = new URL("../art/assets/emblem-tree/", import.meta.url);
const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
const file = readFileSync(new URL(record.versions[record.drawn].glb.file, folder));
const kinds = await loadArtKinds([{ record, glb: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer }]);

// How far the emblem tree is out of her sight when the camera looks (x, z) from the map's middle.
function awayFrom(x: number, z: number): number {
  stage.look(x, z);
  const stands = emblemAt(FOREST_SIZE);
  return emblemAway(new Vector3(stands.x - FOREST_SIZE / 2, CROWN_HEIGHT, stands.y - FOREST_SIZE / 2), stage.camera);
}

test("4.1 the corner picture shows wherever the emblem tree is out of sight, and not beside the tree itself", () => {
  assert.equal(awayFrom(0, 0), 0, "where she starts the tree stands in sight");
  for (const [x, z] of [[60, -60], [-60, 60], [70, 70], [-70, -70], [30, 0], [0, -30]] as const) assert.equal(awayFrom(x, z), 1, `out of sight from ${x}, ${z}`);
});

test("4.1 it comes in little by little as she walks off, never all at once", () => {
  for (const [dx, dz] of [[1, -1], [-1, 1], [1, 1], [-1, -1]] as const) {
    let before = 0;
    for (let step = 0; step <= 400; step += 1) {
      const away = awayFrom((dx * step) / 10, (dz * step) / 10);
      assert.ok(Math.abs(away - before) < 0.25, `no jump ${step / 10} cells off (${before.toFixed(2)} to ${away.toFixed(2)})`);
      before = away;
    }
    assert.equal(before, 1);
  }
});

test("4.1 its tree is the emblem tree itself, as the forest's stands, all of it inside the picture, stable and wobbling", () => {
  const [badge, tree] = [buildEmblemBadge(kinds, stage.ramp), buildEmblemTree(FOREST_SIZE, kinds, stage.ramp)];
  const placed = new Matrix4();
  for (const health of [1, 0.6, 0.2]) {
    for (const seconds of [0, 1.3, 3]) {
      badge.update(1, health, seconds);
      tree.update(health, seconds);
      assert.deepEqual([badge.tree.fullness, badge.tree.dryness, badge.tree.leaves.count], [tree.fullness, tree.dryness, tree.leaves.count]);
      for (const mesh of [badge.tree.body, ...Object.values(badge.tree.body.userData.parts as Record<string, InstancedMesh>)]) {
        mesh.getMatrixAt(0, placed);
        const at = mesh.geometry.getAttribute("position");
        for (let k = 0; k < at.count; k += 1) {
          const p = new Vector3().fromBufferAttribute(at, k).applyMatrix4(placed).project(badge.camera);
          assert.ok(Math.hypot(p.x, p.y) < 0.94, `inside the picture's rim at ${health} (${p.x.toFixed(2)}, ${p.y.toFixed(2)})`);
        }
      }
    }
  }
});

test("4.1 it sits in the top-right corner, clear of the weather's switch, her actions and her wrists", () => {
  for (const [width, height] of [[1280, 800], [1024, 640], [800, 1280]] as const) {
    const { x, y, size } = badgeSquare(width, height);
    assert.ok(size >= 110, `big enough to read across a table (${size} px)`);
    assert.ok(x > width / 2 && x + size <= width && y >= 0, "in the corner, on the screen");
    // Her two actions stand 100 px each about halfway down the right-hand edge, reached from 20 px above.
    assert.ok(y + size < height / 2 - 120, "clear above her actions");
  }
});
