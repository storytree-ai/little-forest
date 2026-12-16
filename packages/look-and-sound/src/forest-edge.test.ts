import { test } from "node:test";
import assert from "node:assert/strict";

import { InstancedMesh, Matrix4, MeshToonMaterial, Quaternion, Vector3 } from "three";

import { forestGap, GAP_WIDTH } from "@little-forest/animals/gap";
import { glade } from "@little-forest/meadow/meadow";

import { loadArtKinds } from "./art-kinds.ts";
import { buildForestEdge, forestEdgePieces, PITCH } from "./forest-edge.ts";
import { buildMeadowStage } from "./meadow-stage.ts";

const SIZE = 48;

test("1 the forest edge rings the glade with one gap, where the animals' gap is", () => {
  const pieces = forestEdgePieces(SIZE);
  const { min, max } = glade(SIZE);
  const half = SIZE / 2;
  const gaps = pieces.filter((piece) => piece.state === "gap");
  assert.equal(gaps.length, 1, "one opening");
  const gap = forestGap(SIZE);
  assert.ok(Math.abs(gaps[0]!.x - (gap.x - half)) < 1e-6 && Math.abs(gaps[0]!.z - (gap.y - half)) < 1e-6, "drawn where animals pass");
  assert.equal(PITCH.gap, GAP_WIDTH);

  // Every side is closed but for the gap: the pieces along each side cover it end to end.
  const corner = (piece: { x: number; z: number }) => Math.abs(piece.x) === max - half && Math.abs(piece.z) === max - half;
  assert.equal(pieces.filter(corner).length, 4, "a piece at each corner");
  for (const axis of ["x", "z"] as const) {
    for (const line of [min - half, max - half]) {
      const along = pieces.filter((piece) => Math.abs(piece[axis] - line) < 1e-6 && !corner(piece));
      const covered = along.reduce((sum, piece) => sum + PITCH[piece.state], 0);
      assert.equal(covered, max - min - 1, `the side at ${axis} = ${line} is closed between its corners`);
    }
  }
  // Each piece turns its meadow side (+X) toward the glade's middle.
  for (const piece of pieces) {
    if (corner(piece)) continue;
    const inward = new Vector3(1, 0, 0).applyAxisAngle(new Vector3(0, 1, 0), piece.turn);
    assert.ok(inward.dot(new Vector3(-piece.x, 0, -piece.z).normalize()) > 0.6, `piece at (${piece.x}, ${piece.z}) faces the glade`);
  }
});

test("1 the forest edge draws through the art seam, one instanced mesh per state, with trees beyond it", async () => {
  const ramp = (buildMeadowStage().ground.material as MeshToonMaterial).gradientMap!;
  const edge = buildForestEdge(await loadArtKinds([]), ramp, SIZE);
  const meshes = edge.group.children.filter((child): child is InstancedMesh => child instanceof InstancedMesh);
  const pieces = forestEdgePieces(SIZE);
  for (const state of ["gap", "edge", "edge-corner"] as const) {
    const mesh = edge.pieces[state];
    assert.ok(meshes.includes(mesh));
    assert.equal(mesh.count, pieces.filter((piece) => piece.state === state).length);
  }
  const at = new Vector3();
  edge.pieces.gap.getMatrixAt(0, new Matrix4()).decompose(at, new Quaternion(), new Vector3());
  const gap = forestGap(SIZE);
  assert.ok(Math.abs(at.x - (gap.x - SIZE / 2)) < 1e-6 && Math.abs(at.z - (gap.y - SIZE / 2)) < 1e-6);

  assert.ok(meshes.includes(edge.trees) && edge.trees.count >= 6, "trees stand beyond the edge");
  const { min, max } = glade(SIZE);
  for (let tree = 0; tree < edge.trees.count; tree += 1) {
    edge.trees.getMatrixAt(tree, new Matrix4()).decompose(at, new Quaternion(), new Vector3());
    const [x, y] = [at.x + SIZE / 2, at.z + SIZE / 2];
    assert.ok(x < min - 1 || y < min - 1 || x > max + 1 || y > max + 1, `tree ${tree} stands outside the glade (${x}, ${y})`);
    assert.ok(!(x < min && Math.abs(y - gap.y) < 2), `tree ${tree} leaves the way to the gap open`);
  }
});
