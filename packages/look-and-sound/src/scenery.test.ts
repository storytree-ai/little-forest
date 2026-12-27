import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

import { type InstancedBufferAttribute, Raycaster, Texture, Vector3 } from "three";

import { createMeadow, glade, PLANT_SPREAD, type PlantKind } from "@little-forest/meadow/meadow";

import type { Flattened } from "../art/flatten/checks.ts";
import { FLY_HEIGHT } from "./bees.ts";
import { CROWN_HEIGHT, CROWN_RADIUS, EMBLEM_AT } from "./emblem-tree.ts";
import { loadProxies, SHAPE_LAYER, type FlatSources } from "./flattened.ts";
import { islandEdge } from "./island.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { buildScenery, floodClears, footprint, PIECES, SCENERY_KINDS, type SceneryPiece, sceneryPieces } from "./scenery.ts";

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

test("the scenery stands on the land, off her planting cells and out from under the emblem tree", () => {
  const { min, max } = glade(SIZE);
  const half = SIZE / 2;
  for (const piece of sceneryPieces(SIZE)) {
    const where = `a ${piece.kind} at (${piece.x.toFixed(2)}, ${piece.y.toFixed(2)})`;
    assert.ok(islandEdge(piece.x - half, piece.y - half) < -0.9, `${where} stands on the land, clear of its rim`);
    assert.ok(piece.x < min - 0.5 || piece.x > max + 0.5 || piece.y < min - 0.5 || piece.y > max + 0.5, `${where} keeps out of the glade`);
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
  for (const piece of pieces) assert.equal(footprint(piece).shelter, piece.kind === "pine" || piece.kind === "bush", `a rabbit shelters from rain by a bush or a tree (${piece.kind})`);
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

test("under the fixed camera no scenery hides an animal in the glade or the emblem tree", async () => {
  const stage = buildMeadowStage();
  stage.camera.updateMatrixWorld();
  const half = SIZE / 2;
  const { min, max } = glade(SIZE);
  const at = (x: number, height: number, y: number) => new Vector3(x - half, height, y - half);
  // Where an animal can be: over the glade, a rabbit's middle or a bee's flight; and the emblem tree.
  const watched: { what: string; point: Vector3 }[] = [];
  for (const height of [0.3, FLY_HEIGHT]) {
    for (let x = min + 0.5; x <= max - 0.5; x += 0.5) for (let y = min + 0.5; y <= max - 0.5; y += 0.5) watched.push({ what: "an animal", point: at(x, height, y) });
  }
  for (const height of [0.4, 1, CROWN_HEIGHT]) watched.push({ what: "the emblem tree", point: at(EMBLEM_AT.x, height, EMBLEM_AT.y) });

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

test("ADR-0040 D3 each piece of scenery dries as the ground under it goes to desert, and comes back as the ground does", async () => {
  const flat = buildScenery(await sources(), SIZE);
  const half = SIZE / 2;
  const desert = new Float32Array(SIZE * SIZE);
  const dry = (): void => flat.dry((x, z) => desert[Math.floor(z + half) * SIZE + Math.floor(x + half)]!);
  // How dry each piece is drawn, beside how far the ground it is drawn on has gone.
  const drawn = (): { is: number; ground: number }[] =>
    [...flat.cards.values()].flatMap((card) =>
      Array.from({ length: card.count }, (_, k) => {
        const [x, z] = [card.instanceMatrix.array[k * 16 + 12]!, card.instanceMatrix.array[k * 16 + 14]!];
        return { is: card.geometry.getAttribute("dryness").getX(k), ground: desert[Math.floor(z + half) * SIZE + Math.floor(x + half)]! };
      }),
    );
  const uploads = (): number => [...flat.cards.values()].reduce((sum, card) => sum + (card.geometry.getAttribute("dryness") as InstancedBufferAttribute).version, 0);
  assert.equal(drawn().length, sceneryPieces(SIZE).length);
  assert.ok(drawn().every(({ is }) => is === 0), "all green at first");

  // Half the land goes, and then comes back.
  for (const gone of [0.5, 1, 0.5, 0]) {
    for (let cell = 0; cell < desert.length; cell += 1) desert[cell] = cell % SIZE < half ? gone : 0;
    dry();
    const pieces = drawn();
    assert.ok(pieces.some(({ ground }) => ground === gone) && pieces.some(({ ground }) => ground === 0));
    for (const { is, ground } of pieces) assert.equal(is, ground);
    const sent = uploads();
    dry();
    assert.equal(uploads(), sent, "nothing is sent again while the ground is as it was");
  }
});

test("3.2 a flood clears the ferns and bushes the forest was set out with, slumping first, and nothing else of it", async () => {
  const flat = buildScenery(await sources(), SIZE);
  const pieces = sceneryPieces(SIZE);
  const soft = pieces.filter(({ kind }) => floodClears(kind));
  assert.deepEqual([...new Set(soft.map(({ kind }) => kind))].sort(), ["bush", "fern"]);
  flat.stand(() => 0.5);
  // How soaked each piece is drawn, and its size.
  const drawn = (): { id: string; soaked: number; size: number }[] =>
    [...flat.cards].flatMap(([id, card]) => Array.from({ length: card.count }, (_, k) => ({ id, soaked: card.geometry.getAttribute("soaked").getX(k), size: card.instanceMatrix.array[k * 16]! })));
  const clears = (id: string): boolean => /^(fern|bush)-/.test(id);
  let before = 0;
  for (const washed of [0.1, 0.5, 0.9]) {
    assert.equal(flat.flood(() => washed), 0, "none has gone yet");
    for (const { id, soaked, size } of drawn()) {
      assert.ok(size > 0);
      if (clears(id)) assert.ok(soaked > before && soaked < 1, `it slumps (${soaked})`);
      else assert.equal(soaked, 0, `${id} stands`);
    }
    before = Math.min(...drawn().filter(({ id }) => clears(id)).map(({ soaked }) => soaked));
  }
  flat.flood(() => 0);
  assert.ok(drawn().every(({ soaked }) => soaked === 0), "a short flood, and all are well again");
  // Half the land flooded for long.
  const gone = flat.flood((x) => (x < SIZE / 2 ? 1 : 0));
  assert.ok(gone >= soft.filter(({ x }) => x < SIZE / 2).length && gone <= soft.filter(({ x }) => x < SIZE / 2 + 0.5).length, "all in it, and any with its edge in it");
  assert.ok(gone > 0 && gone < soft.length);
  assert.equal(drawn().filter(({ size }) => size === 0).length, gone, "those are drawn no more, the rest are");
  assert.ok([...flat.shapes.values()].reduce((sum, shape) => sum + Array.from({ length: shape.count }, (_, k) => shape.instanceMatrix.array[k * 16]!).filter((size) => size === 0).length, 0) === gone, "nor cast a shadow");
});
