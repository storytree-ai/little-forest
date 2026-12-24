import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { Color, InstancedMesh, Matrix4, Vector3, Quaternion } from "three";

import { createMeadow, DROWNING, FLOWER, LONG_GRASS, MEADOW_SIZE, PLANT_SPREAD, SHRUB, TREE, type Meadow } from "@little-forest/meadow/meadow";
import { waterDistance } from "@little-forest/meadow/water";

import { islandEdge } from "./island.ts";
import { loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { buildMeadowPlants, HARM_TINT, type MeadowPlants } from "./meadow-plants.ts";
import { bareAt, buildMeadowStage } from "./meadow-stage.ts";
import { sceneryPieces } from "./scenery.ts";
import type { Flattened } from "../art/flatten/checks.ts";

function placed(mesh: InstancedMesh, index: number): { position: Vector3; scale: Vector3 } {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  const position = new Vector3();
  const scale = new Vector3();
  matrix.decompose(position, new Quaternion(), scale);
  // Read off the matrix's columns: decompose reports a tuft drawn at no size at all as full size.
  return { position, scale: scale.setFromMatrixScale(matrix) };
}

// The kinds the art factory draws: a flower, a shrub and a tree.
const PLANT_KINDS = [FLOWER, SHRUB, TREE] as const;

// The meadow's plants drawn with the code-drawn placeholders, or with the art factory's flower, shrub and tree.
async function drawn(meadow: Meadow, art = false): Promise<MeadowPlants> {
  const plants = buildMeadowPlants(meadow, await loadArtKinds(art ? ["flower", "shrub", "round-tree"].map(asset) : []), buildMeadowStage().ramp);
  plants.update(meadow);
  return plants;
}

function asset(id: string): { record: ArtRecord; glb: ArrayBuffer } {
  const folder = new URL(`../art/assets/${id}/`, import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(new URL(record.versions[record.drawn].glb.file, folder));
  return { record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
}

// Where a plant is drawn: its position and scale in its mesh.
function plantAt(plants: MeadowPlants, flower: number): { position: Vector3; scale: Vector3 } {
  const { mesh, index } = plants.drawnAt(flower);
  return placed(mesh, index);
}

test("2.1 grass tufts draw as one instanced mesh, a tuft per cell, taller where the grass is lusher", async () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  meadow.ground.fill(1);
  meadow.water.fill(0.55);
  meadow.sun.fill(0.6);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = 0.08 + (0.9 * cell) / meadow.grass.length;
  const plants = await drawn(meadow);
  assert.ok([plants.tufts, plants.mounds, plants.cracks, plants.growing].every((part) => plants.group.children.includes(part)), "tufts, the soil she planted in, cracked ground and what grows");
  assert.equal(plants.tufts.count, meadow.grass.length, "a tuft per cell");
  const heights = Array.from(meadow.grass, (_, cell) => placed(plants.tufts, cell).scale.y);
  // Off the dirt patches, where tufts stand at all.
  const standing = heights.filter((height) => height > 0);
  assert.ok(standing.length > heights.length / 2, "most of the cells have grass standing");
  for (let k = 1; k < standing.length; k += 1) assert.ok(standing[k]! > standing[k - 1]!, "lusher grass stands taller");
  const tuft = placed(plants.tufts, 3 * 8 + 5).position;
  assert.ok(Math.abs(tuft.x - (5.5 - 4)) < 0.5 && Math.abs(tuft.z - (3.5 - 4)) < 0.5, "a tuft stands in its own cell");
});

test("ADR-0032 D3 each kind she plants is drawn from the art factory's own asset, stage by stage", async () => {
  const meadow = createMeadow({ seed: 2, size: 24 });
  const planted = PLANT_KINDS.flatMap((kind, k) =>
    [0, 0.6, 1].map((growth, g) => {
      const plant = meadow.plant(3.5 + 7 * k, 4.5 + 7 * g, kind);
      meadow.flowerGrowth[plant] = growth;
      return plant;
    }),
  );
  const plants = await drawn(meadow, true);
  const states = planted.map((plant) => plants.drawnAt(plant).mesh.name);
  assert.deepEqual(states.slice(3), ["shrub/sprout", "shrub/young", "shrub/grown", "tree/sapling", "tree/young", "tree/grown"]);
  assert.deepEqual(states.slice(0, 2), ["flower/seedling", "flower/bud"]);
  assert.match(states[2]!, /^flower\/bloom(-pink|-violet)?$/, "a flower opens into one of its blooms");
  for (const plant of planted) assert.equal(plants.drawnAt(plant).mesh.userData.fromAsset, true, `${plants.drawnAt(plant).mesh.name} is the art factory's`);
  for (const plant of planted) {
    const where = plantAt(plants, plant).position;
    assert.ok(Math.abs(where.x - (meadow.flowerX[plant]! - 12)) < 1e-6 && Math.abs(where.z - (meadow.flowerY[plant]! - 12)) < 1e-6, "each stands where it was planted");
  }
  const drawnCount = plants.meshes.reduce((sum, mesh) => sum + mesh.count, 0);
  assert.equal(drawnCount, planted.length, "each drawn once");
  assert.ok(plants.meshes.every((mesh) => plants.growing.children.includes(mesh)) && plants.meshes.length <= 16, `one instanced mesh per kind and stage (${plants.meshes.length})`);
});

test("ADR-0032 D3 what she plants grows in sight: from a small first sprout up through its stages to full size, never jumping", async () => {
  const meadow = createMeadow({ seed: 2, size: 24 });
  const plants = PLANT_KINDS.map((kind, k) => meadow.plant(4.5 + 7 * k, 12.5, kind));
  const drawing = await drawn(meadow, true);
  const heightOf = (plant: number): number => {
    const { mesh, index } = drawing.drawnAt(plant);
    mesh.geometry.computeBoundingBox();
    return placed(mesh, index).scale.y * mesh.geometry.boundingBox!.max.y;
  };
  const full: number[] = [];
  for (const [k, plant] of plants.entries()) {
    const heights: number[] = [];
    for (let step = 0; step <= 200; step += 1) {
      meadow.flowerGrowth[plant] = step / 200;
      drawing.update(meadow);
      heights.push(heightOf(plant));
    }
    const top = heights.at(-1)!;
    full.push(top);
    assert.ok(heights[0]! < top / 3, `kind ${k} starts as a small sprout (${heights[0]!.toFixed(2)} of ${top.toFixed(2)} cells)`);
    assert.ok(heights[0]! > 0.18, `that shows over its mound of dug soil, 0.15 cells tall, from the start (${heights[0]!.toFixed(2)})`);
    for (let step = 1; step < heights.length; step += 1) {
      assert.ok(heights[step]! >= heights[step - 1]! - 1e-6, `kind ${k} never shrinks as it grows (step ${step})`);
      assert.ok(heights[step]! - heights[step - 1]! < top * 0.05, `kind ${k} grows smoothly, even as one stage gives way to the next (step ${step}: ${heights[step - 1]!.toFixed(3)} to ${heights[step]!.toFixed(3)})`);
    }
  }
  const [flower, shrub, tree] = full;
  assert.ok(flower! > 0.5, `a flower in bloom stands well above the grass, bigger than the old little daisy's head (${flower!.toFixed(2)} cells)`);
  assert.ok(flower! < shrub! && shrub! < tree!, `a shrub grows taller than a flower, a tree tallest (${full.map((h) => h.toFixed(2))})`);
});

test("ADR-0038 D3 long grass grows in sight, low beside a shrub, each clump turned and sized its own way", async () => {
  const meadow = createMeadow({ seed: 2, size: 24 });
  const clumps = [meadow.plant(4.5, 4.5, LONG_GRASS), meadow.plant(10.5, 4.5, LONG_GRASS)];
  const shrub = meadow.plant(16.5, 4.5, SHRUB);
  for (const plant of [...clumps, shrub]) meadow.flowerGrowth[plant] = 1;
  const drawing = await drawn(meadow, true);
  const heightOf = (plant: number): number => {
    const { mesh, index } = drawing.drawnAt(plant);
    mesh.geometry.computeBoundingBox();
    return placed(mesh, index).scale.y * mesh.geometry.boundingBox!.max.y;
  };
  assert.equal(drawing.drawnAt(clumps[0]!).mesh.name, "long-grass/long");
  const [a, b] = clumps.map(heightOf);
  assert.ok(a! > 0.3 && a! < heightOf(shrub), `long grass stands over the tufts, under a shrub (${a!.toFixed(2)} against ${heightOf(shrub).toFixed(2)})`);
  assert.notEqual(a, b, "no two clumps alike");
  meadow.flowerGrowth[clumps[0]!] = 0;
  drawing.update(meadow);
  assert.equal(drawing.drawnAt(clumps[0]!).mesh.name, "long-grass/short");
  assert.ok(heightOf(clumps[0]!) < a!, "and it comes up small");
});

test("ADR-0038 D3 a grown tree stands clearly smaller than the pines, a grown shrub smaller than it was, each on a footprint its size", async () => {
  const meadow = createMeadow({ seed: 2, size: 24 });
  const plants = PLANT_KINDS.map((kind, k) => meadow.plant(4.5 + 7 * k, 12.5, kind));
  for (const plant of plants) meadow.flowerGrowth[plant] = 1;
  const drawing = await drawn(meadow, true);
  const grown = plants.map((plant) => {
    const { mesh, index } = drawing.drawnAt(plant);
    mesh.geometry.computeBoundingBox();
    const box = mesh.geometry.boundingBox!;
    const scale = placed(mesh, index).scale.y;
    return { height: scale * box.max.y, across: (scale * Math.max(box.max.x - box.min.x, box.max.z - box.min.z)) / 2 };
  });
  const record = JSON.parse(readFileSync(new URL("../art/flattened/flattened.json", import.meta.url), "utf8")) as Flattened;
  const pineHeight = (id: string): number => record.pieces.find((piece) => piece.id === id)!.cells[1];
  const pines = sceneryPieces(MEADOW_SIZE).filter((piece) => piece.kind === "pine").map((pine) => pineHeight(pine.id) * pine.scale);
  const shortest = Math.min(...pines);
  const [shrub, tree] = [grown[SHRUB]!, grown[TREE]!];
  assert.ok(tree.height < 0.75 * shortest, `a grown tree (${tree.height.toFixed(2)} cells) stands clearly under the shortest pine (${shortest.toFixed(2)})`);
  assert.ok(shrub.height < 0.9, `a grown shrub (${shrub.height.toFixed(2)} cells) stands smaller than the 1.04 it grew to`);
  for (const kind of [SHRUB, TREE] as const) {
    const ratio = PLANT_SPREAD[kind] / grown[kind]!.across;
    assert.ok(ratio > 0.6 && ratio < 1, `kind ${kind}'s footprint (${PLANT_SPREAD[kind]}) matches its grown crown (${grown[kind]!.across.toFixed(2)} cells round its root)`);
  }
});

test("ADR-0032 D3 her flowers open in all the bloom's colours, each keeping its own", async () => {
  const meadow = createMeadow({ seed: 2, size: 24 });
  const flowers = Array.from({ length: 30 }, (_, k) => {
    const flower = meadow.plant(2.5 + (k % 6) * 3, 2.5 + Math.floor(k / 6) * 3, FLOWER);
    meadow.flowerGrowth[flower] = 1;
    return flower;
  });
  const plants = await drawn(meadow, true);
  const blooms = flowers.map((flower) => plants.drawnAt(flower).mesh.name);
  assert.deepEqual([...new Set(blooms)].sort(), ["flower/bloom", "flower/bloom-pink", "flower/bloom-violet"]);
  // The first dies, on cracked ground: the last takes its place in the pool.
  meadow.flowerHealth[0] = 0;
  meadow.cracked[Math.floor(meadow.flowerY[0]!) * meadow.size + Math.floor(meadow.flowerX[0]!)] = 1;
  meadow.water.fill(0.05);
  meadow.tick();
  plants.update(meadow);
  const moved = flowers.at(-1)!;
  assert.equal(meadow.flowerX[0], 2.5 + (29 % 6) * 3, "a death moves the last flower into its place in the pool");
  assert.equal(plants.drawnAt(0).mesh.name, blooms[moved], "and it keeps its colour");
});

test("2.2 only what she sowed stands in a mound of dug soil; wild sprouts stand in the grass", async () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  const hers = meadow.plant(1.5, 2.5);
  const wild = meadow.plant(4.5, 4.5, FLOWER);
  const alsoHers = meadow.plant(6.5, 1.5);
  meadow.flowerSown[wild] = 0;

  const plants = await drawn(meadow);
  assert.equal(plants.meshes.reduce((sum, mesh) => sum + mesh.count, 0), 3, "every plant is drawn");
  assert.equal(plants.mounds.count, 2, "but only hers in a mound");
  const mounds = [0, 1].map((mound) => placed(plants.mounds, mound).position);
  assert.deepEqual(mounds, [plantAt(plants, hers).position, plantAt(plants, alsoHers).position], "each under one of hers");
});

test("4.1 a plant she taps wiggles in place and settles back, never moved or shrunk", async () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  const flower = meadow.plant(3.5, 3.5);
  const plants = await drawn(meadow);
  plants.update(meadow, 10);
  const matrixOf = (): Matrix4 => {
    const { mesh, index } = plants.drawnAt(flower);
    const matrix = new Matrix4();
    mesh.getMatrixAt(index, matrix);
    return matrix;
  };
  const still = matrixOf();

  plants.wiggle(flower, 10);
  assert.ok(plants.wiggling(10.1));
  plants.update(meadow, 10.1);
  const moving = matrixOf();
  assert.ok(!moving.equals(still), "it wiggles");
  const position = new Vector3();
  moving.decompose(position, new Quaternion(), new Vector3());
  assert.ok(Math.abs(position.x - (3.5 - 4)) < 1e-6 && Math.abs(position.z - (3.5 - 4)) < 1e-6, "rooted where it was");

  assert.equal(plants.wiggling(12), false);
  plants.update(meadow, 12);
  assert.ok(matrixOf().equals(still), "and settles back as it was");
  assert.equal(meadow.flowerCount, 1);
});

