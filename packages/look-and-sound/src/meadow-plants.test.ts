import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { Color, InstancedMesh, Matrix4, Vector3, Quaternion } from "three";

import { createMeadow, DROWNING, FLOWER, LONG_GRASS, MEADOW_SIZE, PLANT_SPREAD, SHRUB, TREE, type Meadow } from "@little-forest/meadow/meadow";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { waterDistance } from "@little-forest/meadow/water";

import { islandEdge } from "./island.ts";
import { loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { buildMeadowPlants, drawnScale, type MeadowPlants, tuftBreadth, tuftHeight, TUFT_LEAST } from "./meadow-plants.ts";
import { bareAt, buildMeadowStage, CRACKS_OPEN, SHORT_GREEN, grassGreen, GROUND_PALETTE } from "./meadow-stage.ts";
import { footprint, sceneryPieces, sceneryRound } from "./scenery.ts";
import { placeThought, POP_SECONDS, THOUGHT_KIND } from "./thoughts.ts";
import { buildWeather, CLOUD_KIND, GATHER_SECONDS, SUN_KIND } from "./weather.ts";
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

// The meadow's plants drawn with the code-drawn placeholders, or with the art factory's own assets.
async function drawn(meadow: Meadow, art = false): Promise<MeadowPlants> {
  const plants = buildMeadowPlants(meadow, await loadArtKinds(art ? ["flower", "shrub", "round-tree", "long-grass", "grass-tuft"].map(asset) : []), buildMeadowStage().ramp);
  plants.update(meadow);
  return plants;
}

function asset(id: string): { record: ArtRecord; glb: ArrayBuffer } {
  const folder = new URL(`../art/assets/${id}/`, import.meta.url);
  const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
  const bytes = readFileSync(new URL(record.versions[record.drawn].glb.file, folder));
  return { record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
}

// How tall a plant's drawn model is, its moving parts with it.
function modelHeight(mesh: InstancedMesh): number {
  const parts = (mesh.userData.parts ?? {}) as Record<string, InstancedMesh>;
  return Math.max(...[mesh, ...Object.values(parts)].map(({ geometry }) => {
    geometry.computeBoundingBox();
    return geometry.boundingBox!.max.y;
  }));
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
  assert.ok([plants.tufts, plants.growing].every((part) => plants.group.children.includes(part)), "tufts and what grows");
  assert.equal(plants.tufts.count, meadow.grass.length, "a tuft per cell");
  const heights = Array.from(meadow.grass, (_, cell) => placed(plants.tufts, cell).scale.y);
  // Off the dirt patches, where tufts stand at all; each has a little height of its own, so they are taken a dozen at a time.
  const standing = heights.filter((height) => height > 0);
  assert.ok(standing.length > heights.length / 2, "most of the cells have grass standing");
  const dozens = Array.from({ length: Math.floor(standing.length / 12) }, (_, k) => standing.slice(k * 12, k * 12 + 12).reduce((sum, height) => sum + height, 0));
  for (let k = 1; k < dozens.length; k += 1) assert.ok(dozens[k]! > dozens[k - 1]!, "lusher grass stands taller");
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
    return placed(mesh, index).scale.y * modelHeight(mesh);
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
    assert.ok(heights[0]! > 0.18, `that shows from the start (${heights[0]!.toFixed(2)})`);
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

for (const [name, kind] of [["shrub", SHRUB], ["tree", TREE]] as const) test(`ADR-0045 D1 each ${name} is turned its own way, and keeps it as it grows, so a patch of them is not one stamp repeated`, async () => {
  const meadow = createMeadow({ seed: 2, size: 24 });
  const patch = [4.5, 10.5, 16.5].map((x) => meadow.plant(x, 4.5, kind));
  const drawing = await drawn(meadow, true);
  const turnOf = (plant: number): number => {
    const { mesh, index } = drawing.drawnAt(plant);
    const matrix = new Matrix4();
    mesh.getMatrixAt(index, matrix);
    const front = new Vector3().setFromMatrixColumn(matrix, 0);
    assert.ok(Math.abs(front.y) < 1e-6, "a well one stands upright");
    return Math.atan2(front.z, front.x);
  };
  const turns = patch.map(turnOf);
  for (const [a, b] of [[0, 1], [1, 2], [0, 2]] as const) assert.ok(Math.abs(turns[a]! - turns[b]!) > 0.05, `turned apart (${turns.map((turn) => turn.toFixed(2)).join(", ")})`);
  for (const plant of patch) meadow.flowerGrowth[plant] = 1;
  drawing.update(meadow);
  patch.forEach((plant, k) => assert.ok(Math.abs(turnOf(plant) - turns[k]!) < 1e-5, "the same way full grown"));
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

test("a plant's drawn scale is how much bigger than its asset the game draws it full grown in that state", async () => {
  const meadow = createMeadow({ seed: 2, size: 24 });
  const grown = PLANT_KINDS.map((kind, k) => meadow.plant(4.5 + 7 * k, 12.5, kind));
  for (const plant of grown) meadow.flowerGrowth[plant] = 1;
  const plants = await drawn(meadow, true);
  for (const plant of grown) {
    const [art, state] = plants.drawnAt(plant).mesh.name.split("/") as [string, string];
    assert.ok(Math.abs(drawnScale(art, state) - plantAt(plants, plant).scale.y) < 1e-6, `${art}/${state}`);
  }
  assert.equal(drawnScale("rabbit", "default"), 1, "what is no plant is drawn at its own size");
});

test("a thought bubble's drawn scale is how much bigger than its asset the game draws it, once it has popped up", () => {
  const drawnAt = new Vector3().setFromMatrixScale(placeThought(new Matrix4(), 0, 1, 0, POP_SECONDS, 0));
  for (const picture of ["grass", "water", "bowl"]) assert.ok(Math.abs(drawnScale(THOUGHT_KIND, picture) - drawnAt.y) < 1e-6, picture);
});

test("the rain cloud's drawn scale is the middle size of the six the game draws, which the style sheet gives", () => {
  const weather = buildWeather();
  for (let t = 0; t <= GATHER_SECONDS + 0.2; t += 1 / 30) weather.update(t, true);
  const sizes = weather.clouds.children.map((cloud) => cloud.scale.z);
  const [least, most] = [Math.min(...sizes), Math.max(...sizes)];
  assert.ok(Math.abs(drawnScale(CLOUD_KIND, "default") - (least + most) / 2) < 1e-6, `${drawnScale(CLOUD_KIND, "default")} of ${least} to ${most}`);
  const sheet = readFileSync(new URL("../art/style-sheet.md", import.meta.url), "utf8");
  assert.ok(sheet.includes(`six clouds at ${least} to ${most} times`), `${least} to ${most} times`);
});

test("the sun is made as big as the game draws it, so the line-up shows it true", async () => {
  const weather = buildWeather(await loadArtKinds([asset("sun")]));
  weather.group.updateMatrixWorld(true);
  assert.equal(weather.face.children.length, 2, "its rays and its face");
  for (const mesh of weather.face.children) assert.ok(Math.abs(mesh.getWorldScale(new Vector3()).y - drawnScale(SUN_KIND, "default")) < 1e-6, `drawn at ${mesh.getWorldScale(new Vector3()).y}`);
});

test("4.1 a plant she taps wiggles in place and settles back, never moved or shrunk", async () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  const flower = meadow.plant(3.5, 3.5);
  const plants = await drawn(meadow);
  plants.update(meadow, 10);
  // Where it stands and how it bends, as its shader is told.
  const standsAs = (): number[] => {
    const { mesh, index } = plants.drawnAt(flower);
    const matrix = new Matrix4();
    mesh.getMatrixAt(index, matrix);
    return [...matrix.elements, mesh.geometry.getAttribute("plantBend").getX(index)];
  };
  const still = standsAs();

  plants.wiggle(flower, 10);
  assert.ok(plants.wiggling(10.1));
  plants.update(meadow, 10.1);
  assert.notDeepEqual(standsAs(), still, "it wiggles");
  const { position } = plantAt(plants, flower);
  assert.ok(Math.abs(position.x - (3.5 - 4)) < 1e-6 && Math.abs(position.z - (3.5 - 4)) < 1e-6, "rooted where it was");

  assert.equal(plants.wiggling(12), false);
  plants.update(meadow, 12);
  assert.deepEqual(standsAs(), still, "and settles back as it was");
  assert.equal(meadow.flowerCount, 1);
});

function lean(plants: MeadowPlants, flower: number): number {
  const { mesh, index } = plants.drawnAt(flower);
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  const up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion().setFromRotationMatrix(matrix.extractRotation(matrix)));
  return Math.acos(Math.min(1, up.y));
}

test("3.2 and 3.3 a drooping or wilting plant leans and takes on its harm's look as its health falls", async () => {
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
  // How dry and how soaked its shader is told it is.
  const ills = (flower: number): [number, number] => {
    const { mesh, index } = plants.drawnAt(flower);
    const ill = mesh.geometry.getAttribute("plantIll");
    return [ill.getX(index), ill.getY(index)];
  };
  const leanAt: number[] = [];
  const soaked: number[] = [];
  for (let t = 0; t < 200; t += 1) {
    meadow.tick();
    plants.update(meadow);
    if (t % 50 === 0) {
      leanAt.push(lean(plants, drowning));
      soaked.push(ills(drowning)[1]);
    }
  }
  assert.ok(meadow.flowerHealth[drowning]! < 0.6);
  assert.ok(lean(plants, well) < 1e-6, "a healthy plant stands straight");
  for (let k = 1; k < leanAt.length; k += 1) {
    assert.ok(leanAt[k]! > leanAt[k - 1]!, `it leans further as its health falls (${leanAt.map((a) => a.toFixed(2))})`);
    assert.ok(soaked[k]! > soaked[k - 1]!, "and looks more soaked");
  }
  assert.ok(lean(plants, wilting) > 0.05, "a wilting plant leans too");
  assert.ok(ills(wilting)[0] > 0 && ills(wilting)[1] === 0 && ills(drowning)[0] === 0, "drooping in a puddle and wilting in drought look different");
  assert.deepEqual(ills(well), [0, 0]);
});

// Which way a flower's part points up its stem as drawn: straight up at rest, toward the ground for a head that hangs.
function pointing(plants: MeadowPlants, flower: number, part: "neck" | "head"): Vector3 {
  const { mesh, index } = plants.drawnAt(flower);
  const moving = (mesh.userData.parts as Record<string, InstancedMesh>)[part]!;
  const matrix = new Matrix4();
  moving.getMatrixAt(index, matrix);
  return new Vector3(0, 1, 0).transformDirection(matrix);
}

test("3.3 a flower whose ground is drying is seen to droop within seconds: its head sinks on its bending stem and hangs, in its own colour, long before it dies", async () => {
  const meadow = createMeadow({ seed: 2, size: 8, flowering: false, growing: false, landWater: false });
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  const flower = meadow.plant(4.5, 4.5);
  meadow.flowerGrowth[flower] = 1;
  while (meadow.flowerHealth[flower] === 1) meadow.tick();
  const plants = await drawn(meadow, true);
  const opened = plants.drawnAt(flower).mesh.name;
  let head = pointing(plants, flower, "head").y;
  assert.ok(head > 0.95, "it starts upright");
  for (let t = 0; t < 100; t += 1) {
    meadow.tick();
    plants.update(meadow);
    const now = pointing(plants, flower, "head").y;
    assert.ok(now <= head + 1e-6 && head - now < 0.12, `it sinks little by little, never at a jump (${head.toFixed(3)} to ${now.toFixed(3)})`);
    head = now;
  }
  assert.ok(head < 0.5, `ten seconds on its head has sunk well over (${head.toFixed(2)})`);
  const { mesh, index } = plants.drawnAt(flower);
  assert.ok(mesh.geometry.getAttribute("plantIll").getX(index) > 0.2, "and it has begun to fade");
  assert.ok(meadow.flowerHealth[flower]! > 0.8, "with most of its life left for rain to save");
  while (meadow.flowerHealth[flower]! > 0.5) meadow.tick();
  plants.update(meadow);
  const [hung, neck] = [pointing(plants, flower, "head"), pointing(plants, flower, "neck")];
  assert.ok(hung.y < -0.4, `then its head hangs toward the ground (${hung.y.toFixed(2)})`);
  assert.ok(lean(plants, flower) < 0.5 && neck.y < Math.cos(lean(plants, flower)) && neck.y > hung.y, "off a stem that still stands, bowed over at its neck");
  // Across her view, not toward it or away, which from above would hardly show.
  assert.ok(Math.abs(hung.x + hung.z) < 1e-6 && Math.abs(hung.x - hung.z) > 0.3, `it hangs across the screen (${hung.toArray().map((v) => v.toFixed(2))})`);
  assert.equal(plants.drawnAt(flower).mesh.name, opened, "the flower that opened is the one that droops");
  meadow.switchTo("rain");
  for (let t = 0; t < 100; t += 1) meadow.tick();
  plants.update(meadow);
  assert.ok(lean(plants, flower) < 1e-6 && pointing(plants, flower, "head").y > 1 - 1e-6, "and rain lifts its head again");
});

test("ADR-0045 D1 a seedling and a bud in trouble droop at the head too, each flower the way it hangs, and one that is well faces her", async () => {
  const meadow = createMeadow({ seed: 2, size: 24, flowering: false, growing: false });
  const flowers = Array.from({ length: 24 }, (_, k) => {
    const flower = meadow.plant(2.5 + (k % 6) * 3.5, 2.5 + Math.floor(k / 6) * 5, FLOWER);
    meadow.flowerGrowth[flower] = [0.2, 0.6, 1][k % 3]!;
    return flower;
  });
  const plants = await drawn(meadow, true);
  const matrix = new Matrix4();
  for (const flower of flowers) {
    const { mesh, index } = plants.drawnAt(flower);
    mesh.getMatrixAt(index, matrix);
    // The camera stands toward +x and +z; a flower's face is toward its own +x.
    const faces = new Vector3(1, 0, 0).transformDirection(matrix);
    assert.ok((faces.x + faces.z) / Math.SQRT2 > 0.8, "its open face is turned toward her");
  }
  for (const flower of flowers) {
    const cell = Math.floor(meadow.flowerY[flower]!) * meadow.size + Math.floor(meadow.flowerX[flower]!);
    meadow.water[cell] = 0;
    meadow.cracked[cell] = 1;
  }
  meadow.tick();
  for (const flower of flowers) meadow.flowerHealth[flower] = 0.4;
  plants.update(meadow);
  const sides = flowers.map((flower) => {
    const face = pointing(plants, flower, "head");
    assert.ok(face.y < 0.1, `${plants.drawnAt(flower).mesh.name} hangs its head (${face.y.toFixed(2)})`);
    return Math.sign(face.x - face.z);
  });
  assert.deepEqual([...new Set(sides)].sort(), [-1, 1], "some to one side, some to the other");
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

test("a tuft is drawn at the size the art factory's scene shows it: its height and breadth by how lush its grass is", async () => {
  const meadow = createMeadow({ seed: 2 });
  meadow.ground.fill(1);
  const plants = await drawn(meadow, true);
  const tall = modelHeight(plants.tufts);
  for (const lush of [0, 0.5, 1]) {
    meadow.grass.fill(lush);
    plants.update(meadow);
    const stood = Array.from(meadow.grass, (_, cell) => placed(plants.tufts, cell).scale).filter((scale) => scale.y > 0.01);
    assert.ok(stood.length > 500);
    for (const { x, y } of stood) {
      const own = x / tuftBreadth(lush);
      assert.ok(own > TUFT_LEAST - 1e-5 && own < 1 + 1e-5, `its own share of the breadth (${own.toFixed(3)})`);
      assert.ok(Math.abs((y * tall) / tuftHeight(lush) - own) < 1e-4, "and the same share of the height");
    }
  }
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

test("3.2 and 3.3 tufts sink under a puddle, and none stands in a desert", async () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  meadow.ground.fill(1);
  // Two cells of grass, off the dirt patches: one under a puddle and one not.
  const grassy = Array.from(meadow.grass, (_, cell) => cell).filter((cell) => bareAt((cell % 8) + 0.5 - 4, Math.floor(cell / 8) + 0.5 - 4) === 0);
  const [wet, dry] = [grassy[0]!, grassy.at(-1)!];
  meadow.puddle[wet] = 1;
  const plants = await drawn(meadow);
  assert.ok(placed(plants.tufts, wet).scale.y < 0.02, "no grass stands up out of a puddle");
  assert.ok(placed(plants.tufts, dry).scale.y > 0.1);
  meadow.desert[dry] = 1;
  plants.update(meadow);
  assert.equal(placed(plants.tufts, dry).scale.y, 0, "nor any in a desert");
});

test("ADR-0032 and 3.2 the grass a flood covers thins and sinks, then no tuft stands in the water, but tufts stand on its banks; and in her hole they come back once she starts over", async () => {
  const meadow = createMeadow({ seed: 5 });
  meadow.ground.fill(1);
  const plants = await drawn(meadow);
  assert.ok(meadow.lower(24.5, 24.5) && meadow.lower(24.5, 24.5));
  const hole = 24 * meadow.size + 24;
  const lush = placed(plants.tufts, hole).scale.y;
  meadow.rain(24.5, 24.5);
  for (let tick = 0; tick < 100; tick += 1) meadow.tick();
  plants.update(meadow);
  const sinking = placed(plants.tufts, hole).scale.y;
  assert.ok(sinking > 0.2 * lush && sinking < 0.9 * lush, `it is seen going under first (${sinking.toFixed(2)} of ${lush.toFixed(2)})`);
  for (let tick = 0; tick < 400; tick += 1) meadow.tick();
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
  assert.ok(inWater >= 2 && onBank >= 3, `tufts in the water hidden (${inWater}), on its banks standing (${onBank})`);
  meadow.reset(5);
  meadow.ground.fill(1);
  plants.update(meadow);
  assert.ok(placed(plants.tufts, 24 * meadow.size + 24).scale.y > 0.1, "with the water gone, grass stands there again");
});

test("ADR-0045 D1 the grass is drawn from the art factory's tuft, fuller and taller where it is lusher, each a little its own size", async () => {
  const meadow = createMeadow({ seed: 2 });
  meadow.ground.fill(1);
  const plants = await drawn(meadow, true);
  assert.equal(plants.tufts.userData.fromAsset, true, "the factory's own asset");
  assert.ok(plants.tufts.geometry.getAttribute("sway"), "which sways");
  assert.equal(plants.tufts.frustumCulled, false, "and is not lost as she walks away from where the forest opened");
  const drawnAs = (lush: number): { scale: Vector3; tall: number }[] => {
    meadow.grass.fill(lush);
    plants.update(meadow);
    plants.tufts.geometry.computeBoundingBox();
    const top = plants.tufts.geometry.boundingBox!.max.y;
    return Array.from(meadow.grass, (_, cell) => placed(plants.tufts, cell).scale)
      .filter((scale) => scale.y > 0)
      .map((scale) => ({ scale, tall: scale.y * top }));
  };
  const [bare, lush] = [drawnAs(0), drawnAs(1)];
  assert.ok(lush.length > 1000 && lush.length === bare.length);
  lush.forEach(({ scale, tall }, k) => {
    assert.ok(tall > 2 * bare[k]!.tall && scale.x > bare[k]!.scale.x, "each taller and broader than when it was grazed bare");
    assert.ok(tall >= 0.3 && tall <= 0.5, `under her knees and the long grass (${tall.toFixed(2)})`);
  });
  assert.ok(new Set(lush.map(({ tall }) => tall.toFixed(2))).size > 5, "not one stamp repeated");
});

// The colour a tuft is drawn in on the whole: its blades' own, by its tint.
function tuftColour(plants: MeadowPlants, tuft: number): Color {
  const own = plants.tufts.geometry.getAttribute("color");
  const mean = new Color(0, 0, 0);
  for (let i = 0; i < own.count; i += 1) mean.add(new Color(own.getX(i), own.getY(i), own.getZ(i)));
  const tint = new Color();
  plants.tufts.getColorAt(tuft, tint);
  return mean.multiplyScalar(1 / own.count).multiply(tint);
}
// How far a colour is from green toward straw: as red as it is green, or nearly.
const strawy = ({ r, g }: Color): number => r / g;

test("a tuft pales to straw as far as the grass of the ground it stands on has: a little when grazed, all the way when dried bare or cracked", async () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  meadow.ground.fill(1);
  const [lush, grazed, drying, dried, cracked, bared] = [9, 10, 11, 12, 13, 14];
  meadow.grass.fill(1);
  meadow.grass[grazed] = meadow.grass[bared] = 0;
  meadow.dry[bared] = 1;
  meadow.dry[drying] = 0.5;
  meadow.dry[dried] = 1;
  meadow.cracked[cracked] = 1;
  for (const art of [false, true]) {
    const plants = await drawn(meadow, art);
    const tint = new Color();
    plants.tufts.getColorAt(lush, tint);
    assert.deepEqual(tint.toArray(), [1, 1, 1], "lush, it is its own green");
    const [green, straw] = [strawy(tuftColour(plants, lush)), strawy(GROUND_PALETTE.straw)];
    // As far along as the ground's own grass is.
    for (const [tuft, left] of [[grazed, SHORT_GREEN], [bared, 0], [cracked, 0], [drying, grassGreen(1, 0.5)], [dried, grassGreen(1, 1)]] as const) {
      const colour = tuftColour(plants, tuft);
      const white = tuftColour(plants, lush);
      const bare = tuftColour(plants, bared);
      assert.ok(Math.abs(colour.r - (bare.r + (white.r - bare.r) * left)) < 1e-4, `as far paled as its ground (${left})`);
      assert.ok(strawy(colour) > green, "toward straw");
    }
    assert.ok(Math.abs(strawy(tuftColour(plants, bared)) - straw) < 0.01, "and with no green left it is the ground's straw");
  }
});

test("a tuft pales over the time its ground's cracks take to open, not at once", async () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  meadow.ground.fill(1);
  meadow.grass.fill(1);
  const plants = await drawn(meadow);
  const red = (): number => tuftColour(plants, 9).r;
  // The meadow's clock run on, its land held as it is.
  const later = (seconds: number): Meadow => Object.create(meadow, { ticks: { value: meadow.ticks + seconds * TICK_HZ } }) as Meadow;
  plants.update(later(0), 0);
  const green = red();
  meadow.cracked[9] = 1;
  plants.update(later(CRACKS_OPEN / 2), CRACKS_OPEN / 2);
  const half = red();
  plants.update(later(CRACKS_OPEN), CRACKS_OPEN);
  const straw = red();
  assert.ok(Math.abs(half - (green + straw) / 2) < 1e-4 && straw > green, `half way there half way through (${green.toFixed(2)}, ${half.toFixed(2)}, ${straw.toFixed(2)})`);
});

test("no tuft stands in a burrow's footprint, from when it is dug", async () => {
  const meadow = createMeadow({ seed: 2 });
  meadow.ground.fill(1);
  const plants = await drawn(meadow);
  const half = meadow.size / 2;
  // One tuft after another that stands where a burrow can be dug.
  let dug = 0;
  for (let tuft = 0; tuft < meadow.grass.length && dug < 5; tuft += 1) {
    const { position, scale } = placed(plants.tufts, tuft);
    if (scale.y < 0.1 || !meadow.dig(position.x + half, position.z + half)) continue;
    dug += 1;
    // Not a tick later: the rabbits dig between them.
    plants.update(meadow, 0);
    assert.equal(placed(plants.tufts, tuft).scale.y, 0, "none in its mouth");
  }
  assert.equal(dug, 5);
  meadow.reset(2);
  meadow.ground.fill(1);
  plants.update(meadow);
  assert.ok(Array.from(meadow.grass, (_, tuft) => placed(plants.tufts, tuft).scale.y).filter((tall) => tall > 0).length > 1000, "and the grass is back with the burrows gone");
});

test("no tuft comes up through a burrow's mound, which swells past its footprint", async () => {
  const meadow = createMeadow({ seed: 2 });
  meadow.ground.fill(1);
  const plants = await drawn(meadow);
  const mound = (await loadArtKinds([asset("burrow")])).geometry("burrow", "default", () => assert.fail("the burrow has its art"));
  mound.computeBoundingBox();
  const wide = (mound.boundingBox!.max.x - mound.boundingBox!.min.x) / 2;
  const half = meadow.size / 2;
  let dug = 0;
  for (let tuft = 0; tuft < meadow.grass.length && dug < 5; tuft += 1) {
    const { position, scale } = placed(plants.tufts, tuft);
    // Rooted by the edge of the mound, past the footprint.
    const off = wide - 0.02;
    if (scale.y < 0.1 || !meadow.dig(position.x + half + off, position.z + half)) continue;
    dug += 1;
    plants.update(meadow, 0);
    assert.equal(placed(plants.tufts, tuft).scale.y, 0, `none ${off.toFixed(2)} from its middle`);
  }
  assert.equal(dug, 5);
});

test("no tuft stands in a stone's footprint, a crossing's stones too, and those in the ferns and under the trees still do", async () => {
  const meadow = createMeadow({ seed: 7, size: 384 });
  const pieces = sceneryRound(meadow.size, 7, meadow.river)(meadow.live);
  // Every kind of thing, and one of the river's stones, set out on green land.
  const step = { ...pieces.find(({ kind }) => kind === "boulder")!, x: 190.5, y: 200.5, step: true };
  const things = [...pieces, step];
  meadow.ground.fill(1);
  meadow.desert.fill(0);
  meadow.standStill(things.map(footprint));
  const plants = await drawn(meadow);
  const under = { stone: 0, soft: 0 };
  for (let tuft = 0; tuft < plants.tufts.count; tuft += 1) {
    const { position, scale } = placed(plants.tufts, tuft);
    const [x, y] = [position.x + meadow.size / 2, position.z + meadow.size / 2];
    const over = things.filter((piece) => Math.hypot(piece.x - x, piece.y - y) < footprint(piece).radius);
    if (over.some(({ kind }) => kind === "boulder" || kind === "stone-heap")) (under.stone += 1), assert.equal(scale.y, 0, `none through the ${over[0]!.kind}`);
    else if (over.length > 0 && scale.y > 0) under.soft += 1;
  }
  assert.ok(under.stone > 3 && under.soft > 3, `stones (${under.stone}) and the rest (${under.soft}) both`);
});
