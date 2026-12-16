import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

import { Box3, InstancedMesh, Matrix4, type MeshToonMaterial, Raycaster, Vector3 } from "three";

import { forestGap, GAP_WIDTH } from "@little-forest/animals/gap";
import { createMeadow, glade } from "@little-forest/meadow/meadow";

import { loadArtKinds, type ArtKinds, type ArtRecord } from "./art-kinds.ts";
import { FLY_HEIGHT } from "./bees.ts";
import { CROWN_HEIGHT, CROWN_RADIUS, EMBLEM_AT } from "./emblem-tree.ts";
import { buildMeadowStage } from "./meadow-stage.ts";
import { buildScenery, SCENERY_KINDS, sceneryPieces } from "./scenery.ts";

const SIZE = 48;
const ramp = () => (buildMeadowStage().ground.material as MeshToonMaterial).gradientMap!;

// The six 0.2-look assets as the game draws them: each folder's drawn version.
async function sceneryKinds(only: readonly string[] = SCENERY_KINDS): Promise<ArtKinds> {
  return loadArtKinds(
    only.map((kind) => {
      const folder = new URL(`../art/assets/${kind}/`, import.meta.url);
      const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
      const bytes = readFileSync(fileURLToPath(new URL(record.versions[record.drawn].glb.file, folder)));
      return { record, glb: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer };
    }),
  );
}

// Every piece drawn, as the box it fills in the world (world cells, the meadow's middle at 0).
async function drawnBoxes(): Promise<{ kind: string; box: Box3 }[]> {
  const scenery = buildScenery(await sceneryKinds(), ramp(), SIZE);
  const boxes: { kind: string; box: Box3 }[] = [];
  for (const [kind, mesh] of Object.entries(scenery.meshes)) {
    mesh.geometry.computeBoundingBox();
    for (let i = 0; i < mesh.count; i += 1) {
      boxes.push({ kind, box: mesh.geometry.boundingBox!.clone().applyMatrix4(mesh.getMatrixAt(i, new Matrix4())) });
    }
  }
  return boxes;
}

test("each scenery kind is drawn from its accepted asset, one instanced mesh each, as the layout sets it out", async () => {
  const scenery = buildScenery(await sceneryKinds(), ramp(), SIZE);
  const pieces = sceneryPieces(SIZE);
  for (const kind of SCENERY_KINDS) {
    const mesh = scenery.meshes[kind];
    assert.ok(mesh instanceof InstancedMesh && mesh.parent === scenery.group, `${kind} is drawn`);
    assert.equal(mesh.userData.fromAsset, true, `${kind} from its asset`);
    assert.equal(mesh.count, pieces.filter((piece) => piece.kind === kind).length);
  }
  const count = (kind: string) => pieces.filter((piece) => piece.kind === kind).length;
  assert.ok(count("boulder") >= 2 && count("stone-heap") >= 2, "a few boulders and stone heaps");
  assert.ok(count("log") >= 1 && count("log") <= 2, "a log or two");
  assert.ok(count("pine") >= 2 && count("fern") >= 2 && count("bush") >= 2, "pines, ferns and bushes");
});

test("a kind whose asset is not accepted is left out, never drawn as a code shape", async () => {
  const none = buildScenery(await loadArtKinds([]), ramp(), SIZE);
  assert.equal(none.group.children.length, 0, "no assets, no scenery");
  assert.deepEqual(Object.keys(none.meshes), []);

  const some = buildScenery(await sceneryKinds(["boulder", "pine"]), ramp(), SIZE);
  assert.deepEqual(Object.keys(some.meshes).sort(), ["boulder", "pine"]);
  assert.equal(some.group.children.length, 2);
});

test("the scenery is seeded and fixed: the same layout every time, whatever the meadow's seed, so a start-over keeps it", () => {
  assert.deepEqual(sceneryPieces(SIZE), sceneryPieces(SIZE));
  assert.equal(sceneryPieces.length, 1, "it takes the meadow's size alone, never its seed");
});

test("scenery is kept off her planting cells: none of it stands in the glade, and a tap on it still plants", async () => {
  const { min, max } = glade(SIZE);
  const half = SIZE / 2;
  const theGlade = new Box3(new Vector3(min - half, -1, min - half), new Vector3(max - half, 10, max - half));
  for (const { kind, box } of await drawnBoxes()) {
    assert.ok(!box.intersectsBox(theGlade), `a ${kind} at (${box.min.x.toFixed(2)}, ${box.min.z.toFixed(2)}) keeps out of the glade`);
  }
  // Out of the glade a tap plants where it lands, as it always has: on scenery that is forgiven, and nothing breaks.
  const meadow = createMeadow({ seed: 3 });
  for (const piece of sceneryPieces(SIZE)) assert.ok(meadow.plant(piece.x, piece.y) >= 0, `a seed goes in at the ${piece.kind}`);
});

test("the gap stays clear: nothing stands on the animals' way in and out", async () => {
  const gap = forestGap(SIZE);
  const half = SIZE / 2;
  const way = new Box3(
    new Vector3(gap.outsideX - 1 - half, -1, gap.y - GAP_WIDTH / 2 - half),
    new Vector3(gap.x + 1 - half, 10, gap.y + GAP_WIDTH / 2 - half),
  );
  for (const { kind, box } of await drawnBoxes()) assert.ok(!box.intersectsBox(way), `a ${kind} keeps off the way to the gap`);
});

test("under the fixed camera no scenery hides an animal, the gap or the emblem tree, and every piece is on the screen", async () => {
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

  const scenery = buildScenery(await sceneryKinds(), ramp(), SIZE);
  scenery.group.updateMatrixWorld(true);
  const meshes = Object.values(scenery.meshes);
  // Seen from the point, toward the camera: whatever the ray meets stands in front of it.
  const ray = new Raycaster();
  const toCamera = stage.camera.getWorldDirection(new Vector3()).negate();
  const problems: string[] = [];
  for (const { what, point } of watched) {
    ray.set(point, toCamera);
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit !== undefined) {
      const kind = Object.entries(scenery.meshes).find(([, mesh]) => mesh === hit.object)![0];
      problems.push(`a ${kind} hides ${what} at (${(point.x + half).toFixed(1)}, ${(point.z + half).toFixed(1)}, ${point.y.toFixed(2)})`);
    }
  }
  for (const { kind, box } of await drawnBoxes()) {
    const foot = box.getCenter(new Vector3()).setY(0);
    const [x, y] = [foot.x + half, foot.z + half];
    if (Math.hypot(x - EMBLEM_AT.x, y - EMBLEM_AT.y) <= CROWN_RADIUS + 0.5) problems.push(`a ${kind} at (${x.toFixed(1)}, ${y.toFixed(1)}) stands under the emblem tree`);
    foot.project(stage.camera);
    if (Math.abs(foot.x) > 0.95 || Math.abs(foot.y) > 0.95) problems.push(`a ${kind} at (${x.toFixed(1)}, ${y.toFixed(1)}) is off the screen at 1280x800`);
  }
  assert.deepEqual([...new Set(problems)], []);
});