function lean(plants: MeadowPlants, flower: number): number {
  const { mesh, index } = plants.drawnAt(flower);
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  const up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion().setFromRotationMatrix(matrix.extractRotation(matrix)));
  return Math.acos(Math.min(1, up.y));
}

test("3.2 and 3.3 a drooping or wilting plant leans and fades into its harm's colour as its health falls", async () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  const well = meadow.plant(1.5, 1.5);
  const drowning = meadow.plant(4.5, 4.5);
  const wilting = meadow.plant(6.5, 6.5);
  meadow.water[4 * 8 + 4] = 1;
  meadow.water[6 * 8 + 6] = 0;
  meadow.restWater[6 * 8 + 6] = 0;
  for (let t = 0; t < 120; t += 1) meadow.tick();
  assert.equal(meadow.harm(drowning), DROWNING);
  const plants = await drawn(meadow);
  const tint = (flower: number) => {
    const { mesh, index } = plants.drawnAt(flower);
    return [mesh.instanceColor!.getX(index), mesh.instanceColor!.getY(index), mesh.instanceColor!.getZ(index)];
  };
  const leanAt: number[] = [];
  const fade: number[] = [];
  for (let t = 0; t < 200; t += 1) {
    meadow.tick();
    plants.update(meadow);
    if (t % 50 === 0) {
      leanAt.push(lean(plants, drowning));
      const [r, g, b] = tint(drowning);
      fade.push(Math.hypot(r! - HARM_TINT[DROWNING]!.r, g! - HARM_TINT[DROWNING]!.g, b! - HARM_TINT[DROWNING]!.b));
    }
  }
  assert.ok(meadow.flowerHealth[drowning]! < 0.6);
  assert.ok(lean(plants, well) < 1e-6, "a healthy plant stands straight");
  for (let k = 1; k < leanAt.length; k += 1) {
    assert.ok(leanAt[k]! > leanAt[k - 1]!, `it leans further as its health falls (${leanAt.map((a) => a.toFixed(2))})`);
    assert.ok(fade[k]! <= fade[k - 1]! + 1e-6, "and wears more of its harm's colour");
  }
  assert.ok(lean(plants, wilting) > 0.05, "a wilting plant leans too");
  assert.notDeepEqual(tint(wilting), tint(drowning), "drooping in a puddle and wilting in drought look different");
  assert.notDeepEqual(tint(well), tint(drowning));
});

