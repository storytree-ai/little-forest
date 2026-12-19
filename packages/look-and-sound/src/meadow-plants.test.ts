import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { Color, InstancedMesh, Matrix4, Vector3, Quaternion } from "three";

import { createMeadow, BLOOM, BUD, DROWNING, SEEDLING } from "@little-forest/meadow/meadow";
import { waterDistance } from "@little-forest/meadow/water";

import { islandEdge } from "./island.ts";
import { buildMeadowPlants, HARM_TINT } from "./meadow-plants.ts";
import { bareAt } from "./meadow-stage.ts";

function placed(mesh: InstancedMesh, index: number): { position: Vector3; scale: Vector3 } {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  const position = new Vector3();
  const scale = new Vector3();
  matrix.decompose(position, new Quaternion(), scale);
  // Read off the matrix's columns: decompose reports a tuft drawn at no size at all as full size.
  return { position, scale: scale.setFromMatrixScale(matrix) };
}

test("2.1 grass tufts and flowers draw as one instanced mesh per kind, showing their growth", () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  meadow.water.fill(0.55);
  meadow.sun.fill(0.6);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = 0.08 + (0.9 * cell) / meadow.grass.length;
  const seedling = meadow.plant(1.5, 2.5);
  const bud = meadow.plant(4.5, 4.5);
  const bloom = meadow.plant(6.5, 1.5);
  meadow.flowerGrowth[bud] = 0.6;
  meadow.flowerGrowth[bloom] = 1;
  assert.deepEqual([meadow.stage(seedling), meadow.stage(bud), meadow.stage(bloom)], [SEEDLING, BUD, BLOOM]);

  const plants = buildMeadowPlants(meadow);
  plants.update(meadow);
  const meshes = plants.group.children.filter((child): child is InstancedMesh => child instanceof InstancedMesh);
  assert.ok(meshes.length === 4 && [plants.tufts, plants.mounds, plants.flowers, plants.cracks].every((mesh) => meshes.includes(mesh)), "one instanced mesh for tufts, one for the soil she planted in, one for flowers, one for cracked ground");

  assert.equal(plants.tufts.count, meadow.grass.length, "a tuft per cell");
  const heights = Array.from(meadow.grass, (_, cell) => placed(plants.tufts, cell).scale.y);
  // Off the dirt patches, where tufts stand at all.
  const standing = heights.filter((height) => height > 0);
  assert.ok(standing.length > heights.length / 2, "most of the cells have grass standing");
  for (let k = 1; k < standing.length; k += 1) assert.ok(standing[k]! > standing[k - 1]!, "lusher grass stands taller");
  const tuft = placed(plants.tufts, 3 * 8 + 5).position;
  assert.ok(Math.abs(tuft.x - (5.5 - 4)) < 0.5 && Math.abs(tuft.z - (3.5 - 4)) < 0.5, "a tuft stands in its own cell");

  assert.equal(plants.flowers.count, 3, "a flower for each one planted");
  assert.equal(plants.mounds.count, 3, "each in its mound of dug soil");
  assert.deepEqual(placed(plants.mounds, bud).position, placed(plants.flowers, bud).position);
  const sizes = [seedling, bud, bloom].map((flower) => placed(plants.flowers, flower).scale.y);
  assert.ok(sizes[0]! < sizes[1]! && sizes[1]! < sizes[2]!, `seedling, bud, bloom stand taller in turn (${sizes.map((s) => s.toFixed(2))})`);
  const colours = [seedling, bud, bloom].map((flower) => {
    const colour = plants.flowers.instanceColor!;
    return [colour.getX(flower), colour.getY(flower), colour.getZ(flower)].join();
  });
  assert.equal(new Set(colours).size, 3, "and each stage wears its own colour");
  const where = placed(plants.flowers, bloom).position;
  assert.ok(Math.abs(where.x - (6.5 - 4)) < 1e-6 && Math.abs(where.z - (1.5 - 4)) < 1e-6, "a flower stands where it was planted");

  meadow.flowerGrowth[seedling] = 1;
  plants.update(meadow);
  assert.ok(placed(plants.flowers, seedling).scale.y > sizes[0]!, "it grows on screen as it grows in the meadow");
});

test("2.2 only the flowers she sowed stand in a mound of dug soil; wild sprouts stand in the grass", () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  const hers = meadow.plant(1.5, 2.5);
  const wild = meadow.plant(4.5, 4.5);
  const alsoHers = meadow.plant(6.5, 1.5);
  meadow.flowerSown[wild] = 0;

  const plants = buildMeadowPlants(meadow);
  plants.update(meadow);
  assert.equal(plants.flowers.count, 3, "every flower is drawn");
  assert.equal(plants.mounds.count, 2, "but only hers in a mound");
  const mounds = [0, 1].map((mound) => placed(plants.mounds, mound).position);
  assert.deepEqual(mounds, [placed(plants.flowers, hers).position, placed(plants.flowers, alsoHers).position], "each under one of hers");
});

