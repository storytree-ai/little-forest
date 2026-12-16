import { test } from "node:test";
import assert from "node:assert/strict";

import { Mesh, Plane, Raycaster, Vector2, Vector3 } from "three";

import { createMeadow, GRASS_FLOOR } from "@little-forest/meadow/meadow";

import { buildMeadowStage, CRACKED_COLOUR, ELEVATION_DEGREES, GROUND_CELLS, grassColour, PUDDLE_COLOUR, RABBIT_CELLS } from "./meadow-stage.ts";

const SCREENS: ReadonlyArray<readonly [number, number]> = [
  [1280, 800],
  [1920, 1200],
  [1024, 768],
  [1920, 1080],
  [2560, 1080],
  [800, 1280],
  [768, 1024],
];

function directionOf(stage: ReturnType<typeof buildMeadowStage>): Vector3 {
  stage.camera.updateMatrixWorld();
  return stage.camera.getWorldDirection(new Vector3());
}

test("1.1 the app module builds a scene with the grass field under the fixed camera", () => {
  const stage = buildMeadowStage();
  stage.resize(1280, 800);

  assert.ok(stage.scene.isScene);
  assert.ok(stage.scene.children.includes(stage.ground), "the ground is in the scene");
  assert.ok(stage.ground instanceof Mesh);
  const triangles = stage.ground.geometry.getAttribute("position").count / 3;
  assert.equal(triangles, GROUND_CELLS * GROUND_CELLS * 2, "two low-poly triangles per cell");
  assert.ok(stage.ground.geometry.getAttribute("color") !== undefined, "flat colours ride on the vertices");
  const greens = new Set<string>();
  const colour = stage.ground.geometry.getAttribute("color");
  for (let i = 0; i < colour.count; i += 3) greens.add(`${colour.getX(i).toFixed(3)},${colour.getY(i).toFixed(3)},${colour.getZ(i).toFixed(3)}`);
  assert.ok(greens.size >= 3 && greens.size <= 6, `a few banded greens, not a gradient (saw ${greens.size})`);
});

test("1.2 the camera is orthographic at about 50 degrees elevation and a fixed azimuth", () => {
  const stage = buildMeadowStage();
  assert.ok(stage.camera.isOrthographicCamera);
  stage.resize(1280, 800);
  const first = directionOf(stage);
  const elevation = (Math.asin(-first.y) * 180) / Math.PI;
  assert.ok(Math.abs(elevation - ELEVATION_DEGREES) < 0.01, `looks down at ${elevation} degrees`);
  assert.equal(ELEVATION_DEGREES, 50);

  for (const [width, height] of SCREENS) {
    stage.resize(width, height);
    const now = directionOf(stage);
    assert.ok(now.distanceTo(first) < 1e-9, `the camera never turns (${width}x${height})`);
    assert.equal(stage.camera.zoom, 1, "the camera never zooms");
  }
});

test("1.3 the grass fills the view at any screen shape, and a rabbit spans about 60 to 80 CSS px on 1280x800", () => {
  const stage = buildMeadowStage();
  const ground = new Plane(new Vector3(0, 1, 0), 0);
  const raycaster = new Raycaster();
  const edge = GROUND_CELLS / 2;

  for (const [width, height] of SCREENS) {
    stage.resize(width, height);
    stage.camera.updateMatrixWorld();
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]] as const) {
      raycaster.setFromCamera(new Vector2(x, y), stage.camera);
      const hit = raycaster.ray.intersectPlane(ground, new Vector3());
      assert.ok(hit !== null, `the corner (${x}, ${y}) of ${width}x${height} looks at the ground`);
      assert.ok(Math.abs(hit.x) < edge - 1 && Math.abs(hit.z) < edge - 1, `the corner (${x}, ${y}) of ${width}x${height} lands on grass, at ${hit.x.toFixed(1)}, ${hit.z.toFixed(1)}`);
    }
  }

  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).normalize();
  const tail = new Vector3(0, 0, 0).project(stage.camera);
  const nose = right.multiplyScalar(RABBIT_CELLS).project(stage.camera);
  const pixels = ((nose.x - tail.x) / 2) * 1280;
  assert.ok(pixels >= 60 && pixels <= 80, `a rabbit spans ${pixels.toFixed(1)} CSS px`);
});

