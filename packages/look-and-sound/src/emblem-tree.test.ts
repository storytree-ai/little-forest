import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { Box3, Color, InstancedMesh, Matrix4, Mesh, MeshLambertMaterial, Vector3 } from "three";

import { MEADOW_SIZE } from "@little-forest/meadow/meadow";

import { type ArtRecord, loadArtKinds } from "./art-kinds.ts";
import { BOUGHS, buildEmblemTree, closedShapes, CROWN, CROWN_HEIGHT, CROWN_RADIUS, DRIES, EMBLEM_AT, type EmblemTree, emblemPose } from "./emblem-tree.ts";
import { buildMeadowStage } from "./meadow-stage.ts";

// The weather's one switch sits in the top-left corner, this wide (hands' BUTTON_PX).
const TRAY_PX = 100;
const folder = new URL("../art/assets/emblem-tree/", import.meta.url);
const record = JSON.parse(readFileSync(new URL("asset.json", folder), "utf8")) as ArtRecord;
const file = readFileSync(new URL(record.versions[record.drawn].glb.file, folder));
const kinds = await loadArtKinds([{ record, glb: file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer }]);
const { ramp } = buildMeadowStage();
const built = (): EmblemTree => buildEmblemTree(MEADOW_SIZE, kinds, ramp);
const down = Array.from({ length: 101 }, (_, k) => 1 - k / 100);

const partsOf = (tree: EmblemTree) => tree.body.userData.parts as Record<string, InstancedMesh>;
const placed = new Matrix4();
// Every corner of the tree as it stands drawn, its sway aside, about its foot.
function corners(tree: EmblemTree): Vector3[] {
  return [tree.body, ...Object.values(partsOf(tree))].flatMap((mesh) => {
    mesh.getMatrixAt(0, placed);
    const at = mesh.geometry.getAttribute("position");
    return Array.from({ length: at.count }, (_, k) => new Vector3().fromBufferAttribute(at, k).applyMatrix4(placed));
  });
}
const middleHeight = (mesh: InstancedMesh): number => {
  mesh.getMatrixAt(0, placed);
  mesh.geometry.computeBoundingBox();
  return mesh.geometry.boundingBox!.getCenter(new Vector3()).applyMatrix4(placed).y;
};

test("4.1 the emblem tree is drawn from its asset, its boughs and crown the parts that move", () => {
  assert.deepEqual([...record.parts!].sort(), [...BOUGHS, CROWN].sort());
  const tree = built();
  assert.equal(tree.body.userData.fromAsset, true);
  assert.deepEqual(Object.keys(partsOf(tree)).sort(), [...BOUGHS, CROWN].sort());
});

test("4.1 balanced, it is full and green, and no leaf falls", () => {
  const tree = built();
  tree.update(1, 3);
  assert.equal(tree.fullness, 1);
  assert.equal(tree.dryness, 0);
  assert.equal(tree.leaves.count, 0);
});

test("4.1 as the forest wobbles it thins, dries, sags and drops its leaves, each step a little more", () => {
  const tree = built();
  let before = { full: 1, dry: 0, falling: 0 };
  for (const health of down) {
    tree.update(health, 0);
    const now = { full: tree.fullness, dry: tree.dryness, falling: tree.leaves.count };
    assert.ok(now.full <= before.full + 1e-9 && now.falling >= before.falling, `thinner, and dropping more, at ${health}`);
    assert.ok(now.dry >= before.dry - 0.03, `drier at ${health} (${before.dry.toFixed(3)} to ${now.dry.toFixed(3)})`);
    before = now;
  }
  const [well, ill] = [built(), built()];
  well.update(1, 0);
  ill.update(0.25, 0);
  assert.ok(ill.fullness > 0.08 && ill.fullness < 0.4, `clearly thinner, never bare (${ill.fullness.toFixed(2)})`);
  assert.ok(ill.dryness > 0.95, `all dry (${ill.dryness.toFixed(2)})`);
  assert.ok(ill.leaves.count > 7, "leaves falling");
  for (const name of BOUGHS) assert.ok(middleHeight(partsOf(ill)[name]!) < middleHeight(partsOf(well)[name]!) - 0.15, `${name} bows`);
});

// Directions all round, to measure a shape's widths by.
const ROUND = Array.from({ length: 200 }, (_, k) => new Vector3().setFromSphericalCoords(1, Math.acos(1 - (k + 0.5) / 200), k * 2.4));

