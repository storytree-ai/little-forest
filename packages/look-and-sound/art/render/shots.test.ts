import { test } from "node:test";
import assert from "node:assert/strict";

import { growthRow, herdOf, meadowSpread, renderShots, rowAlong } from "./shots.ts";

const files = (states: string[]) => renderShots("flower", states).map((shot) => shot.file);
const query = (file: string) => renderShots("flower", ["seedling", "bloom"]).find((shot) => shot.file === file)?.query;

test("an asset with growth states is rendered in its states view, close up and at game scale", () => {
  assert.ok(files(["seedling", "bud", "bloom", "wilt"]).includes("flower-states-close.png"));
  assert.ok(files(["seedling", "bud", "bloom", "wilt"]).includes("flower-states-game.png"));
  assert.equal(query("flower-states-close.png"), "view=states-close&id=flower");
  assert.equal(query("flower-states-game.png"), "view=states-game&id=flower");
});

test("an asset with growth states gets a growth view of each version, beside the rabbit", () => {
  assert.ok(files(["seedling", "bloom"]).includes("flower-blender-growth.png"));
  assert.ok(files(["seedling", "bloom"]).includes("flower-sculta-growth.png"));
  assert.equal(query("flower-sculta-growth.png"), "view=growth&id=flower&tool=sculta");
});

test("an asset of one state has no states view, and keeps every view it had", () => {
  const one = files(["default"]);
  assert.ok(!one.some((file) => file.includes("states") || file.includes("growth")));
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

const bunny = { id: "rabbit", states: ["default"] };
const tree = { id: "round-tree", states: ["sapling", "young", "grown"] };

test("the growth row is every state in order, then the rabbit for scale", () => {
  assert.deepEqual(growthRow(tree, bunny), [
    { record: tree, state: "sapling" },
    { record: tree, state: "young" },
    { record: tree, state: "grown" },
    { record: bunny, state: "default" },
  ]);
});

test("the rabbit's own growth row does not stand it beside itself", () => {
  assert.deepEqual(growthRow(bunny, bunny), [{ record: bunny, state: "default" }]);
  assert.equal(growthRow(tree, undefined).length, 3);
});

const rabbit = { category: "animal" };
const tuft = { category: "plant" };

test("a plant's herd stands at meadow density, a tuft per cell, as the meadow plants them; an animal's is scattered", () => {
  assert.deepEqual(herdOf(tuft), { spread: "meadow", count: 400 });
  assert.deepEqual(herdOf(rabbit), { spread: "scatter", count: 40 });
  assert.deepEqual(herdOf(rabbit, { spread: "meadow" }), { spread: "meadow", count: 400 });
  assert.deepEqual(herdOf(tuft, { count: 100 }), { spread: "meadow", count: 100 });
});

test("the meadow spread puts one thing in every cell of a square around the middle, never two in one", () => {
  const spots = meadowSpread(400);
  assert.equal(spots.length, 400);
  const cells = new Set(spots.map(({ x, z }) => `${Math.floor(x)},${Math.floor(z)}`));
  assert.equal(cells.size, 400);
  for (const { x, z } of spots) {
    assert.ok(Math.abs(x) <= 10 && Math.abs(z) <= 10, `${x},${z} is outside the 20 by 20 cells`);
    // Inside its cell, as the meadow jitters a tuft: never on a cell's edge.
    for (const along of [x, z]) assert.ok(along - Math.floor(along) >= 0.2 && along - Math.floor(along) <= 0.8);
  }
  assert.deepEqual(meadowSpread(400), spots, "the same spread every time, so renders compare");
});
