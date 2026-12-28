import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { DirectionalLight, InstancedMesh, Matrix4, Texture, Vector3 } from "three";

import { FOREST_SIZE, createMeadow, MEADOW_SIZE, type Meadow } from "@little-forest/meadow/meadow";
import { dirtAt } from "@little-forest/meadow/dirt";

import type { Flattened } from "../art/flatten/checks.ts";
import { loadArtKinds } from "./art-kinds.ts";
import { loadProxies, type FlatSources } from "./flattened.ts";
import { createFollow } from "./follow.ts";
import { LAND_REACH, LAND_VERTICES } from "./island.ts";
import { buildMeadowPlants } from "./meadow-plants.ts";
import { buildMeadowStage, greening, GROUND_CELLS } from "./meadow-stage.ts";
import { buildScenery, footprint, type SceneryPiece, sceneryRound } from "./scenery.ts";

// What she sees as she walks the bigger map (ADR-0040 D5): the camera goes with her, its angle and size its own, over
// land that is always there.

const MIDDLE = FOREST_SIZE / 2;

function walk(meadow: Meadow, x: number, y: number): void {
  const { x: fromX, y: fromY } = meadow.focus;
  const steps = Math.ceil(Math.hypot(x - fromX, y - fromY) * 2);
  for (let step = 1; step <= steps; step += 1) meadow.follow(fromX + ((x - fromX) * step) / steps, fromY + ((y - fromY) * step) / steps);
}

test("ADR-0040 D5 the camera follows her smoothly: it sets off and draws up gently, never jumps, and comes to rest on her", () => {
  const follow = createFollow(FOREST_SIZE);
  assert.deepEqual([follow.x, follow.y], [MIDDLE, MIDDLE]);
  let [last, speed, fastest, jolt] = [MIDDLE, 0, 0, 0];
  for (let frame = 0; frame < 180; frame += 1) {
    follow.step(1 / 60, MIDDLE + Math.min(10, frame / 10), MIDDLE);
    const now = (follow.x - last) * 60;
    jolt = Math.max(jolt, Math.abs(now - speed));
    [last, speed] = [follow.x, now];
    fastest = Math.max(fastest, speed);
  }
  assert.ok(jolt < 1, `its speed never jumps (${jolt.toFixed(2)} cells a second in a frame)`);
  assert.ok(fastest < 6.5, "nor runs away from her");
  assert.ok(Math.abs(follow.x - MIDDLE - 10) < 0.05 && follow.y === MIDDLE);
  for (let frame = 0; frame < 300; frame += 1) follow.step(1 / 60, MIDDLE + 10, MIDDLE);
  assert.equal(follow.x, MIDDLE + 10, "it comes to rest, exactly");
  // A long frame is no lurch past her.
  follow.step(3, MIDDLE + 14, MIDDLE);
  assert.ok(follow.x > MIDDLE + 10 && follow.x <= MIDDLE + 14.01);
  follow.jump(MIDDLE, MIDDLE);
  assert.equal(follow.x, MIDDLE);
  for (let frame = 0; frame < 6000; frame += 1) follow.step(1 / 60, 0, FOREST_SIZE);
  assert.deepEqual([follow.x, follow.y], [MEADOW_SIZE / 2, FOREST_SIZE - MEADOW_SIZE / 2], "never so far that the map's edge would show");
  const one = createFollow(MEADOW_SIZE);
  one.step(1, 10, 40);
  assert.deepEqual([one.x, one.y], [24, 24], "over a map of one screen it stays where it is");
});

test("ADR-0040 D5 the camera keeps its angle and size wherever it goes, with the sun over the land it sees", () => {
  const stage = buildMeadowStage();
  stage.resize(1280, 800);
  const sun = stage.scene.children.find((child): child is DirectionalLight => child instanceof DirectionalLight)!;
  const [facing, size] = [stage.camera.getWorldDirection(new Vector3()), stage.camera.right];
  const shining = sun.position.clone().sub(sun.target.position);
  const texel = (sun.shadow.camera.right - sun.shadow.camera.left) / sun.shadow.mapSize.x;
  for (const [x, z] of [[40, -30], [-80.3, 12.7], [0, 0]] as const) {
    stage.look(x, z);
    const middle = new Vector3(x, 0, z).project(stage.camera);
    assert.ok(Math.hypot(middle.x, middle.y) < 1e-9, "what it looks at is mid-screen, at once");
    assert.ok(stage.camera.getWorldDirection(new Vector3()).distanceTo(facing) < 1e-9);
    assert.equal(stage.camera.right, size);
    assert.ok(sun.position.clone().sub(sun.target.position).distanceTo(shining) < 1e-6, "the sun shines the same way");
    assert.ok(sun.target.position.distanceTo(new Vector3(x, 0, z)) <= 2 * texel, "over the same land");
  }
});