test("4.1 wobbling, what leaf is left is small soft clumps, never flat discs, and the leaves that fall are small and long", () => {
  const [well, ill] = [built(), built()];
  ill.update(0.2, 0);
  for (const name of [...BOUGHS, CROWN]) {
    const at = partsOf(ill)[name]!.geometry.getAttribute("position").array;
    const [colour, green] = [ill, well].map((tree) => partsOf(tree)[name]!.geometry.getAttribute("color").array);
    const shapes = new Map<number, Vector3[]>();
    // By the well tree's corners, for a leaf drawn in to nothing has them all at one spot. Wood keeps its colour.
    closedShapes(partsOf(well)[name]!.geometry.getAttribute("position").array).forEach((shape, triangle) => {
      if (colour![triangle * 9] === green![triangle * 9]) return;
      for (let corner = triangle * 3; corner < triangle * 3 + 3; corner += 1) shapes.set(shape, [...(shapes.get(shape) ?? []), new Vector3().fromArray(at, corner * 3)]);
    });
    const widths = [...shapes.values()]
      .map((spots) => ROUND.map((way) => Math.max(...spots.map((spot) => spot.dot(way))) - Math.min(...spots.map((spot) => spot.dot(way)))))
      .map((across) => ({ thin: Math.min(...across), wide: Math.max(...across) }))
      .filter(({ wide }) => wide > 0.02);
    assert.ok(widths.length >= 3, `${name} keeps a cluster (${widths.length})`);
    for (const { thin, wide } of widths) assert.ok(thin > 0.55 * wide && wide < 0.6, `${name}'s clump is ${thin.toFixed(2)} by ${wide.toFixed(2)}`);
  }
  ill.leaves.geometry.computeBoundingBox();
  const { x, y, z } = ill.leaves.geometry.boundingBox!.getSize(new Vector3());
  assert.ok(x < 0.24 && z < 0.6 * x && y < 0.4 * x, `a falling leaf is ${[x, y, z].map((side) => side.toFixed(2)).join(" by ")}`);
});

test("4.1 it never jumps: no small step of health moves or colours any corner far, and well again it is as it was", () => {
  const tree = built();
  tree.update(1, 5);
  const [first, green] = [corners(tree), partsOf(tree)[CROWN]!.geometry.getAttribute("color").array.slice()];
  let before = first;
  let falling = new Map<number, number>();
  const size = new Vector3();
  for (const health of [...down, ...down.toReversed()]) {
    tree.update(health, 5);
    const now = corners(tree);
    const most = Math.max(...now.map((corner, k) => corner.distanceTo(before[k]!)));
    assert.ok(most < 0.09, `at ${health} a corner moved ${most.toFixed(3)} cells`);
    before = now;
    const sizes = new Map<number, number>();
    for (let k = 0; k < tree.leaves.count; k += 1) {
      tree.leaves.getMatrixAt(k, placed);
      sizes.set(k, size.setFromMatrixScale(placed).x);
    }
    for (const k of new Set([...sizes.keys(), ...falling.keys()])) assert.ok(Math.abs((sizes.get(k) ?? 0) - (falling.get(k) ?? 0)) < 0.4, `falling leaf ${k} comes and goes little by little at ${health}`);
    falling = sizes;
  }
  corners(tree).forEach((corner, k) => assert.ok(corner.distanceTo(first[k]!) < 1e-6));
  assert.deepEqual(partsOf(tree)[CROWN]!.geometry.getAttribute("color").array, green);
});

test("4.1 no falling leaf jumps as the time goes on", () => {
  const tree = built();
  const at = (k: number) => {
    tree.leaves.getMatrixAt(k, placed);
    return { spot: new Vector3().setFromMatrixPosition(placed), size: new Vector3().setFromMatrixScale(placed).x };
  };
  let before: ReturnType<typeof at>[] = [];
  for (let frame = 0; frame < 30 * 14; frame += 1) {
    tree.update(0.2, frame / 30);
    const now = Array.from({ length: tree.leaves.count }, (_, k) => at(k));
    now.forEach((leaf, k) => {
      const last = before[k];
      if (last === undefined) return;
      assert.ok(Math.abs(leaf.size - last.size) < 0.2, `leaf ${k} at frame ${frame} grew ${last.size} to ${leaf.size}`);
      assert.ok(leaf.spot.distanceTo(last.spot) < 0.1 || Math.max(leaf.size, last.size) < 0.05, `leaf ${k} at frame ${frame} jumped`);
    });
    before = now;
  }
});

