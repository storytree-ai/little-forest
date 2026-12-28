import { test } from "node:test";
import assert from "node:assert/strict";

import { SCENERY_KINDS } from "../../src/scenery.ts";
import { drawsInSoftware, facingTurn, framePieces, growthRow, herdOf, holdSteady, LINEUP_SCENERY, lineupShots, meadowSpread, renderShots, rowAlong, runPieces, SCENE_COUNTS, type Layout } from "./shots.ts";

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

test("the line-up refreshes reference/ with every asset at true scale, the small ones closer, and an in-game scene", () => {
  assert.deepEqual(lineupShots(), [
    { query: "view=lineup", file: "lineup.png" },
    { query: "view=lineup-close", file: "lineup-close.png" },
    { query: "view=scene", file: "scene.png" },
  ]);
});

test("the line-up stands a painted piece of every kind of the game's scenery beside the assets", () => {
  assert.deepEqual([...new Set(LINEUP_SCENERY.lineup)].sort(), [...SCENERY_KINDS].sort());
  assert.deepEqual(LINEUP_SCENERY["lineup-close"], ["bush", "fern", "boulder"], "the low ones beside the small assets, nearer");
});

test("the in-game scene holds the research pass's counts: about 50 animals and 300 plants", () => {
  const animals = SCENE_COUNTS.filter((count) => count.category === "animal").reduce((sum, count) => sum + count.count, 0);
  const plants = SCENE_COUNTS.filter((count) => count.category === "plant").reduce((sum, count) => sum + count.count, 0);
  assert.equal(animals, 50);
  assert.equal(plants, 300);
});

test("the in-game scene's short grass is lush, the one state the game draws", () => {
  assert.deepEqual(SCENE_COUNTS.filter((thing) => thing.kind === "grass-tuft").map((thing) => thing.state), ["lush"]);
});

// A modular edge's layout, as the forest edge's gap declared it before it went (ADR-0036 D3): the edge tiles every 2
// cells, the gap takes 3, the corner 1.
const EDGE: Layout = { pitch: { gap: 3, edge: 2, "edge-corner": 1 }, run: "edge", corner: "edge-corner", opening: "gap" };

test("an asset that declares a layout is shot in its frame and its run, in each tool's version", () => {
  const shots = renderShots("edge-gap", ["gap", "edge", "edge-corner"], EDGE);
  for (const tool of ["blender", "sculta"]) {
    for (const view of ["frame", "run"]) {
      const file = `edge-gap-${tool}-${view}.png`;
      assert.equal(shots.find((shot) => shot.file === file)?.query, `view=${view}&id=edge-gap&tool=${tool}`);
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

// Where a turn about y points a direction on the ground, as three.js turns it.
const pointed = (x: number, z: number, turn: number) => [x * Math.cos(turn) + z * Math.sin(turn), -x * Math.sin(turn) + z * Math.cos(turn)];

test("a flat state is turned so the way it faces looks at the camera, whatever turn the view would give it", () => {
  const spirit = { faces: { stand: "+X", side: "+Z" } } as const;
  for (const azimuth of [45, 20]) {
    const camera = [Math.sin((azimuth * Math.PI) / 180), Math.cos((azimuth * Math.PI) / 180)];
    for (const [state, x, z] of [["stand", 1, 0], ["side", 0, 1]] as const) {
      const [px, pz] = pointed(x, z, facingTurn(spirit, state, azimuth, 0.5));
      assert.ok(Math.abs(px! - camera[0]!) < 1e-9 && Math.abs(pz! - camera[1]!) < 1e-9, `${state} faces ${px}, ${pz}, not the camera at ${camera}`);
    }
  }
});

test("a state that is not flat keeps the turn the view gives it", () => {
  assert.equal(facingTurn({}, "default", 45, 0.5), 0.5);
  assert.equal(facingTurn({ faces: { stand: "+X" } }, "side", 45, 2.2), 2.2);
});

test("a browser drawing through OpenGL is refused, for it leaves things out of pictures; Vulkan and software are not", () => {
  // As Chrome names them on the Mint box (WEBGL_debug_renderer_info).
  assert.throws(() => holdSteady("ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 2060/PCIe/SSE2, OpenGL ES 3.2)"), /OpenGL ES 3\.2.*leaves things out/);
  assert.throws(() => holdSteady("ANGLE (NVIDIA Corporation, NVIDIA GeForce RTX 2060/PCIe/SSE2, OpenGL 4.5.0)"), /leaves things out/);
  holdSteady("ANGLE (NVIDIA, Vulkan 1.4.329 (NVIDIA NVIDIA GeForce RTX 2060 (0x00001E89)), NVIDIA)");
  holdSteady("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)");
});

test("a browser that draws in software is told from one that draws on the graphics card", () => {
  assert.equal(drawsInSoftware("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)"), true);
  assert.equal(drawsInSoftware("ANGLE (NVIDIA, Vulkan 1.4.329 (NVIDIA NVIDIA GeForce RTX 2060 (0x00001E89)), NVIDIA)"), false);
});