test("ADR-0040 D5 the ground is drawn wherever she is, at its own heights and in its own colours, past every edge of her screen", () => {
  const meadow = createMeadow({ seed: 5, size: FOREST_SIZE });
  const stage = buildMeadowStage();
  const half = FOREST_SIZE / 2;
  const side = Math.round(2 * LAND_REACH * LAND_VERTICES) + 1;
  for (const [x, y] of [[MIDDLE, MIDDLE], [MIDDLE + 61, MIDDLE - 33], [MIDDLE - 70, MIDDLE + 64]] as const) {
    walk(meadow, x, y);
    meadow.tick();
    stage.over(meadow);
    stage.shapeLand(meadow);
    stage.paintGrass(meadow.grass, meadow.puddle, meadow.cracked, meadow.ground);
    stage.paintWater(meadow);
    stage.ground.updateMatrixWorld();
    const position = stage.ground.geometry.getAttribute("position");
    const at = new Vector3();
    let [low, high] = [Infinity, -Infinity];
    for (let vertex = 0; vertex < position.count; vertex += 7) {
      at.fromBufferAttribute(position, vertex).applyMatrix4(stage.ground.matrixWorld);
      [low, high] = [Math.min(low, at.x + half), Math.max(high, at.x + half)];
      assert.ok(Math.abs(at.y - meadow.heightAt(at.x + half, at.z + half)) < 1e-4, `the ground at (${at.x + half}, ${at.z + half})`);
    }
    assert.equal(position.count, side * side);
    assert.ok(low < x - 17 && high > x + 17, "well past what she sees");
    // As its shader reads it: the texel its own place in the world falls on, the textures repeating.
    assert.equal(stage.field.wrapS, stage.paths.wrapS);
    const texel = (data: ArrayLike<number>, across: number, px: number, py: number, channel: number): number => {
      const wrap = (v: number): number => ((((v - half + GROUND_CELLS / 2) / GROUND_CELLS) % 1) + 1) % 1;
      return data[(Math.floor(wrap(py) * across + 1e-6) * across + Math.floor(wrap(px) * across + 1e-6)) * 4 + channel]!;
    };
    // The land past what she sees is drawn in over the next frames, a jump this far (none of hers) taking the longest.
    for (let frame = 0; frame < 60; frame += 1) stage.over(meadow);
    const paths = stage.paths.image.data as Uint8Array;
    for (let away = -23; away <= 23; away += 1) {
      for (const [px, py] of [[meadow.live.minX + 1.4375, y + away + 0.4375], [x + away + 0.4375, meadow.live.maxY - 1.5625]] as const) {
        if (px < meadow.live.minX || px >= meadow.live.maxX || py < meadow.live.minY || py >= meadow.live.maxY) continue;
        assert.ok(Math.abs(texel(paths, stage.paths.image.width, px, py, 1) / 255 - dirtAt(px - half, py - half)) < 0.01, "to its edges");
      }
    }
    for (let j = -15; j <= 15; j += 1) {
      for (let i = -15; i <= 15; i += 1) {
        const [px, py] = [Math.floor(x) + i + 0.4375, Math.floor(y) + j + 0.4375];
        const cell = Math.floor(py) * FOREST_SIZE + Math.floor(px);
        assert.ok(Math.abs(texel(stage.field.image.data as Uint8Array, GROUND_CELLS, px, py, 0) / 255 - greening(meadow.grass[cell]!)) < 0.01, "its grass");
        assert.ok(Math.abs(texel(paths, stage.paths.image.width, px, py, 1) / 255 - dirtAt(px - half, py - half)) < 0.01, "its dirt patches");
      }
    }
  }
});

