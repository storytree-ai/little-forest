import { test } from "node:test";
import assert from "node:assert/strict";

import type { Standing } from "./loading.ts";
import { opensOnTitle, titleLook } from "./title.ts";

const standing = (part: Partial<Standing>): Standing => ({ files: 1, arrived: 0, bytes: 0, again: 0, failing: 0, ...part });

test("1.8 the title's wreath grows with what has arrived of the whole download, and never past it", () => {
  assert.equal(titleLook(standing({}), 1000).share, 0);
  assert.equal(titleLook(standing({ bytes: 250 }), 1000).share, 0.25);
  assert.equal(titleLook(standing({ bytes: 1200 }), 1000).share, 1);
  assert.equal(titleLook(standing({ files: 8, arrived: 2, bytes: 1200 }), undefined).share, 0.25, "by files where the page does not say how much there is");
});

test("1.9 it tells ordinary loading from a file tried again, and that from one that keeps failing", () => {
  assert.equal(titleLook(standing({}), 1000).state, "loading");
  assert.equal(titleLook(standing({ files: 9, again: 2 }), 1000).state, "again");
  assert.equal(titleLook(standing({ files: 9, again: 2, failing: 1 }), 1000).state, "failing");
});

test("1.11 the game opens on the title, and a held meadow or a crowd without it", () => {
  for (const query of ["", "?seed=7", "?perf"]) assert.ok(opensOnTitle(new URLSearchParams(query)), query);
  for (const query of ["?seed=7&ticks=0", "?seed=7&ticks=0&opening", "?crowd=50:300"]) assert.ok(!opensOnTitle(new URLSearchParams(query)), query);
});