test("4.1 a balanced tree sways gently, its boughs one after another; a wobbling one hangs still and heavy", () => {
  const most = (health: number): number => Math.max(...Array.from({ length: 60 }, (_, k) => Math.abs(emblemPose(health, k * 0.1).sway(1))));
  assert.ok(most(1) > 0.01 && most(1) < 0.08, `gentle (${most(1)})`);
  assert.ok(most(0.2) < most(1) / 2);
  assert.notEqual(emblemPose(1, 2).sway(0), emblemPose(1, 2).sway(1.2));
});

test("the corner's tree and the forest's bend apart, and neither bends the asset", () => {
  const [one, other] = [built(), built()];
  one.update(0.2, 0);
  assert.equal(other.fullness, 1);
  assert.notEqual(partsOf(one)[CROWN]!.geometry, partsOf(other)[CROWN]!.geometry);
  const fresh = corners(built());
  corners(other).forEach((corner, k) => assert.ok(corner.distanceTo(fresh[k]!) < 1e-9));
});

test("without its asset a plain tree stands there, and still tells the health", async () => {
  const tree = buildEmblemTree(MEADOW_SIZE, await loadArtKinds([]), ramp);
  tree.update(0.2, 1);
  assert.ok(tree.dryness > 0.5 && tree.leaves.count > 0);
});

test("4.1 the tree stands in plain sight at the edge of the meadow, clear of the weather control", () => {
  const stage = buildMeadowStage();
  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const half = MEADOW_SIZE / 2;
  const screen = (at: Vector3) => {
    const p = at.clone().project(stage.camera);
    return { x: ((p.x + 1) / 2) * 1280, y: ((1 - p.y) / 2) * 800 };
  };
  const foot = new Vector3(EMBLEM_AT.x - half, 0, EMBLEM_AT.y - half);
  const tree = built();
  for (const health of [1, 0.5, 0.2]) {
    tree.update(health, 0);
    const seen = corners(tree).map((corner) => screen(corner.add(foot)));
    const [left, right] = [Math.min(...seen.map(({ x }) => x)), Math.max(...seen.map(({ x }) => x))];
    const [top, bottom] = [Math.min(...seen.map(({ y }) => y)), Math.max(...seen.map(({ y }) => y))];
    assert.ok(left > 0 && top > 0 && right < 1280 && bottom < 800, `on screen at ${health}`);
    assert.ok(left > TRAY_PX + 40 || top > TRAY_PX + 40, "clear of the weather's switch");
    // It hides hardly any of the glade.
    let hidden = 0;
    for (let j = half - 5; j < half + 5; j += 1) for (let i = half - 5; i < half + 5; i += 1) {
      const cell = screen(new Vector3(i + 0.5 - half, 0, j + 0.5 - half));
      if (cell.x > left && cell.x < right && cell.y > top && cell.y < bottom) hidden += 1;
    }
    assert.ok(hidden <= 4, `${hidden} glade cells behind it at ${health}`);
  }
});

test("the emblem tree wears quiet palette colours in the scenery's own light, and dries to the ground's own straw", () => {
  const palette = JSON.parse(readFileSync(new URL("../art/palette.json", import.meta.url), "utf8")) as { colours: Record<string, string> };
  const named = (hex: string): string => Object.keys(palette.colours).find((name) => palette.colours[name] === hex) ?? `unnamed ${hex}`;
  assert.deepEqual([...new Set(Object.values(DRIES).map(named))].sort(), ["ground-straw", "wilt"]);
  const tree = built();
  const worn = (): string[] => {
    const seen = new Set<string>();
    tree.group.traverse((part) => {
      if (!(part instanceof Mesh)) return;
      assert.ok(part.material instanceof MeshLambertMaterial, "lit as the flattened pieces are");
      const colour = part.geometry.getAttribute("color");
      for (let k = 0; k < colour.count; k += 1) seen.add(named(`#${new Color().fromBufferAttribute(colour, k).getHexString()}`));
    });
    return [...seen].sort();
  };
  tree.update(1, 0);
  assert.deepEqual(worn(), ["bark", "ground-straw", "kit-grass-deep", "leaf", "leaf-deep", "spirit-leaf"], "green on brown, its falling leaves straw");
  tree.update(0, 0);
  assert.deepEqual(worn(), ["bark", "ground-straw", "wilt"]);
});

test("its reach is as the scenery and the corner's picture take it", () => {
  const tree = built();
  const box = new Box3().setFromPoints(corners(tree));
  for (const reach of [-box.min.x, box.max.x, -box.min.z, box.max.z]) assert.ok(reach > CROWN_RADIUS && reach < CROWN_RADIUS + 0.2, `${reach.toFixed(2)} cells`);
  assert.ok(box.max.y > CROWN_HEIGHT + 0.9 && box.max.y < 3.1, `${box.max.y.toFixed(2)} tall`);
});