test("3.3 a flower whose ground is drying is seen to droop within seconds: it leans well over and browns, long before it dies", async () => {
  const meadow = createMeadow({ seed: 2, size: 8, flowering: false, growing: false, landWater: false });
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  const flower = meadow.plant(4.5, 4.5);
  meadow.flowerGrowth[flower] = 1;
  while (meadow.flowerHealth[flower] === 1) meadow.tick();
  for (let t = 0; t < 100; t += 1) meadow.tick();
  const plants = await drawn(meadow);
  assert.ok(lean(plants, flower) > 0.35, `ten seconds on it leans well over (${lean(plants, flower).toFixed(2)})`);
  const { mesh, index } = plants.drawnAt(flower);
  assert.ok(mesh.instanceColor!.getZ(index) < 0.6, "and has browned");
  assert.ok(meadow.flowerHealth[flower]! > 0.8, "with most of its life left for rain to save");
  // Leaning across her view, not toward it, which from above would hardly show.
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  const top = new Vector3(0, 1, 0).applyQuaternion(new Quaternion().setFromRotationMatrix(matrix.extractRotation(matrix)));
  assert.ok(Math.abs(top.x + top.z) < 1e-6 && Math.abs(top.x - top.z) > 0.3, `it leans across the screen (${top.toArray().map((v) => v.toFixed(2))})`);
  while (meadow.flowerHealth[flower]! > 0.5) meadow.tick();
  plants.update(meadow);
  assert.equal(plants.drawnAt(flower).mesh.name, "flower/wilt", "then it hangs its head, faded, in the flower's own wilted art");
  meadow.switchTo("rain");
  for (let t = 0; t < 100; t += 1) meadow.tick();
  plants.update(meadow);
  assert.match(plants.drawnAt(flower).mesh.name, /^flower\/bloom/, "and rain brings its bloom back");
  assert.ok(lean(plants, flower) < 1e-6, "upright");
});

