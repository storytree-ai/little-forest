import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { InstancedMesh, Matrix4, Quaternion, Texture, Vector3 } from "three";

import type { Flattened } from "../art/flatten/checks.ts";
import { bleed, buildFlatPieces, flatQuad, flatView, loadProxies, type FlatSources } from "./flattened.ts";
import { buildMeadowStage, towardCamera } from "./meadow-stage.ts";

const folder = new URL("../art/flattened/", import.meta.url);
const record = JSON.parse(readFileSync(new URL("flattened.json", folder), "utf8")) as Flattened;

async function sources(): Promise<FlatSources> {
  const bytes = readFileSync(new URL("proxies.glb", folder));
  const proxies = await loadProxies(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer);
  const pictures = new Map(record.pieces.map((piece) => [piece.id, { colour: new Texture(), normal: new Texture(), depth: new Texture() }]));
  return { record, pictures, proxies };
}

test("ADR-0031 D2 each flattened piece stands on a picture card facing the game's camera, its ground point where its picture puts it", () => {
  const stage = buildMeadowStage();
  stage.camera.updateMatrixWorld();
  const { right, up } = flatView();
  assert.ok(right.distanceTo(new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0)) < 1e-9, "its right is the screen's");
  assert.ok(up.distanceTo(new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 1)) < 1e-9, "its up is the screen's");
  assert.deepEqual(record.camera, { elevation: 50, azimuth: 45 }, "flattened at the game's camera");

  for (const piece of record.pieces) {
    const quad = flatQuad(piece, record.pixelsPerCell);
    const position = quad.getAttribute("position");
    const uv = quad.getAttribute("uv");
    const [width, height] = piece.pixels.map((pixels) => pixels / record.pixelsPerCell) as [number, number];
    // Each corner, back from the world onto the picture, lands on the picture's own corner.
    for (let k = 0; k < position.count; k += 1) {
      const at = new Vector3().fromBufferAttribute(position, k);
      assert.ok(Math.abs(at.dot(towardCamera())) < 1e-5, `${piece.id}'s card faces the camera`);
      const [px, py] = [at.dot(right) * record.pixelsPerCell + piece.ground[0], piece.ground[1] - at.dot(up) * record.pixelsPerCell];
      assert.ok(Math.abs(px - uv.getX(k) * piece.pixels[0]) < 1e-3 && Math.abs(py - (1 - uv.getY(k)) * piece.pixels[1]) < 1e-3, `${piece.id}'s corner ${k} is its picture's`);
    }
    assert.ok(Math.abs(width * height - cardArea(position)) < 1e-6, `${piece.id}'s card is its picture's size in cells`);
  }
});

function cardArea(position: { count: number; getX(i: number): number; getY(i: number): number; getZ(i: number): number }): number {
  const [a, b, c] = [0, 1, 2].map((k) => new Vector3(position.getX(k), position.getY(k), position.getZ(k)));
  return b!.clone().sub(a!).cross(c!.clone().sub(a!)).length();
}

test("ADR-0031 D2 each piece's own shape stands where its picture shows it: every corner of the shape falls on its picture, no nearer the camera than its depth picture", async () => {
  const { proxies } = await sources();
  const { right, up, view } = flatView();
  assert.deepEqual([...proxies.keys()].sort(), record.pieces.map((piece) => piece.id).sort(), "one shape for each piece");
  for (const piece of record.pieces) {
    const shape = proxies.get(piece.id)!;
    shape.computeBoundingBox();
    const box = shape.boundingBox!;
    assert.ok(box.min.y < 0.05, `${piece.id}'s shape stands on the ground, not over it`);
    assert.ok(Math.abs(box.max.y - piece.cells[1]) < 0.2 * piece.cells[1], `${piece.id}'s shape is as tall as the piece (${box.max.y.toFixed(2)} of ${piece.cells[1]})`);
    const position = shape.getAttribute("position");
    const slack = 0.15 * Math.max(...piece.cells);
    for (let k = 0; k < position.count; k += 1) {
      const at = new Vector3().fromBufferAttribute(position, k);
      // A dome's half under the ground is hidden there, as the piece's own roots would be.
      if (at.y < 0) continue;
      const [px, py] = [at.dot(right) * record.pixelsPerCell + piece.ground[0], piece.ground[1] - at.dot(up) * record.pixelsPerCell];
      const margin = slack * record.pixelsPerCell;
      assert.ok(px > -margin && px < piece.pixels[0] + margin && py > -margin && py < piece.pixels[1] + margin, `${piece.id}'s shape at (${px.toFixed(0)}, ${py.toFixed(0)}) falls on its picture`);
      const depth = at.dot(view);
      // The depth picture holds the piece's near side, so only that bounds the shape.
      assert.ok(depth > piece.depth.near - slack, `${piece.id}'s shape at depth ${depth.toFixed(2)} lies behind its picture's nearest, ${piece.depth.near}`);
    }
  }
});

