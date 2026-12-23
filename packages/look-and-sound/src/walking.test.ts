import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { DirectionalLight, InstancedMesh, Matrix4, Texture, Vector3 } from "three";

import { FOREST_SIZE, createMeadow, MEADOW_SIZE, type Meadow } from "@little-forest/meadow/meadow";
import { dirtAt } from "@little-forest/meadow/dirt";
import { PLANT_CLEAR, waterDistance } from "@little-forest/meadow/water";

import type { Flattened } from "../art/flatten/checks.ts";
import { loadArtKinds } from "./art-kinds.ts";
import { loadProxies, type FlatSources } from "./flattened.ts";
import { createFollow } from "./follow.ts";
import { LAND_REACH, LAND_VERTICES } from "./island.ts";
import { buildMeadowPlants } from "./meadow-plants.ts";
import { buildMeadowStage, greening, GROUND_CELLS, waterDistanceDrawn } from "./meadow-stage.ts";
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
  stage.showStream(meadow.stream, FOREST_SIZE);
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
      // Beside the stream the bed is drawn raised under its ribbon, and the ground a cell or two off curves with it.
      if (waterDistance([meadow.stream!], at.x + half, at.z + half) < 3) continue;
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
        const off = waterDistance([meadow.stream!], px, py);
        if (off < 1.9) assert.ok(Math.abs(waterDistanceDrawn(texel(paths, stage.paths.image.width, px, py, 3)) - off) < 0.05, "and the stream's banks");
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

test("ADR-0040 D5 the forest's trees, rocks and bushes run on over the map, from its seed: thick here, open there, none in another or the stream", () => {
  const round = sceneryRound(FOREST_SIZE, 7);
  const stream = createMeadow({ seed: 7, size: FOREST_SIZE }).stream!;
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
    assert.ok(waterDistance([stream], a.x, a.y) >= footprint(a).radius + PLANT_CLEAR - 0.05, "clear of the stream");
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
