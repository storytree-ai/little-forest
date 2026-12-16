import { test } from "node:test";
import assert from "node:assert/strict";

import { renderShots, rowAlong } from "./shots.ts";

const files = (states: string[]) => renderShots("flower", states).map((shot) => shot.file);
const query = (file: string) => renderShots("flower", ["seedling", "bloom"]).find((shot) => shot.file === file)?.query;

test("an asset with growth states is rendered in its states view, close up and at game scale", () => {
  assert.ok(files(["seedling", "bud", "bloom", "wilt"]).includes("flower-states-close.png"));
  assert.ok(files(["seedling", "bud", "bloom", "wilt"]).includes("flower-states-game.png"));
  assert.equal(query("flower-states-close.png"), "view=states-close&id=flower");
  assert.equal(query("flower-states-game.png"), "view=states-game&id=flower");
});

test("an asset of one state has no states view, and keeps every view it had", () => {
  const one = files(["default"]);
  assert.ok(!one.some((file) => file.includes("states")));
  assert.deepEqual(one, [
    ...["blender", "sculta"].flatMap((tool) => ["close", "game", "silhouette", "herd", "hop"].map((view) => `flower-${tool}-${view}.png`)),
    "flower-beside-close.png",
    "flower-beside-game.png",
    "flower-lineup.png",
  ]);
});

test("a row lays things left to right by their widths, a gap apart, centred on the middle", () => {
  const row = rowAlong([1, 2, 1], 0.5);
  assert.equal(row.total, 5);
  assert.deepEqual(row.centres, [-2, 0, 2]);
});
