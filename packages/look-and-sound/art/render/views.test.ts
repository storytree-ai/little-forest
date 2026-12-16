import { test } from "node:test";
import assert from "node:assert/strict";

import { growthRow, rowLayout, shotsFor } from "./views.ts";

const rabbit = { id: "rabbit", kind: "rabbit", states: ["default"] };
const tree = { id: "round-tree", kind: "tree", states: ["sapling", "young", "grown"] };

test("an asset with growth states gets a growth view of each version", () => {
  const files = shotsFor(tree).map((shot) => shot.file);
  assert.ok(files.includes("round-tree-blender-growth.png"));
  assert.ok(files.includes("round-tree-sculta-growth.png"));
  assert.deepEqual(
    shotsFor(tree).find((shot) => shot.file === "round-tree-sculta-growth.png")?.query,
    "view=growth&id=round-tree&tool=sculta",
  );
});

test("an asset with one state gets no growth view, and keeps every other view", () => {
  const files = shotsFor(rabbit).map((shot) => shot.file);
  assert.ok(!files.some((file) => file.includes("growth")));
  assert.deepEqual(files, [
    "rabbit-blender-close.png",
    "rabbit-blender-game.png",
    "rabbit-blender-silhouette.png",
    "rabbit-blender-herd.png",
    "rabbit-blender-hop.png",
    "rabbit-sculta-close.png",
    "rabbit-sculta-game.png",
    "rabbit-sculta-silhouette.png",
    "rabbit-sculta-herd.png",
    "rabbit-sculta-hop.png",
    "rabbit-beside-close.png",
    "rabbit-beside-game.png",
    "rabbit-lineup.png",
  ]);
});

test("the growth row is every state in order, then the rabbit for scale", () => {
  assert.deepEqual(growthRow(tree, rabbit), [
    { record: tree, state: "sapling" },
    { record: tree, state: "young" },
    { record: tree, state: "grown" },
    { record: rabbit, state: "default" },
  ]);
});

test("the rabbit's own growth row does not stand it beside itself", () => {
  assert.deepEqual(growthRow(rabbit, rabbit), [{ record: rabbit, state: "default" }]);
  assert.deepEqual(growthRow(tree, undefined).length, 3);
});

test("a row is laid out left to right, centred, its gaps between things", () => {
  const { middles, total } = rowLayout([1, 2, 1], 0.5);
  assert.equal(total, 5);
  assert.deepEqual(middles, [-2, 0, 2]);
});