test("ADR-0032 D1 no grass tuft stands on a dirt patch, and one stands on the grass between", async () => {
  const meadow = createMeadow({ seed: 2 });
  // Green, short of hiding the patches.
  meadow.ground.fill(0.85);
  const plants = await drawn(meadow);
  let [onDirt, onGrass] = [0, 0];
  for (let cell = 0; cell < meadow.grass.length; cell += 1) {
    const { position, scale } = placed(plants.tufts, cell);
    if (islandEdge(position.x, position.z) > -1) continue;
    const bare = bareAt(position.x, position.z);
    if (bare > 0.5) (onDirt += 1), assert.equal(scale.y, 0, `no tuft on the dirt at ${position.x.toFixed(1)}, ${position.z.toFixed(1)}`);
    const dry = waterDistance(meadow.pools, position.x + meadow.size / 2, position.z + meadow.size / 2) > 0.05;
    if (bare < 0.05 && dry && meadow.ground[cell]! >= 0.85) (onGrass += 1), assert.ok(scale.y > 0, "a tuft on the green ground, out of the water");
  }
  assert.ok(onDirt > 20 && onGrass > 500, `dirt (${onDirt}) and grass (${onGrass}) both`);
});

test("ADR-0032 grass tufts grow on the ground she greens and go as it browns", async () => {
  const meadow = createMeadow({ seed: 2 });
  const plants = await drawn(meadow);
  const standing = () => Array.from(meadow.grass, (_, cell) => placed(plants.tufts, cell).scale.y > 0);
  meadow.ground.fill(0);
  plants.update(meadow);
  assert.equal(standing().filter(Boolean).length, 0, "no tuft on ground gone brown");
  const [x, y] = [20.5, 22.5];
  meadow.green(x, y);
  plants.update(meadow);
  const cell = Math.floor(y) * meadow.size + Math.floor(x);
  assert.ok(standing()[cell], "a tuft stands where she greened it");
  meadow.ground.fill(1);
  plants.update(meadow);
  const ashore = standing().filter(Boolean).length;
  assert.ok(ashore > meadow.grass.length / 2, `and on all the land once it is green (${ashore})`);
});

