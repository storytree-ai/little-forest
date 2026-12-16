import { test } from "node:test";
import assert from "node:assert/strict";

import { InstancedMesh, Matrix4, Vector3, Quaternion } from "three";

import { createMeadow, BLOOM, BUD, SEEDLING } from "@little-forest/meadow/meadow";

import { buildMeadowPlants } from "./meadow-plants.ts";

function placed(mesh: InstancedMesh, index: number): { position: Vector3; scale: Vector3 } {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  const position = new Vector3();
  const scale = new Vector3();
  matrix.decompose(position, new Quaternion(), scale);
  return { position, scale };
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
  assert.deepEqual(meshes, [plants.tufts, plants.mounds, plants.flowers], "one instanced mesh for tufts, one for the soil she planted in, one for flowers");

  assert.equal(plants.tufts.count, meadow.grass.length, "a tuft per cell");
  const heights = Array.from(meadow.grass, (_, cell) => placed(plants.tufts, cell).scale.y);
  for (let cell = 1; cell < heights.length; cell += 1) assert.ok(heights[cell]! > heights[cell - 1]!, "lusher grass stands taller");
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