test("4.1 a plant she taps wiggles in place and settles back, never moved or shrunk", () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  const flower = meadow.plant(3.5, 3.5);
  const plants = buildMeadowPlants(meadow);
  plants.update(meadow, 10);
  const still = new Matrix4();
  plants.flowers.getMatrixAt(flower, still);

  plants.wiggle(flower, 10);
  assert.ok(plants.wiggling(10.1));
  plants.update(meadow, 10.1);
  const moving = new Matrix4();
  plants.flowers.getMatrixAt(flower, moving);
  assert.ok(!moving.equals(still), "it wiggles");
  const turn = new Quaternion();
  const scale = new Vector3();
  const position = new Vector3();
  moving.decompose(position, turn, scale);
  assert.ok(Math.abs(position.x - (3.5 - 4)) < 1e-6 && Math.abs(position.z - (3.5 - 4)) < 1e-6, "rooted where it was");

  assert.equal(plants.wiggling(12), false);
  plants.update(meadow, 12);
  const after = new Matrix4();
  plants.flowers.getMatrixAt(flower, after);
  assert.ok(after.equals(still), "and settles back as it was");
  assert.equal(meadow.flowerCount, 1);
});

function lean(mesh: InstancedMesh, index: number): number {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  const up = new Vector3(0, 1, 0).applyQuaternion(new Quaternion().setFromRotationMatrix(matrix.extractRotation(matrix)));
  return Math.acos(Math.min(1, up.y));
}

test("3.2 and 3.3 a drooping or wilting plant leans and fades into its harm's colour as its health falls", () => {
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
  const plants = buildMeadowPlants(meadow);
  plants.update(meadow);
  const tint = (flower: number) => [plants.flowers.instanceColor!.getX(flower), plants.flowers.instanceColor!.getY(flower), plants.flowers.instanceColor!.getZ(flower)];
  const leanAt: number[] = [];
  const fade: number[] = [];
  for (let t = 0; t < 200; t += 1) {
    meadow.tick();
    plants.update(meadow);
    if (t % 50 === 0) {
      leanAt.push(lean(plants.flowers, drowning));
      const [r, g, b] = tint(drowning);
      fade.push(Math.hypot(r! - HARM_TINT[DROWNING]!.r, g! - HARM_TINT[DROWNING]!.g, b! - HARM_TINT[DROWNING]!.b));
    }
  }
  assert.ok(meadow.flowerHealth[drowning]! < 0.6);
  assert.ok(lean(plants.flowers, well) < 1e-6, "a healthy plant stands straight");
  for (let k = 1; k < leanAt.length; k += 1) {
    assert.ok(leanAt[k]! > leanAt[k - 1]!, `it leans further as its health falls (${leanAt.map((a) => a.toFixed(2))})`);
    assert.ok(fade[k]! <= fade[k - 1]! + 1e-6, "and wears more of its harm's colour");
  }
  assert.ok(lean(plants.flowers, wilting) > 0.3, "a wilting plant leans too");
  assert.notDeepEqual(tint(wilting), tint(drowning), "drooping in a puddle and wilting in drought look different");
  assert.notDeepEqual(tint(well), tint(drowning));
});

test("ADR-0032 D1 no grass tuft stands on a dirt patch or the worn path, and one stands on the grass between", () => {
  const meadow = createMeadow({ seed: 2 });
  const plants = buildMeadowPlants(meadow);
  plants.update(meadow);
  let [onDirt, onGrass] = [0, 0];
  for (let cell = 0; cell < meadow.grass.length; cell += 1) {
    const { position, scale } = placed(plants.tufts, cell);
    if (islandEdge(position.x, position.z) > -1) continue;
    const bare = bareAt(position.x, position.z);
    if (bare > 0.5) (onDirt += 1), assert.equal(scale.y, 0, `no tuft on the dirt at ${position.x.toFixed(1)}, ${position.z.toFixed(1)}`);
    if (bare < 0.05 && meadow.ground[cell]! > 0.9) (onGrass += 1), assert.ok(scale.y > 0, "a tuft on the green ground");
  }
  assert.ok(onDirt > 20 && onGrass > 500, `dirt (${onDirt}) and grass (${onGrass}) both`);
});