test("3.2 and 3.3 tufts sink under a puddle, and cracked ground shows its cracks", async () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  meadow.ground.fill(1);
  // Two cells of grass, off the dirt patches: one under a puddle and one not.
  const grassy = Array.from(meadow.grass, (_, cell) => cell).filter((cell) => bareAt((cell % 8) + 0.5 - 4, Math.floor(cell / 8) + 0.5 - 4) === 0);
  const [wet, dry] = [grassy[0]!, grassy.at(-1)!];
  meadow.puddle[wet] = 1;
  meadow.cracked[5 * 8 + 5] = 1;
  meadow.cracked[5 * 8 + 6] = 1;
  const plants = await drawn(meadow);
  assert.ok(placed(plants.tufts, wet).scale.y < 0.02, "no grass stands up out of a puddle");
  assert.ok(placed(plants.tufts, dry).scale.y > 0.1);
  assert.ok(plants.group.children.includes(plants.cracks));
  assert.equal(plants.cracks.count, 2, "cracks on each cracked cell");
  const at = placed(plants.cracks, 0).position;
  assert.ok(Math.abs(at.x - (5.5 - 4)) < 1e-6 && Math.abs(at.z - (5.5 - 4)) < 1e-6);
  // Turned to desert, the sand buries them, and no grass stands in it.
  meadow.desert[5 * 8 + 5] = 1;
  plants.update(meadow);
  assert.equal(plants.cracks.count, 1, "no cracks show in a desert");
  assert.equal(placed(plants.tufts, 5 * 8 + 5).scale.y, 0, "nor any tuft");
  meadow.cracked.fill(0);
  plants.update(meadow);
  assert.equal(plants.cracks.count, 0, "and none once it is mended");
});