test("ADR-0040 D5 grass and plants are drawn round where she is, and only there", async () => {
  const meadow = createMeadow({ seed: 5, size: FOREST_SIZE });
  const plants = buildMeadowPlants(meadow, await loadArtKinds([]), new Texture());
  const [x, y] = [MIDDLE + 60, MIDDLE + 40];
  meadow.plant(MIDDLE, MIDDLE);
  walk(meadow, x, y);
  meadow.green(x, y);
  meadow.plant(x + 1, y);
  plants.update(meadow, 0);
  assert.equal(plants.meshes.reduce((sum, mesh) => sum + mesh.count, 0), 1, "the one near her");
  const matrix = new Matrix4();
  const at = new Vector3();
  let near = 0;
  for (let tuft = 0; tuft < plants.tufts.count; tuft += 1) {
    plants.tufts.getMatrixAt(tuft, matrix);
    if (matrix.elements[5] === 0) continue;
    at.setFromMatrixPosition(matrix);
    assert.ok(Math.abs(at.y - meadow.heightAt(at.x + MIDDLE, at.z + MIDDLE)) < 1e-4, "each tuft stands on the land");
    if (Math.hypot(at.x + MIDDLE - x, at.z + MIDDLE - y) < 1.5) near += 1;
  }
  assert.ok(near >= 5, `her green has its grass (${near} tufts)`);
});

test("ADR-0040 D5 the forest's trees, rocks and bushes run on over the map, from its seed: thick here, open there, none in another", () => {
  const round = sceneryRound(FOREST_SIZE, 7);
  const found = new Map<string, SceneryPiece>();
  const key = (piece: SceneryPiece): string => `${piece.x} ${piece.y}`;
  const pines: number[] = [];
  for (let minY = 24; minY <= 168; minY += 24) {
    for (let minX = 24; minX <= 168; minX += 24) {
      const pieces = round({ minX, minY, maxX: minX + 24, maxY: minY + 24 });
      assert.ok(pieces.length > 8, `something stands all over (${pieces.length} pieces from ${minX}, ${minY})`);
      pines.push(pieces.filter((piece) => piece.kind === "pine").length);
      for (const piece of pieces) found.set(key(piece), piece);
    }
  }
  assert.ok(Math.max(...pines) > 2 * Math.min(...pines), `thick and open (${Math.min(...pines)} to ${Math.max(...pines)} pines)`);
  const all = [...found.values()];
  for (const [k, a] of all.entries()) {
    for (const b of all.slice(k + 1)) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= footprint(a).radius + footprint(b).radius, `${a.id} and ${b.id} at (${a.x.toFixed(1)}, ${a.y.toFixed(1)})`);
  }
  const area = { minX: 30, minY: 170, maxX: 78, maxY: 218 };
  assert.deepEqual(sceneryRound(FOREST_SIZE, 7)(area), round(area), "the same whenever she comes");
  assert.notDeepEqual(sceneryRound(FOREST_SIZE, 8)(area), round(area), "and another forest's its own");
  const start = { minX: MIDDLE - 8, minY: MIDDLE - 8, maxX: MIDDLE + 8, maxY: MIDDLE + 8 };
  assert.deepEqual(sceneryRound(FOREST_SIZE, 8)(start), round(start), "round where she starts it is as it always is");
});