test("ADR-0032 grass tufts grow on the ground she greens and go as it browns", () => {
  const meadow = createMeadow({ seed: 2 });
  const plants = buildMeadowPlants(meadow);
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

test("3.2 and 3.3 tufts sink under a puddle, and cracked ground shows its cracks", () => {
  const meadow = createMeadow({ seed: 2, size: 8 });
  // Two cells of grass, off the dirt patches: one under a puddle and one not.
  const grassy = Array.from(meadow.grass, (_, cell) => cell).filter((cell) => bareAt((cell % 8) + 0.5 - 4, Math.floor(cell / 8) + 0.5 - 4) === 0);
  const [wet, dry] = [grassy[0]!, grassy.at(-1)!];
  meadow.puddle[wet] = 1;
  meadow.cracked[5 * 8 + 5] = 1;
  meadow.cracked[5 * 8 + 6] = 1;
  const plants = buildMeadowPlants(meadow);
  plants.update(meadow);
  assert.ok(placed(plants.tufts, wet).scale.y < 0.02, "no grass stands up out of a puddle");
  assert.ok(placed(plants.tufts, dry).scale.y > 0.1);
  assert.ok(plants.group.children.includes(plants.cracks));
  assert.equal(plants.cracks.count, 2, "cracks on each cracked cell");
  const at = placed(plants.cracks, 0).position;
  assert.ok(Math.abs(at.x - (5.5 - 4)) < 1e-6 && Math.abs(at.z - (5.5 - 4)) < 1e-6);
  meadow.cracked.fill(0);
  plants.update(meadow);
  assert.equal(plants.cracks.count, 0, "and none once it is mended");
});

test("the flowers she grows and their mounds of soil wear the pine-kit pictures' colours, save the bloom's petals and centre", () => {
  // ADR-0030 D1: the kit family, softer and less saturated than the earlier bright greens and browns, so her flowers
  // grow among the flattened kit pieces rather than in front of them. The petals and their centre stay the flower's own.
  const palette = JSON.parse(readFileSync(new URL("../art/palette.json", import.meta.url), "utf8")) as { kit: string[]; colours: Record<string, string> };
  const named = (r: number, g: number, b: number): string =>
    Object.keys(palette.colours).find((name) => {
      const c = new Color(palette.colours[name]);
      return Math.abs(c.r - r) + Math.abs(c.g - g) + Math.abs(c.b - b) < 0.01;
    }) ?? `unnamed ${r.toFixed(3)},${g.toFixed(3)},${b.toFixed(3)}`;
  const coloursOf = (mesh: InstancedMesh): Set<string> => {
    const colour = mesh.geometry.getAttribute("color");
    return new Set(Array.from({ length: colour.count }, (_, i) => named(colour.getX(i), colour.getY(i), colour.getZ(i))));
  };
  const bloom = ["petal-white", "bloom-centre"];

  const meadow = createMeadow({ seed: 2, size: 8 });
  const seedling = meadow.plant(1.5, 2.5);
  const bud = meadow.plant(4.5, 4.5);
  meadow.flowerGrowth[bud] = 0.6;
  const plants = buildMeadowPlants(meadow);
  plants.update(meadow);
  const flower = [...coloursOf(plants.flowers)];
  assert.deepEqual(flower.filter((name) => !palette.kit.includes(name) && !bloom.includes(name)), [], "its stem in a kit green, its petals and centre its own");
  assert.ok(flower.some((name) => palette.kit.includes(name)), "its stem in a kit green");
  assert.deepEqual([...coloursOf(plants.mounds)].filter((name) => !palette.kit.includes(name)), [], "its mound in the kit's soils");
  const tint = (index: number): string => {
    const colour = plants.flowers.instanceColor!;
    return named(colour.getX(index), colour.getY(index), colour.getZ(index));
  };
  assert.ok(palette.kit.includes(tint(seedling)), `a seedling wears a kit green (${tint(seedling)})`);
  assert.equal(tint(bud), "petal-pink", "a bud the pink of the flower's own petals");
});

test("ADR-0032 no grass tuft stands in the water she made, but tufts stand on its banks; and they come back once she starts over", () => {
  const meadow = createMeadow({ seed: 5 });
  meadow.ground.fill(1);
  const plants = buildMeadowPlants(meadow);
  meadow.makeWater(24.5, 24.5);
  plants.update(meadow);
  const half = meadow.size / 2;
  let [inWater, onBank] = [0, 0];
  for (let cell = 0; cell < meadow.grass.length; cell += 1) {
    const { position, scale } = placed(plants.tufts, cell);
    const away = waterDistance(meadow.waters, position.x + half, position.z + half);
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
