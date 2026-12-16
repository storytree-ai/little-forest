import { test } from "node:test";
import assert from "node:assert/strict";

import { herdOf, meadowSpread, shotsFor, statesRow } from "./plan.ts";

const rabbit = { id: "rabbit", category: "animal", states: ["default"] };
const tuft = { id: "grass-tuft", category: "plant", states: ["default", "grazed", "dry"] };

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

test("the states row sets each state side by side, left to right in the record's order, centred", () => {
  const row = statesRow(3, 0.3);
  assert.equal(row.length, 3);
  assert.ok(row[0]! < row[1]! && row[1]! < row[2]!);
  assert.equal(row[0]! + row[2]!, 0);
  assert.ok(row[1]! - row[0]! > 0.3, "apart by more than the asset's own size");
  assert.deepEqual(statesRow(1, 0.3), [0]);
});

test("the shots show every state, close up and at game scale, in each tool, when an asset has more than one", () => {
  const files = shotsFor(tuft).map((shot) => shot.file);
  for (const tool of ["blender", "sculta"]) {
    for (const view of ["close", "game", "silhouette", "herd", "hop", "states-close", "states-game"]) assert.ok(files.includes(`grass-tuft-${tool}-${view}.png`), `${tool} ${view}`);
  }
  assert.ok(shotsFor(tuft).find((shot) => shot.file === "grass-tuft-sculta-states-game.png")!.query.includes("view=states-game&id=grass-tuft&tool=sculta"));
  for (const view of ["beside-close", "beside-game", "lineup"]) assert.ok(files.includes(`grass-tuft-${view}.png`));
});

test("a one-state asset's shots are unchanged: no states view", () => {
  assert.deepEqual(
    shotsFor(rabbit).map((shot) => shot.file),
    [
      ...["blender", "sculta"].flatMap((tool) => ["close", "game", "silhouette", "herd", "hop"].map((view) => `rabbit-${tool}-${view}.png`)),
      "rabbit-beside-close.png",
      "rabbit-beside-game.png",
      "rabbit-lineup.png",
    ],
  );
});
