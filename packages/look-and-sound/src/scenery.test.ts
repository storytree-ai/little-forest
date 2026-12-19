import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

import { Raycaster, Texture, Vector3 } from "three";

import { forestGap, GAP_WIDTH } from "@little-forest/animals/gap";
import { createMeadow, glade, PLANT_SPREAD, type PlantKind } from "@little-forest/meadow/meadow";

import type { Flattened } from "../art/flatten/checks.ts";
import { FLY_HEIGHT } from "./bees.ts";
import { CROWN_HEIGHT, CROWN_RADIUS, EMBLEM_AT } from "./emblem-tree.ts";
import { loadProxies, SHAPE_LAYER, type FlatSources } from "./flattened.ts";
import { islandEdge } from "./island.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { buildScenery, footprint, PIECES, SCENERY_KINDS, type SceneryPiece, sceneryPieces } from "./scenery.ts";

const SIZE = 48;
const folder = new URL("../art/flattened/", import.meta.url);
const record = JSON.parse(readFileSync(new URL("flattened.json", folder), "utf8")) as Flattened;

async function sources(): Promise<FlatSources> {
  const bytes = readFileSync(new URL("proxies.glb", folder));
  const proxies = await loadProxies(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const pictures = new Map(record.pieces.map((piece) => [piece.id, { colour: new Texture(), normal: new Texture(), depth: new Texture() }]));
  return { record, pictures, proxies };
}

test("ADR-0031 each scenery piece is one of the kit's flattened pieces of its kind, at the density of Mick's pictures", () => {
  const pieces = sceneryPieces(SIZE);
  for (const kind of SCENERY_KINDS) {
    for (const id of PIECES[kind]) assert.equal(record.pieces.find((piece) => piece.id === id)?.kind, kind, `${id} is a flattened ${kind}`);
  }
  for (const piece of pieces) assert.ok(PIECES[piece.kind].includes(piece.id), `${piece.id} is a ${piece.kind}`);
  const count = (kind: string) => pieces.filter((piece) => piece.kind === kind).length;
  assert.ok(count("pine") >= 12, `pines enough for groves (${count("pine")})`);
  assert.ok(count("boulder") >= 5 && count("stone-heap") >= 3, "boulders and stone heaps");
  assert.ok(count("log") >= 2 && count("log") <= 4, "a few logs");
  assert.ok(count("fern") >= 8 && count("bush") >= 5, "ferns and low bushes");
  for (const kind of SCENERY_KINDS) assert.ok(new Set(pieces.filter((piece) => piece.kind === kind).map((piece) => piece.id)).size >= 2, `more than one ${kind} piece, for variety`);
});

test("the pines stand in small groves", () => {
  const pines = sceneryPieces(SIZE).filter((piece) => piece.kind === "pine");
  for (const pine of pines) {
    const near = pines.filter((other) => other !== pine && Math.hypot(other.x - pine.x, other.y - pine.y) < 1.8).length;
    assert.ok(near >= 1 && near <= 5, `the pine at (${pine.x.toFixed(1)}, ${pine.y.toFixed(1)}) has ${near} close neighbours`);
  }
});

test("the scenery is seeded and fixed: the same layout every time, whatever the meadow's seed, so a start-over keeps it", () => {
  assert.deepEqual(sceneryPieces(SIZE), sceneryPieces(SIZE));
  assert.equal(sceneryPieces.length, 1, "it takes the meadow's size alone, never its seed");
});

test("the scenery stands on the land, off her planting cells, off the way to the gap and out from under the emblem tree", () => {
  const { min, max } = glade(SIZE);
  const half = SIZE / 2;
  const gap = forestGap(SIZE);
  for (const piece of sceneryPieces(SIZE)) {
    const where = `a ${piece.kind} at (${piece.x.toFixed(2)}, ${piece.y.toFixed(2)})`;
    assert.ok(islandEdge(piece.x - half, piece.y - half) < -0.9, `${where} stands on the land, clear of its rim`);
    assert.ok(piece.x < min - 0.5 || piece.x > max + 0.5 || piece.y < min - 0.5 || piece.y > max + 0.5, `${where} keeps out of the glade`);
    assert.ok(!(piece.x < gap.x + 1 && piece.x > gap.outsideX - 3 && Math.abs(piece.y - gap.y) < GAP_WIDTH / 2 + 0.5), `${where} keeps off the way to the gap`);
    assert.ok(Math.hypot(piece.x - EMBLEM_AT.x, piece.y - EMBLEM_AT.y) > CROWN_RADIUS + 0.5, `${where} stands clear of the emblem tree`);
  }
});

test("no scenery piece stands inside another, and a tap on one plants on the free ground beside it, never in it", () => {
  const pieces = sceneryPieces(SIZE);
  const problems: string[] = [];
  pieces.forEach((a, k) => {
    for (const b of pieces.slice(k + 1)) {
      const apart = Math.hypot(a.x - b.x, a.y - b.y);
      if (apart < footprint(a).radius + footprint(b).radius) problems.push(`a ${a.kind} and a ${b.kind} at (${a.x.toFixed(1)}, ${a.y.toFixed(1)}) overlap`);
    }
  });
  assert.deepEqual(problems, []);
  for (const piece of pieces) assert.equal(footprint(piece).solid, piece.kind !== "fern", `the animals go round a ${piece.kind}${piece.kind === "fern" ? ", not a fern" : ""}`);
  const meadow = createMeadow({ seed: 3 });
  meadow.standStill(pieces.map(footprint));
  for (const piece of pieces) {
    const plant = meadow.plant(piece.x, piece.y);
    assert.ok(plant >= 0, `a seed goes in by the ${piece.kind}`);
    const apart = Math.hypot(meadow.flowerX[plant]! - piece.x, meadow.flowerY[plant]! - piece.y);
    assert.ok(apart >= footprint(piece).radius + PLANT_SPREAD[meadow.flowerKind[plant] as PlantKind] - 1e-4, `and not in the ${piece.kind}`);
  }
});

test("ADR-0032 D1 a fresh forest: trees stand in groves on every side of the glade, and run on past every edge of her screen", () => {
  const stage = buildMeadowStage();
  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const half = SIZE / 2;
  const { min, max } = glade(SIZE);
  const pines = sceneryPieces(SIZE).filter((piece) => piece.kind === "pine");
  const sides = [(p: SceneryPiece) => p.x < min, (p: SceneryPiece) => p.y < min, (p: SceneryPiece) => p.x > max, (p: SceneryPiece) => p.y > max];
  for (const side of sides) assert.ok(pines.filter(side).length >= 6, `pines beyond each side of the glade (${pines.filter(side).length})`);
  const screen = pines.map((pine) => new Vector3(pine.x - half, 0, pine.y - half).project(stage.camera));
  const inView = screen.filter((p) => Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1).length;
  assert.ok(inView >= 24, `${inView} pines stand in view: it opens on a forest`);
  // Past each edge of the screen, more forest: pines whose feet stand just beyond it, cut by it or hidden past it.
  const past = [(p: Vector3) => p.x < -1 && p.x > -1.5, (p: Vector3) => p.x > 1 && p.x < 1.5, (p: Vector3) => p.y < -1 && p.y > -1.6, (p: Vector3) => p.y > 1 && p.y < 1.6];
  for (const [k, beyond] of past.entries()) assert.ok(screen.filter((p) => beyond(p) && Math.abs(k < 2 ? p.y : p.x) < 1).length >= 2, `pines run on past the screen's ${["left", "right", "bottom", "top"][k]} edge`);
});

test("scenery is drawn as the flattened pieces, one instanced card and shape a piece", async () => {
  const flat = buildScenery(await sources(), SIZE);
  const placed = sceneryPieces(SIZE);
  for (const id of new Set(placed.map((piece) => piece.id))) {
    assert.equal(flat.cards.get(id)?.count, placed.filter((piece) => piece.id === id).length, `${id} drawn as many times as it is set out`);
    assert.equal(flat.shapes.get(id)?.count, flat.cards.get(id)?.count);
  }
  assert.equal(flat.group.children.length, new Set(placed.map((piece) => piece.id)).size * 2, "nothing else is drawn");
});

test("under the fixed camera no scenery hides an animal, the gap or the emblem tree", async () => {
  const stage = buildMeadowStage();
  stage.camera.updateMatrixWorld();
  const half = SIZE / 2;
  const { min, max } = glade(SIZE);
  const gap = forestGap(SIZE);
  const at = (x: number, height: number, y: number) => new Vector3(x - half, height, y - half);
  // Where an animal can be: over the glade, a rabbit's middle or a bee's flight, and along the way through the gap; and
  // the gap's own opening and the emblem tree.
  const watched: { what: string; point: Vector3 }[] = [];
  for (const height of [0.3, FLY_HEIGHT]) {
    for (let x = min + 0.5; x <= max - 0.5; x += 0.5) for (let y = min + 0.5; y <= max - 0.5; y += 0.5) watched.push({ what: "an animal", point: at(x, height, y) });
    for (let x = gap.outsideX; x <= gap.x + 0.5; x += 0.25) watched.push({ what: "an animal on the way to the gap", point: at(x, height, gap.y) });
  }
  for (const height of [0.4, 1, CROWN_HEIGHT]) watched.push({ what: "the emblem tree", point: at(EMBLEM_AT.x, height, EMBLEM_AT.y) });
  watched.push({ what: "the gap", point: at(gap.x, 0.6, gap.y) });

  const flat = buildScenery(await sources(), SIZE);
  flat.group.updateMatrixWorld(true);
  const shapes = [...flat.shapes.values()];
  // Seen from the point, toward the camera: whatever piece's shape the ray meets stands in front of it.
  const ray = new Raycaster();
  ray.layers.set(SHAPE_LAYER);
  const toCamera = stage.camera.getWorldDirection(new Vector3()).negate();
  const problems: string[] = [];
  for (const { what, point } of watched) {
    ray.set(point, toCamera);
    const hit = ray.intersectObjects(shapes, false)[0];
    if (hit !== undefined) problems.push(`${hit.object.name} hides ${what} at (${(point.x + half).toFixed(1)}, ${(point.z + half).toFixed(1)}, ${point.y.toFixed(2)})`);
  }
  assert.deepEqual([...new Set(problems)], []);
});

test("ADR-0032 D1 no hedge rings the glade like a garden: along each of its sides most of the way is open to the forest", () => {
  const { min, max } = glade(SIZE);
  const pieces = sceneryPieces(SIZE);
  const sides: { along: (s: SceneryPiece) => number; near: (s: SceneryPiece) => boolean }[] = [
    { along: (s) => s.y, near: (s) => s.x < min && s.x > min - 1.5 },
    { along: (s) => s.x, near: (s) => s.y < min && s.y > min - 1.5 },
    { along: (s) => s.y, near: (s) => s.x > max && s.x < max + 1.5 },
    { along: (s) => s.x, near: (s) => s.y > max && s.y < max + 1.5 },
  ];
  for (const side of sides) {
    const at = pieces.filter(side.near).map(side.along);
    // Each piece close by the side closes about a cell of it.
    let open = 0;
    for (let t = min + 0.05; t < max; t += 0.1) if (at.every((p) => Math.abs(p - t) > 0.5)) open += 0.1;
    assert.ok(open > (max - min) * 0.6, `${open.toFixed(1)} of ${max - min} cells along the side are open`);
  }
});

test("ADR-0036 D3 nothing at the forest's edge reads as a gateway: no arch is drawn, and no art for one is left to draw", () => {
  const exports = (JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as { exports: Record<string, string> }).exports;
  assert.equal("./forest-edge" in exports, false, "the game has no forest edge to build");
  const assets = new URL("../art/assets/", import.meta.url);
  const kinds = readdirSync(assets).map((id) => (JSON.parse(readFileSync(new URL(`${id}/asset.json`, assets), "utf8")) as { kind: string }).kind);
  assert.equal(kinds.includes("forest-edge"), false, "no accepted art of the gap's bushes and arch");
});
