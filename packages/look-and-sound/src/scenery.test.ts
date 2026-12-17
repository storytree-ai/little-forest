import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { Raycaster, Texture, Vector3 } from "three";

import { forestGap, GAP_WIDTH } from "@little-forest/animals/gap";
import { createMeadow, glade } from "@little-forest/meadow/meadow";

import type { Flattened } from "../art/flatten/checks.ts";
import { FLY_HEIGHT } from "./bees.ts";
import { CROWN_HEIGHT, CROWN_RADIUS, EMBLEM_AT } from "./emblem-tree.ts";
import { loadProxies, SHAPE_LAYER, type FlatSources } from "./flattened.ts";
import { edgeShrubs } from "./forest-edge.ts";
import { islandEdge } from "./island.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { buildScenery, PIECES, SCENERY_KINDS, sceneryPieces } from "./scenery.ts";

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

test("the scenery stands on the island, off her planting cells, off the way to the gap and out from under the emblem tree; the pines only beyond the far sides", () => {
  const { min, max } = glade(SIZE);
  const half = SIZE / 2;
  const gap = forestGap(SIZE);
  for (const piece of sceneryPieces(SIZE)) {
    const where = `a ${piece.kind} at (${piece.x.toFixed(2)}, ${piece.y.toFixed(2)})`;
    assert.ok(islandEdge(piece.x - half, piece.y - half) < -0.9, `${where} stands on the island, clear of its rim`);
    assert.ok(piece.x < min - 0.5 || piece.x > max + 0.5 || piece.y < min - 0.5 || piece.y > max + 0.5, `${where} keeps out of the glade`);
    assert.ok(!(piece.x < gap.x + 1 && piece.x > gap.outsideX - 3 && Math.abs(piece.y - gap.y) < GAP_WIDTH / 2 + 0.5), `${where} keeps off the way to the gap`);
    assert.ok(Math.hypot(piece.x - EMBLEM_AT.x, piece.y - EMBLEM_AT.y) > CROWN_RADIUS + 0.5, `${where} stands clear of the emblem tree`);
    if (piece.kind === "pine") assert.ok(piece.x < min - 0.5 || piece.y < min - 0.5, `${where} stands beyond a far side`);
  }
  // Out of the glade a tap plants where it lands, as it always has: on scenery that is forgiven, and nothing breaks.
  const meadow = createMeadow({ seed: 3 });
  for (const piece of sceneryPieces(SIZE)) assert.ok(meadow.plant(piece.x, piece.y) >= 0, `a seed goes in at the ${piece.kind}`);
});

test("scenery and the edge's shrubs are drawn as the flattened pieces, one instanced card and shape a piece", async () => {
  const flat = buildScenery(await sources(), SIZE);
  const placed = [...edgeShrubs(SIZE), ...sceneryPieces(SIZE)];
  for (const id of new Set(placed.map((piece) => piece.id))) {
    assert.equal(flat.cards.get(id)?.count, placed.filter((piece) => piece.id === id).length, `${id} drawn as many times as it is set out`);
    assert.equal(flat.shapes.get(id)?.count, flat.cards.get(id)?.count);
  }
  assert.equal(flat.group.children.length, new Set(placed.map((piece) => piece.id)).size * 2, "nothing else is drawn");
});

test("under the fixed camera no scenery or shrub hides an animal, the gap or the emblem tree", async () => {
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
