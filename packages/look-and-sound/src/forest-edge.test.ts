import { test } from "node:test";
import assert from "node:assert/strict";

import { Matrix4, Quaternion, Vector3 } from "three";

import { forestGap } from "@little-forest/animals/gap";
import { glade } from "@little-forest/meadow/meadow";

import { loadArtKinds } from "./art-kinds.ts";
import * as edge from "./forest-edge.ts";
import { buildForestEdge, gapPiece } from "./forest-edge.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { type SceneryPiece, sceneryPieces } from "./scenery.ts";

const SIZE = 48;

test("ADR-0032 D1 no hedge rings the glade like a garden: along each of its sides most of the way is open to the forest", () => {
  const { min, max } = glade(SIZE);
  const pieces = sceneryPieces(SIZE);
  const sides: { along: (s: SceneryPiece) => number; near: (s: SceneryPiece) => boolean }[] = [
    { along: (s) => s.y, near: (s) => s.x < min && s.x > min - 1.5 },
    { along: (s) => s.x, near: (s) => s.y < min && s.y > min - 1.5 },
    { along: (s) => s.y, near: (s) => s.x > max && s.x < max + 1.5 },
    { along: (s) => s.x, near: (s) => s.y > max && s.y < max + 1.5 },
  ];
  for (const side of sides) {
    const at = pieces.filter(side.near).map(side.along);
    // Each piece close by the side closes about a cell of it.
    let open = 0;
    for (let t = min + 0.05; t < max; t += 0.1) if (at.every((p) => Math.abs(p - t) > 0.5)) open += 0.1;
    assert.ok(open > (max - min) * 0.6, `${open.toFixed(1)} of ${max - min} cells along the side are open`);
  }
  assert.equal("edgeShrubs" in edge, false, "the hedge is gone");
});

test("1 the gap's arch is drawn through the art seam over the animals' way", async () => {
  const ramp = buildMeadowStage().ramp;
  const edge = buildForestEdge(await loadArtKinds([]), ramp, SIZE);
  assert.equal(edge.gap.parent, edge.group);
  assert.equal(edge.gap.count, 1);
  const at = new Vector3();
  edge.gap.getMatrixAt(0, new Matrix4()).decompose(at, new Quaternion(), new Vector3());
  const gap = forestGap(SIZE);
  const piece = gapPiece(SIZE);
  assert.ok(Math.abs(at.x - (gap.x - SIZE / 2)) < 1e-6 && Math.abs(at.z - (gap.y - SIZE / 2)) < 1e-6, "drawn where animals pass");
  assert.equal(piece.x, at.x);
});