test("ADR-0031 D2 the pictures are drawn by instanced cards that take light and shadow, and their shapes cast the shadows unseen", async () => {
  const placements = [
    { id: "pine-01", x: -6, z: -3, scale: 1 },
    { id: "pine-01", x: -7, z: -2, scale: 1.1 },
    { id: "boulder-02", x: 6, z: 1, scale: 0.9 },
  ];
  const flat = buildFlatPieces(placements, await sources());
  assert.deepEqual([...flat.cards.keys()].sort(), ["boulder-02", "pine-01"], "a card mesh for each piece used, no more");
  const pines = flat.cards.get("pine-01")!;
  assert.ok(pines instanceof InstancedMesh && pines.parent === flat.group);
  assert.equal(pines.count, 2);
  assert.ok(!pines.castShadow && pines.receiveShadow, "a card receives shadows and casts none of its own");
  assert.ok(pines.layers.isEnabled(0), "the camera sees the cards");

  const shapes = flat.shapes.get("pine-01")!;
  assert.ok(shapes instanceof InstancedMesh && shapes.parent === flat.group);
  assert.equal(shapes.count, 2);
  assert.ok(shapes.castShadow, "the shape casts the piece's shadow");
  assert.ok(!shapes.layers.isEnabled(0) && shapes.layers.isEnabled(1), "the camera never sees a shape; the sun's shadow does");
  const stage = buildMeadowStage();
  const sun = stage.scene.children.find((child) => "shadow" in child && child.castShadow) as unknown as { shadow: { camera: { layers: { isEnabled(layer: number): boolean } } } };
  assert.ok(sun.shadow.camera.layers.isEnabled(1), "the sun's shadow sees the shapes");

  const [card, shape] = [new Matrix4(), new Matrix4()];
  for (let i = 0; i < 2; i += 1) {
    pines.getMatrixAt(i, card);
    shapes.getMatrixAt(i, shape);
    assert.deepEqual(card.elements, shape.elements, "each shape stands with its card");
    const at = new Vector3();
    const scale = new Vector3();
    card.decompose(at, new Quaternion(), scale);
    const placed = placements.filter((placement) => placement.id === "pine-01")[i]!;
    assert.ok(at.distanceTo(new Vector3(placed.x, 0, placed.z)) < 1e-6 && Math.abs(scale.x - placed.scale) < 1e-6, "where and as big as the layout says");
  }
});

test("a picture's colours are bled into the clear pixels round the piece, its partly covered edge keeping its own colour, so filtering shows no rim", () => {
  // A 5x1 picture: one opaque green pixel in the middle, a half-covered lighter green one beside it, clear black round
  // them.
  const rgba = new Uint8Array([0, 0, 0, 0, 0, 0, 0, 0, 40, 200, 60, 255, 60, 210, 80, 128, 0, 0, 0, 0]);
  bleed(rgba, 5, 1, 2);
  assert.deepEqual([...rgba.slice(8, 12)], [40, 200, 60, 255], "what the piece fully covers is untouched");
  assert.deepEqual([...rgba.slice(12, 16)], [60, 210, 80, 128], "its partly covered edge keeps its own colour and cover");
  assert.deepEqual([...rgba.slice(4, 8)], [40, 200, 60, 0], "its clear neighbour takes its colour and stays clear");
  assert.deepEqual([...rgba.slice(0, 4)], [40, 200, 60, 0], "and the next, a pass later");
  assert.deepEqual([...rgba.slice(16, 20)], [60, 210, 80, 0], "the clear pixel beside the edge takes the edge's colour");
});