test("the mounds of soil she plants in wear the pine-kit pictures' colours", async () => {
  // ADR-0030 D1: the kit family, softer and less saturated than the earlier bright browns, so where she planted sits
  // among the flattened kit pieces. What grows in them is the art factory's, held to its palette by its own checks.
  const palette = JSON.parse(readFileSync(new URL("../art/palette.json", import.meta.url), "utf8")) as { kit: string[]; colours: Record<string, string> };
  const named = (r: number, g: number, b: number): string =>
    Object.keys(palette.colours).find((name) => {
      const c = new Color(palette.colours[name]);
      return Math.abs(c.r - r) + Math.abs(c.g - g) + Math.abs(c.b - b) < 0.01;
    }) ?? `unnamed ${r.toFixed(3)},${g.toFixed(3)},${b.toFixed(3)}`;
  const meadow = createMeadow({ seed: 2, size: 8 });
  meadow.plant(1.5, 2.5);
  const plants = await drawn(meadow);
  const colour = plants.mounds.geometry.getAttribute("color");
  const mound = new Set(Array.from({ length: colour.count }, (_, i) => named(colour.getX(i), colour.getY(i), colour.getZ(i))));
  assert.deepEqual([...mound].filter((name) => !palette.kit.includes(name)), [], "its mound in the kit's soils");
});

test("ADR-0032 no grass tuft stands in the water, but tufts stand on its banks; and in her hole they come back once she starts over", async () => {
  const meadow = createMeadow({ seed: 5 });
  meadow.ground.fill(1);
  const plants = await drawn(meadow);
  assert.ok(meadow.lower(24.5, 24.5) && meadow.lower(24.5, 24.5));
  meadow.rain(24.5, 24.5);
  for (let tick = 0; tick < 100; tick += 1) meadow.tick();
  plants.update(meadow);
  const half = meadow.size / 2;
  let [inWater, onBank] = [0, 0];
  for (let cell = 0; cell < meadow.grass.length; cell += 1) {
    const { position, scale } = placed(plants.tufts, cell);
    const away = waterDistance(meadow.pools, position.x + half, position.z + half);
    if (away < 0) {
      inWater += 1;
      assert.ok(scale.y < 0.02, `no tuft stands in the water (cell ${cell})`);
    } else if (away < 1 && scale.y > 0.1) onBank += 1;
  }
  assert.ok(inWater >= 3 && onBank >= 3, `tufts in the water hidden (${inWater}), on its banks standing (${onBank})`);
  meadow.reset(5);
  meadow.ground.fill(1);
  plants.update(meadow);
  assert.ok(placed(plants.tufts, 24 * meadow.size + 24).scale.y > 0.1, "with the water gone, grass stands there again");
});