test("ADR-0040 D5 the scenery drawn goes with her, each piece standing on the land", async () => {
  const folder = new URL("../art/flattened/", import.meta.url);
  const record = JSON.parse(readFileSync(new URL("flattened.json", folder), "utf8")) as Flattened;
  const bytes = readFileSync(new URL("proxies.glb", folder));
  const proxies = await loadProxies(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const sources: FlatSources = { record, proxies, pictures: new Map(record.pieces.map((piece) => [piece.id, { colour: new Texture(), normal: new Texture(), depth: new Texture() }])) };
  const meadow = createMeadow({ seed: 7, size: FOREST_SIZE });
  const scenery = buildScenery(sources, FOREST_SIZE, 7);
  const stage = buildMeadowStage();
  for (const [x, y] of [[MIDDLE, MIDDLE], [MIDDLE - 64, MIDDLE + 50]] as const) {
    walk(meadow, x, y);
    const pieces = scenery.over(meadow.live);
    scenery.stand((px, pz) => meadow.heightAt(px + MIDDLE, pz + MIDDLE));
    stage.look(x - MIDDLE, y - MIDDLE);
    const drawn: string[] = [];
    const matrix = new Matrix4();
    for (const [id, card] of scenery.cards) {
      assert.ok(card instanceof InstancedMesh && card.count === scenery.shapes.get(id)!.count);
      for (let k = 0; k < card.count; k += 1) {
        card.getMatrixAt(k, matrix);
        const at = new Vector3().setFromMatrixPosition(matrix);
        assert.ok(Math.abs(at.y - meadow.heightAt(at.x + MIDDLE, at.z + MIDDLE)) < 1e-4);
        drawn.push(`${id} ${(at.x + MIDDLE).toFixed(2)} ${(at.z + MIDDLE).toFixed(2)}`);
      }
    }
    for (const piece of pieces) {
      const at = new Vector3(piece.x - MIDDLE, 0, piece.y - MIDDLE).project(stage.camera);
      if (Math.abs(at.x) < 1.15 && Math.abs(at.y) < 1.15) assert.ok(drawn.includes(`${piece.id} ${piece.x.toFixed(2)} ${piece.y.toFixed(2)}`), `${piece.id} in sight is drawn`);
    }
  }
});

test("ADR-0046 D1 nothing of the scenery stands in the river but the stones across it, and its mountains are rocky", () => {
  for (const seed of [2, 7]) {
    const { river } = createMeadow({ seed, size: FOREST_SIZE });
    const all = sceneryRound(FOREST_SIZE, seed, river)({ minX: 0, minY: 0, maxX: FOREST_SIZE, maxY: FOREST_SIZE });
    const stones = all.filter((piece) => piece.step === true);
    assert.ok(stones.length > 40 && stones.every((stone) => river!.crossing(stone.x, stone.y) && footprint(stone).solid === false), `stones to cross by (${stones.length}), in nobody's way`);
    for (const piece of all) if (piece.step !== true) assert.ok(!river!.within(piece.x, piece.y, footprint(piece).radius), `${piece.id} at (${piece.x.toFixed(1)}, ${piece.y.toFixed(1)}) is clear of the river`);
    const rocks = (from: number, to: number): number => all.filter(({ kind, step, y }) => step !== true && (kind === "boulder" || kind === "stone-heap") && y >= from && y < to).length;
    assert.ok(rocks(0, 36) > 3 * rocks(180, 216), `rocks (${rocks(0, 36)} by the mountains, ${rocks(180, 216)} far down)`);
  }
});

test("ADR-0046 D1 the camera goes up and down the slope with her, so she is mid-screen by the mountains and at the low end alike", () => {
  const meadow = createMeadow({ seed: 7, size: FOREST_SIZE });
  const stage = buildMeadowStage();
  const { min, max } = meadow.reach;
  for (const y of [min, MIDDLE, max]) {
    const x = meadow.river!.courseAt(y);
    walk(meadow, x, y);
    stage.look(x - MIDDLE, y - MIDDLE, 1, meadow.slopeAt(y));
    const at = new Vector3(x - MIDDLE, meadow.heightAt(x, y), y - MIDDLE).project(stage.camera);
    assert.ok(Math.hypot(at.x, at.y) < 0.15, `at ${y}: ${at.x.toFixed(2)}, ${at.y.toFixed(2)}`);
  }
});

test("ADR-0046 D1 the river is drawn at its own height, its bed as gravel between its banks, its ripples running down it, and another forest's river in its own place", () => {
  const meadow = createMeadow({ seed: 7, size: FOREST_SIZE });
  const stage = buildMeadowStage();
  for (const seed of [7, 8]) {
    if (seed !== 7) meadow.reset(seed);
    stage.over(meadow);
    stage.shapeLand(meadow);
    stage.paintWater(meadow);
    for (let frame = 0; frame < 60; frame += 1) stage.over(meadow);
    const { live, size } = meadow;
    const river = meadow.river!;
    const [position, course] = [stage.water.geometry.getAttribute("position"), stage.water.geometry.getAttribute("course")];
    const paths = stage.paths.image;
    let running = 0;
    for (let vertex = 0; vertex < GROUND_CELLS ** 2; vertex += 1) {
      const [x, y] = [live.minX + (vertex % GROUND_CELLS), live.minY + Math.floor(vertex / GROUND_CELLS)];
      const { away, half, at, along } = river.near(x + 0.5, y + 0.5);
      const texel = (((y * 8 + 4) % paths.height) * paths.width + ((x * 8 + 4) % paths.width)) * 4;
      // The middle map's cells repeat from its own corner, a whole number of times.
      const bed = (paths.data as Uint8Array)[texel]! / 255;
      if (away < half - 0.3) assert.ok(bed > 0.5, `seed ${seed}: gravel at (${x}, ${y})`);
      if (away > half + 0.3) assert.ok(bed < 0.5, `seed ${seed}: none at (${x}, ${y})`);
      if (away > half) continue;
      if (meadow.open[y * size + x] === 1) assert.ok(Math.abs(position.getY(vertex) - river.surface(at, meadow.riverLevel)) < 0.02, "at its height");
      assert.ok(Math.abs(course.getX(vertex) - along) < 1e-3);
      running += course.getZ(vertex) > 0 ? 1 : 0;
    }
    assert.ok(running > 80, `it runs (${running} cells)`);
  }
});
