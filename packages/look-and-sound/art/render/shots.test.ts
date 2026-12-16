import { test } from "node:test";
import assert from "node:assert/strict";

import { framePieces, renderShots, rowAlong, runPieces, type Layout } from "./shots.ts";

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

// The forest edge's layout: the edge tiles every 2 cells, the gap takes 3, the corner 1.
const EDGE: Layout = { pitch: { gap: 3, edge: 2, "edge-corner": 1 }, run: "edge", corner: "edge-corner", opening: "gap" };

test("an asset that declares a layout is shot in its frame and its run, in each tool's version", () => {
  const shots = renderShots("forest-edge-gap", ["gap", "edge", "edge-corner"], EDGE);
  for (const tool of ["blender", "sculta"]) {
    for (const view of ["frame", "run"]) {
      const file = `forest-edge-gap-${tool}-${view}.png`;
      assert.equal(shots.find((shot) => shot.file === file)?.query, `view=${view}&id=forest-edge-gap&tool=${tool}`);
    }
  }
  assert.ok(!files(["seedling", "bloom"]).some((file) => file.includes("frame") || file.includes("run")), "an asset without a layout has no frame");
});

const key = (pieces: { state: string; x: number; z: number; turn: number }[]) =>
  pieces.map(({ state, x, z, turn }) => `${state} ${x} ${z} ${turn.toFixed(3)}`).sort();

test("the frame is a meadow closed by runs and corners, the opening in the middle of one side, every piece's +X to the meadow", () => {
  // The forest edge's own frame, as its session laid it by hand: corners at x = ±3.5, z = ±4.
  const q = Math.PI / 2;
  assert.deepEqual(key(framePieces(EDGE)), key([
    ...[-3.5, 3.5].flatMap((x) => [-4, 4].map((z) => ({ state: "edge-corner", x, z, turn: 0 }))),
    { state: "edge", x: -3.5, z: -2.5, turn: 0 }, { state: "gap", x: -3.5, z: 0, turn: 0 }, { state: "edge", x: -3.5, z: 2.5, turn: 0 },
    ...[-2, 0, 2].map((x) => ({ state: "edge", x, z: -4, turn: -q })),
    ...[-2.5, -0.5, 1.5].map((z) => ({ state: "edge", x: 3.5, z, turn: Math.PI })),
    { state: "edge-corner", x: 3.5, z: 3, turn: Math.PI },
    ...[-2, 0, 2].map((x) => ({ state: "edge", x, z: 4, turn: q })),
  ]));
});

test("a run is run, run, opening, run, run along z, each piece a pitch from the last, centred", () => {
  assert.deepEqual(key(runPieces(EDGE).pieces), key([
    { state: "edge", x: 0, z: -4.5, turn: 0 }, { state: "edge", x: 0, z: -2.5, turn: 0 },
    { state: "gap", x: 0, z: 0, turn: 0 },
    { state: "edge", x: 0, z: 2.5, turn: 0 }, { state: "edge", x: 0, z: 4.5, turn: 0 },
  ]));
  assert.equal(runPieces(EDGE).total, 11);
});