test("the grass field wears its biomass: greener when lush, paler when grazed or dry", () => {
  const meadow = createMeadow({ seed: 5 });
  assert.equal(meadow.size, GROUND_CELLS, "a ground cell for every meadow cell");
  meadow.graze(20, 30, 1);
  const stage = buildMeadowStage();
  stage.paintGrass(meadow.grass);

  const colour = stage.ground.geometry.getAttribute("color");
  for (let j = 0; j < GROUND_CELLS; j += 1) {
    for (let i = 0; i < GROUND_CELLS; i += 1) {
      const expected = grassColour(meadow.grass[j * GROUND_CELLS + i]!);
      const first = (j * GROUND_CELLS + i) * 6;
      for (let vertex = first; vertex < first + 6; vertex += 1) {
        const seen = [colour.getX(vertex), colour.getY(vertex), colour.getZ(vertex)];
        assert.deepEqual(seen, [expected.r, expected.g, expected.b].map((value) => Math.fround(value)), `cell ${i}, ${j}`);
      }
    }
  }

  const levels = Array.from({ length: 21 }, (_, step) => GRASS_FLOOR + ((1 - GRASS_FLOOR) * step) / 20).map(grassColour);
  // Green's share of the colour, whatever its lightness; and how light it is.
  const greenness = levels.map((c) => c.g / (c.r + c.g + c.b));
  const lightness = levels.map((c) => c.r + c.g + c.b);
  for (let step = 1; step < levels.length; step += 1) {
    assert.ok(greenness[step]! >= greenness[step - 1]!, "lusher is never less green");
    assert.ok(lightness[step]! <= lightness[step - 1]!, "lusher is never paler");
  }
  assert.ok(greenness.at(-1)! > greenness[0]! + 0.2, "lush is plainly greener than grazed bare");
  assert.ok(lightness[0]! > lightness.at(-1)! * 1.5, "grazed bare is plainly paler than lush");
  const bands = new Set(levels.map((c) => c.getHexString()));
  assert.ok(bands.size >= 4 && bands.size <= 8, `a few banded shades, not a gradient (saw ${bands.size})`);
});

test("3.2 and 3.3 a puddle shows as water and cracked ground as pale, cell by cell, as the meadow holds them", () => {
  const meadow = createMeadow({ seed: 5 });
  meadow.puddle[10 * GROUND_CELLS + 12] = 1;
  meadow.cracked[30 * GROUND_CELLS + 4] = 1;
  const stage = buildMeadowStage();
  stage.paintGrass(meadow.grass, meadow.puddle, meadow.cracked);
  const colour = stage.ground.geometry.getAttribute("color");
  const worn = (cell: number) => [colour.getX(cell * 6), colour.getY(cell * 6), colour.getZ(cell * 6)];
  const as = (c: { r: number; g: number; b: number }) => [c.r, c.g, c.b].map((value) => Math.fround(value));
  assert.deepEqual(worn(10 * GROUND_CELLS + 12), as(PUDDLE_COLOUR), "the puddle wears water");
  assert.deepEqual(worn(30 * GROUND_CELLS + 4), as(CRACKED_COLOUR), "the cracked cell wears dry ground");
  assert.deepEqual(worn(20 * GROUND_CELLS + 20), as(grassColour(meadow.grass[20 * GROUND_CELLS + 20]!)), "the rest wears its grass");

  assert.ok(PUDDLE_COLOUR.b > PUDDLE_COLOUR.g && PUDDLE_COLOUR.g > PUDDLE_COLOUR.r, "water is blue");
  const palest = grassColour(GRASS_FLOOR);
  assert.ok(CRACKED_COLOUR.r + CRACKED_COLOUR.g + CRACKED_COLOUR.b > palest.r + palest.g + palest.b, "cracked ground is paler than the driest grass");
});
