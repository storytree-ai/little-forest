import { test } from "node:test";
import assert from "node:assert/strict";

import { Matrix4, Quaternion, Vector3 } from "three";

import { forestGap, GAP_WIDTH } from "@little-forest/animals/gap";
import { glade } from "@little-forest/meadow/meadow";

import { loadArtKinds } from "./art-kinds.ts";
import { buildForestEdge, edgeShrubs, gapPiece } from "./forest-edge.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { PIECES } from "./scenery.ts";

const SIZE = 48;

test("1 the forest edge rings the glade with the kit's bushes and ferns, closed but for one gap, where the animals' gap is", () => {
  const shrubs = edgeShrubs(SIZE);
  const { min, max } = glade(SIZE);
  const gap = forestGap(SIZE);
  for (const shrub of shrubs) {
    assert.ok(PIECES[shrub.kind].includes(shrub.id) && (shrub.kind === "bush" || shrub.kind === "fern"), `${shrub.id} is a flattened bush or fern`);
    const outside = shrub.x < min || shrub.x > max || shrub.y < min || shrub.y > max;
    assert.ok(outside, `${shrub.id} at (${shrub.x.toFixed(2)}, ${shrub.y.toFixed(2)}) stands outside the glade`);
    assert.ok(Math.min(Math.abs(shrub.x - min), Math.abs(shrub.x - max), Math.abs(shrub.y - min), Math.abs(shrub.y - max)) < 0.8, "just outside it");
  }
  // Along each side, no opening wider than a shrub's reach, but the gap's.
  const sides: { along: (s: (typeof shrubs)[number]) => number; on: (s: (typeof shrubs)[number]) => boolean; gap?: number }[] = [
    { along: (s) => s.y, on: (s) => s.x < min, gap: gap.y },
    { along: (s) => s.x, on: (s) => s.y < min },
    { along: (s) => s.y, on: (s) => s.x > max },
    { along: (s) => s.x, on: (s) => s.y > max },
  ];
  for (const side of sides) {
    const at = shrubs.filter(side.on).map(side.along).sort((a, b) => a - b);
    assert.ok(at[0]! < min + 0.6 && at.at(-1)! > max - 0.6, "the side is closed from end to end");
    for (let k = 1; k < at.length; k += 1) {
      const opening = at[k]! - at[k - 1]!;
      const isGap = side.gap !== undefined && at[k - 1]! < side.gap && at[k]! > side.gap;
      if (isGap) assert.ok(opening >= GAP_WIDTH - 0.3, "the gap is open");
      else assert.ok(opening < 1, `no opening at ${at[k - 1]!.toFixed(2)} (${opening.toFixed(2)} cells)`);
    }
  }
  assert.deepEqual(edgeShrubs(SIZE), shrubs, "the same hedge every time");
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
