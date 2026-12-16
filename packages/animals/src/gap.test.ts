import { test } from "node:test";
import assert from "node:assert/strict";

import { glade } from "@little-forest/meadow/meadow";

import { forestGap, inGap } from "./gap.ts";

test("1 the gap is one opening in the forest edge's back-left side, with a way in from beyond it", () => {
  const gap = forestGap(48);
  const { min, max } = glade(48);
  assert.equal(gap.x, min, "on the edge's line");
  assert.ok(gap.y - gap.half > min && gap.y + gap.half < max, "within that side");
  assert.ok(gap.outsideX < min - 1 && gap.outsideY === gap.y, "its way in starts beyond the forest, straight in front of it");
  assert.ok(inGap(gap, gap.y) && inGap(gap, gap.y + gap.half) && !inGap(gap, gap.y + gap.half + 0.1));
});
