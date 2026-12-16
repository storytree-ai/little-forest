import { test } from "node:test";
import assert from "node:assert/strict";

import { lineupShots, renderShots, rowAlong, SCENE_COUNTS } from "./shots.ts";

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

test("the line-up refreshes reference/ with every asset at true scale, the small ones closer, and an in-game scene", () => {
  assert.deepEqual(lineupShots(), [
    { query: "view=lineup", file: "lineup.png" },
    { query: "view=lineup-close", file: "lineup-close.png" },
    { query: "view=scene", file: "scene.png" },
  ]);
});

test("the in-game scene holds the research pass's counts: about 50 animals and 300 plants", () => {
  const animals = SCENE_COUNTS.filter((count) => count.category === "animal").reduce((sum, count) => sum + count.count, 0);
  const plants = SCENE_COUNTS.filter((count) => count.category === "plant").reduce((sum, count) => sum + count.count, 0);
  assert.equal(animals, 50);
  assert.equal(plants, 300);
});
