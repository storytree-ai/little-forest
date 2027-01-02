import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { type InstancedBufferAttribute, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";

import { createMeadow, DROWNING, FLOWER, HEALTHY, LONG_GRASS, type Meadow, type PlantKind, SHRUB, TREE, WILTING } from "@little-forest/meadow/meadow";

import { loadArtKinds, type ArtRecord } from "./art-kinds.ts";
import { buildMeadowPlants, type MeadowPlants } from "./meadow-plants.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { illness, springAt, SPRING_SECONDS, unfolding, UNFOLD_SECONDS, WASHED_OFF_SECONDS } from "./plant-moves.ts";

const KINDS = [["flower", FLOWER], ["shrub", SHRUB], ["tree", TREE], ["long grass", LONG_GRASS]] as const;

async function drawn(meadow: Meadow): Promise<MeadowPlants> {
  const assets = ["flower", "shrub", "round-tree", "long-grass"].map((id) => {
    const folder = new URL(`../art/assets/${id}/`, import.meta.url);
    const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
    const bytes = readFileSync(new URL(record.versions[record.drawn].glb.file, folder));
    return { record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
  });
  return buildMeadowPlants(meadow, await loadArtKinds(assets), buildMeadowStage().ramp);
}

// A plant all but well again after a drought.
function ail(meadow: Meadow, plant: number): void {
  const cell = 12 * 24 + 12;
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.cracked[cell] = 1;
  meadow.water[cell] = 0;
  meadow.tick();
  meadow.cracked[cell] = 0;
  meadow.water[cell] = 0.55;
  meadow.flowerHealth[plant] = 0.98;
}

const glade = (): Meadow => createMeadow({ seed: 2, size: 24, flowering: false, growing: false, landWater: false });

// What a plant's shader is told of it: how far its tip and middle bend across her view, how dry and how soaked it is.
function told(plants: MeadowPlants, plant: number): { tip: number; middle: number; dry: number; soaked: number } {
  const { mesh, index } = plants.drawnAt(plant);
  const [bend, ill] = [mesh.geometry.getAttribute("plantBend"), mesh.geometry.getAttribute("plantIll")];
  return { tip: bend.getX(index), middle: bend.getY(index), dry: ill.getX(index), soaked: ill.getY(index) };
}

// How broad and tall a mesh's instance stands, its moving parts with it, in cells.
function stands(mesh: InstancedMesh, index: number): { broad: number; tall: number } {
  const matrix = new Matrix4();
  const spot = new Vector3();
  const root = new Vector3();
  let [broad, tall] = [0, 0];
  mesh.getMatrixAt(index, matrix);
  root.setFromMatrixPosition(matrix);
  for (const part of [mesh, ...Object.values((mesh.userData.parts ?? {}) as Record<string, InstancedMesh>)]) {
    part.getMatrixAt(index, matrix);
    const corners = part.geometry.getAttribute("position");
    for (let corner = 0; corner < corners.count; corner += 1) {
      spot.fromBufferAttribute(corners, corner).applyMatrix4(matrix).sub(root);
      broad = Math.max(broad, Math.hypot(spot.x, spot.z));
      tall = Math.max(tall, spot.y);
    }
  }
  return { broad, tall };
}

// Where a mesh's instance is drawn, and at what size of its asset's.
function placed(mesh: InstancedMesh, index: number): { position: Vector3; size: number } {
  const matrix = new Matrix4();
  mesh.getMatrixAt(index, matrix);
  return { position: new Vector3().setFromMatrixPosition(matrix), size: new Vector3().setFromMatrixScale(matrix).y };
}

// The outline of all that is drawn: the broadest and the tallest of it.
function outline(plants: MeadowPlants): { broad: number; tall: number } {
  const all = plants.meshes.flatMap((mesh) => Array.from({ length: mesh.count }, (_, index) => stands(mesh, index)));
  return { broad: Math.max(...all.map(({ broad }) => broad)), tall: Math.max(...all.map(({ tall }) => tall)) };
}

for (const [name, kind] of KINDS) test(`ADR-0045 D1 a ${name} grows from stage to stage without a pop: the next unfolds out of the last`, async () => {
  const meadow = glade();
  const plant = meadow.plant(12.5, 12.5, kind);
  const plants = await drawn(meadow);
  let clock = 100;
  for (const [before, after] of [[0.499, 0.5], [0.9999, 1]] as const) {
    meadow.flowerGrowth[plant] = before;
    clock += 10;
    plants.update(meadow, clock);
    clock += 10;
    plants.update(meadow, clock);
    const start = outline(plants);
    const last = plants.drawnAt(plant).mesh;
    meadow.flowerGrowth[plant] = after;
    let now = start;
    const frames = Math.ceil(UNFOLD_SECONDS * 30) + 1;
    let both = 0;
    for (let frame = 0; frame <= frames; frame += 1) {
      clock += 1 / 30;
      plants.update(meadow, clock);
      const next = outline(plants);
      for (const side of ["broad", "tall"] as const) assert.ok(Math.abs(next[side] - now[side]) < 0.13 * Math.max(now[side], next[side]), `${side} goes smoothly at ${after}, frame ${frame} (${now[side].toFixed(3)} to ${next[side].toFixed(3)})`);
      if (last.count > 0) both += 1;
      now = next;
    }
    assert.ok(both > 10, "the last stage is still there as the next opens");
    assert.equal(last.count, 0, "and is gone once it has");
    assert.equal(plants.count(), 1, "one plant all along");
    assert.equal(plants.wiggling(clock + 1), false);
  }
});

test("ADR-0038 D3 a shrub that grows up into a young tree does so without a pop too", async () => {
  const meadow = glade();
  const plant = meadow.plant(12.5, 12.5, SHRUB);
  meadow.flowerGrowth[plant] = 1;
  const plants = await drawn(meadow);
  plants.update(meadow, 10);
  const shrub = outline(plants);
  meadow.flowerKind[plant] = TREE;
  meadow.flowerGrowth[plant] = 0.5;
  plants.update(meadow, 10.03);
  const next = outline(plants);
  assert.ok(Math.abs(next.broad - shrub.broad) < 0.05 && Math.abs(next.tall - shrub.tall) < 0.05, "the shrub still stands as the tree comes up out of it");
});

test("a plant seen after a long while, or as the page opens, stands as it is, with nothing still opening", async () => {
  const meadow = glade();
  const plant = meadow.plant(12.5, 12.5, SHRUB);
  const plants = await drawn(meadow);
  plants.update(meadow, 10);
  for (let tick = 0; tick < 40; tick += 1) meadow.tick();
  meadow.flowerGrowth[plant] = 1;
  plants.update(meadow, 10.03);
  assert.equal(plants.meshes.reduce((sum, mesh) => sum + mesh.count, 0), 1);
  assert.equal(plants.wiggling(10.03), false);
});

for (const [name, kind] of KINDS) test(`a ${name} got well again sways softly and springs back: rooted, bending from the foot up, its tip a little behind`, async () => {
  const meadow = glade();
  const plant = meadow.plant(12.5, 12.5, kind);
  meadow.flowerGrowth[plant] = 1;
  const plants = await drawn(meadow);
  ail(meadow, plant);
  plants.update(meadow, 9);
  while (meadow.harm(plant) !== HEALTHY) meadow.tick();
  meadow.flowerGrowth[plant] = 1;
  const { mesh, index } = plants.drawnAt(plant);
  plants.update(meadow, 10);
  const still = new Matrix4();
  mesh.getMatrixAt(index, still);
  const tips: number[] = [];
  const leads: number[] = [];
  for (let frame = 0; frame <= SPRING_SECONDS * 60 + 1; frame += 1) {
    plants.update(meadow, 10 + frame / 60);
    const { tip, middle } = told(plants, plant);
    tips.push(tip);
    leads.push(middle);
    const now = new Matrix4();
    mesh.getMatrixAt(index, now);
    const turned = new Quaternion().setFromRotationMatrix(now.clone().extractRotation(now)).angleTo(new Quaternion().setFromRotationMatrix(still.clone().extractRotation(still)));
    assert.ok(turned < 1e-3, "it is never tilted whole");
  }
  for (let k = 1; k < tips.length; k += 1) assert.ok(Math.abs(tips[k]! - tips[k - 1]!) < 0.09, `no jerk (${tips[k - 1]} to ${tips[k]})`);
  const swings = tips.filter((tip, k) => k > 0 && Math.sign(tip) !== Math.sign(tips[k - 1]!) && tips[k - 1] !== 0).length;
  assert.ok(swings >= 2, "it swings to and fro");
  const peak = (from: number, to: number): number => Math.max(...tips.slice(Math.floor(tips.length * from), Math.ceil(tips.length * to)).map(Math.abs));
  assert.ok(peak(0, 0.5) > 0.045 && peak(0.5, 1) < 0.6 * peak(0, 0.5), "and dies away");
  const most = (of: number[]): number => of.findIndex((value) => Math.abs(value) === Math.max(...of.map(Math.abs)));
  assert.ok(most(leads) < most(tips), "its tip a little behind its middle");
  assert.equal(tips.at(-1), 0);
});

for (const [name, kind] of KINDS) test(`3.2 and 3.3 a ${name} drying and one drowning are told apart, each more as its health falls, and both from one that is well`, async () => {
  const meadow = glade();
  const [well, dry, soaked] = [4.5, 12.5, 20.5].map((x) => meadow.plant(x, 12.5, kind)) as [number, number, number];
  for (const plant of [well, dry, soaked]) meadow.flowerGrowth[plant] = 0.3;
  const plants = await drawn(meadow);
  const cell = (plant: number): number => Math.floor(meadow.flowerY[plant]!) * meadow.size + Math.floor(meadow.flowerX[plant]!);
  meadow.cracked[cell(dry)] = 1;
  meadow.water[cell(dry)] = 0;
  meadow.puddle[cell(soaked)] = 1;
  meadow.water[cell(soaked)] = 1;
  meadow.tick();
  // A tree stands through a flood (ADR-0046 D5).
  const drowns = kind !== TREE;
  assert.deepEqual([well, dry, soaked].map((plant) => meadow.harm(plant)), [HEALTHY, WILTING, drowns ? DROWNING : HEALTHY]);
  let before = { dry: 0, soaked: 0 };
  for (const health of [0.97, 0.8, 0.5, 0.25]) {
    for (const plant of drowns ? [dry, soaked] : [dry]) meadow.flowerHealth[plant] = health;
    plants.update(meadow);
    const [good, parched, wet] = [told(plants, well), told(plants, dry), told(plants, soaked)];
    assert.deepEqual([good.dry, good.soaked, good.tip], [0, 0, 0], "a well one stands as it is");
    assert.ok(parched.dry > before.dry && parched.soaked === 0, `it dries more and more (${parched.dry})`);
    if (!drowns) assert.deepEqual([wet.dry, wet.soaked, wet.tip], [0, 0, 0], "a tree in a flood stands as it is");
    else assert.ok(wet.soaked > before.soaked && wet.dry === 0, `it soaks more and more (${wet.soaked})`);
    before = { dry: parched.dry, soaked: wet.soaked };
  }
});

test("a plant nearly gone sinks small, so that it goes without a pop, and only then", async () => {
  const meadow = glade();
  const plant = meadow.plant(12.5, 12.5, SHRUB);
  meadow.flowerGrowth[plant] = 1;
  meadow.cracked[12 * 24 + 12] = 1;
  meadow.water[12 * 24 + 12] = 0;
  meadow.tick();
  const plants = await drawn(meadow);
  const tallAt = (health: number): number => {
    meadow.flowerHealth[plant] = health;
    plants.update(meadow);
    const { mesh, index } = plants.drawnAt(plant);
    return stands(mesh, index).tall;
  };
  assert.ok(Math.abs(tallAt(0.9) - tallAt(0.3)) < 1e-6, "it stands its height as it dries");
  assert.ok(tallAt(0.005) < 0.45 * tallAt(0.3), "and sinks at the very end");
});

test("a plant got well again gives a glad little spring, once", async () => {
  const meadow = glade();
  const plant = meadow.plant(12.5, 12.5, SHRUB);
  ail(meadow, plant);
  const plants = await drawn(meadow);
  let clock = 10;
  plants.update(meadow, clock);
  while (meadow.harm(plant) !== HEALTHY) {
    meadow.tick();
    plants.update(meadow, (clock += 0.1));
  }
  assert.ok(plants.wiggling(clock));
  plants.update(meadow, clock + 0.15);
  assert.notEqual(told(plants, plant).tip, 0);
  plants.update(meadow, clock + SPRING_SECONDS + 0.1);
  assert.equal(told(plants, plant).tip, 0);
});

test("the plants' own measures of a move start and end at rest", () => {
  assert.equal(illness(0), 0);
  assert.ok(Math.abs(illness(1) - 1) < 1e-9);
  for (const kind of [FLOWER, SHRUB, TREE, LONG_GRASS] as PlantKind[]) {
    for (const since of [-1, 0, SPRING_SECONDS, 99]) assert.deepEqual(springAt(kind, since), { tip: 0, middle: 0 });
  }
  assert.deepEqual(unfolding(UNFOLD_SECONDS), { broad: 1, tall: 1 });
  assert.equal(unfolding(Infinity).last, undefined);
  assert.deepEqual(unfolding(0).last, { broad: 1, tall: 1 });
});

test("3.2 a drowned plant floats off on the water in its own colours, so that it is seen washed away, and then is gone", async () => {
  for (const kind of [FLOWER, LONG_GRASS, SHRUB] as const) {
    const meadow = glade();
    const plant = meadow.plant(12.5, 12.5, kind);
    meadow.flowerGrowth[plant] = 1;
    const row = 12 * 24;
    // A pool, to one side of it.
    const flood = (): void => {
      for (let x = 12; x < 18; x += 1) [meadow.open[row + x], meadow.depth[row + x]] = [1, 0.2];
    };
    flood();
    meadow.tick();
    flood();
    const plants = await drawn(meadow);
    meadow.flowerHealth[plant] = 0.01;
    plants.update(meadow, 10);
    const { mesh, index } = plants.drawnAt(plant);
    const { size, position: { x: from } } = placed(mesh, index);
    meadow.flowerHealth[plant] = 0;
    meadow.tick();
    flood();
    assert.equal(meadow.flowerCount, 0);
    plants.update(meadow, 10.05);
    assert.equal(mesh.count, 1, "still seen");
    assert.equal(plants.count(), 0, "though it stands no more");
    let last = from;
    for (const clock of [12, 13, 14, 15]) {
      assert.ok(plants.wiggling(clock - 1), "drawn between ticks as it goes");
      plants.update(meadow, clock);
      const { position, size: now } = placed(mesh, 0);
      assert.ok(position.x > last, `on along the water (${last.toFixed(2)} then ${position.x.toFixed(2)})`);
      assert.ok(position.x < 18 - 12, "and never out of it");
      assert.ok(position.y > meadow.heightAt(position.x + 12, 12.5) + 0.05, "upon the water");
      assert.ok(now > 0.8 * size, "at its full size");
      assert.ok((mesh.geometry.getAttribute("plantIll") as InstancedBufferAttribute).getY(0) < 0.3, "its colours its own");
      last = position.x;
    }
    assert.ok(last > from + 1.5, `well away from where it stood (${(last - from).toFixed(2)} cells)`);
    plants.update(meadow, 10.05 + WASHED_OFF_SECONDS + 0.1);
    assert.equal(mesh.count, 0, "then gone");
    assert.ok(!plants.wiggling(10.05 + WASHED_OFF_SECONDS + 0.2));
  }
});
