import { test } from "node:test";
import assert from "node:assert/strict";

import { DirectionalLight, Mesh, Plane, Raycaster, Vector2, Vector3 } from "three";

import { forestGap } from "@little-forest/animals/gap";
import { createMeadow, glade, GRASS_FLOOR } from "@little-forest/meadow/meadow";

import {
  buildMeadowStage,
  CELLS_ACROSS,
  CRACKED_COLOUR,
  ELEVATION_DEGREES,
  greening,
  GROUND_CELLS,
  grassColour,
  PUDDLE_COLOUR,
  RABBIT_CELLS,
  SUN_ELEVATION_DEGREES,
} from "./meadow-stage.ts";
import { ISLAND_DEPTH, islandEdge } from "./island.ts";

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

const sunOf = (stage: ReturnType<typeof buildMeadowStage>) => stage.scene.children.find((child): child is DirectionalLight => child instanceof DirectionalLight)!;

test("1.1 the app module builds a scene with the natural ground under the fixed camera: the painterly grass, its field, and a stone-sided edge", () => {
  const stage = buildMeadowStage();
  stage.resize(1280, 800);

  assert.ok(stage.scene.isScene);
  assert.ok(stage.scene.children.includes(stage.ground), "the ground is in the scene");
  assert.ok(stage.ground instanceof Mesh);
  assert.ok(stage.ground.receiveShadow, "shadows fall on the ground");
  // The grass is one painterly surface (the art factory's flattened ground), coloured cell by cell by the meadow's
  // field: never flat tiles.
  assert.equal(stage.field.image.width, GROUND_CELLS);
  assert.equal(stage.field.image.height, GROUND_CELLS);
  assert.ok(stage.scene.children.includes(stage.sides), "the island's stone sides are in the scene");
  stage.sides.geometry.computeBoundingBox();
  const box = stage.sides.geometry.boundingBox!;
  assert.ok(box.min.y <= -ISLAND_DEPTH + 1e-6 && box.max.y <= 0.01, `the stone sides fall ${ISLAND_DEPTH} cells under the grass`);
  assert.ok(ISLAND_DEPTH >= 1, "a thick edge");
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

// Where on the ground a point of the screen looks, in world cells (the meadow's middle at 0).
function groundUnder(stage: ReturnType<typeof buildMeadowStage>, x: number, y: number): Vector3 {
  const raycaster = new Raycaster();
  raycaster.setFromCamera(new Vector2(x, y), stage.camera);
  return raycaster.ray.intersectPlane(new Plane(new Vector3(0, 1, 0), 0), new Vector3())!;
}

test("ADR-0030 D4 the camera is pulled out from 14 cells across, but a rabbit still spans about 50 to 60 CSS px on 1280x800", () => {
  const stage = buildMeadowStage();
  assert.ok(CELLS_ACROSS > 14 && CELLS_ACROSS <= 18, `${CELLS_ACROSS} cells across`);
  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).normalize();
  const tail = new Vector3(0, 0, 0).project(stage.camera);
  const nose = right.multiplyScalar(RABBIT_CELLS).project(stage.camera);
  const pixels = ((nose.x - tail.x) / 2) * 1280;
  assert.ok(pixels >= 50 && pixels <= 60, `a rabbit spans ${pixels.toFixed(1)} CSS px`);
});

test("ADR-0030 D4 on her tablet's 1280x800 the whole glade and the gap are in view, and the island's edge shows only at the screen's corners", () => {
  const stage = buildMeadowStage();
  const size = GROUND_CELLS;
  const half = size / 2;
  const { min, max } = glade(size);
  const gap = forestGap(size);
  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const onScreen = (x: number, y: number) => {
    const at = new Vector3(x - half, 0, y - half).project(stage.camera);
    return Math.abs(at.x) <= 1 && Math.abs(at.y) <= 1;
  };
  for (const [x, y] of [[min, min], [min, max], [max, min], [max, max]] as const) assert.ok(onScreen(x, y), `the glade's corner (${x}, ${y}) is in view`);
  assert.ok(onScreen(gap.outsideX, gap.outsideY), "where the animals come from, beyond the gap, is in view");

  for (const [width, height] of SCREENS) {
    stage.resize(width, height);
    stage.camera.updateMatrixWorld();
    // The middle of each side of the screen looks at the island; its corners may look past its edge.
    for (const [x, y] of [[-1, 0], [1, 0], [0, -1], [0, 1], [0, 0]] as const) {
      const hit = groundUnder(stage, x, y);
      assert.ok(islandEdge(hit.x, hit.z) < 0, `the screen's (${x}, ${y}) of ${width}x${height} looks at the island, at ${hit.x.toFixed(1)}, ${hit.z.toFixed(1)}`);
    }
  }
  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const corner = groundUnder(stage, 1, -1);
  assert.ok(islandEdge(corner.x, corner.z) > 0, "the island's stone edge shows in the screen's near corner");
});

test("the island holds the glade, the gap's way and the forest round it, and its edge is a soft, uneven line", () => {
  const half = GROUND_CELLS / 2;
  const { min, max } = glade(GROUND_CELLS);
  const gap = forestGap(GROUND_CELLS);
  for (let x = min - 3; x <= max + 3; x += 0.5) for (let y = min - 3; y <= max + 3; y += 0.5) assert.ok(islandEdge(x - half, y - half) < -0.5, `(${x}, ${y}) is well inside the island`);
  assert.ok(islandEdge(gap.outsideX - 1 - half, gap.outsideY - half) < -0.5, "beyond the gap is still island");
  assert.ok(islandEdge(half, half) > 0 && islandEdge(-half, -half) > 0, "the meadow's far corners are past the edge");
  // Not a ruled square: how far the edge stands from the middle drifts along it.
  const reach = Array.from({ length: 72 }, (_, k) => {
    const angle = (k / 72) * Math.PI * 2;
    let r = 0;
    while (islandEdge(Math.cos(angle) * r, Math.sin(angle) * r) < 0) r += 0.01;
    return r;
  });
  const sides = reach.filter((_, k) => k % 18 === 0);
  assert.ok(Math.max(...sides) - Math.min(...sides) > 0.2, "the sides' middles stand at different reaches");
});

test("the sun stands low and casts long, soft shadows over the whole island", () => {
  const stage = buildMeadowStage();
  const sun = sunOf(stage);
  assert.ok(sun.castShadow, "the sun casts shadows");
  const toSun = sun.position.clone().sub(sun.target.position).normalize();
  const elevation = (Math.asin(toSun.y) * 180) / Math.PI;
  assert.ok(Math.abs(elevation - SUN_ELEVATION_DEGREES) < 0.01 && elevation <= 40, `the sun is ${elevation.toFixed(1)} degrees up: shadows longer than the things casting them`);
  // Shadows fall to her right and a little toward her, as in Mick's pictures.
  stage.camera.updateMatrixWorld();
  const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0);
  const falls = new Vector3(-toSun.x, 0, -toSun.z).normalize();
  assert.ok(falls.dot(right) > 0.8, "shadows fall to the right");
  const camera = sun.shadow.camera;
  assert.ok(camera.right - camera.left >= GROUND_CELLS / 2 && camera.top - camera.bottom >= GROUND_CELLS / 2, "the shadow map covers the island");
  assert.ok(sun.shadow.radius > 1, "soft-edged");
});

test("the grass field wears its biomass: greener when lush, paler when grazed or dry, as a smooth drift rather than bands", () => {
  const meadow = createMeadow({ seed: 5 });
  assert.equal(meadow.size, GROUND_CELLS, "a ground cell for every meadow cell");
  meadow.graze(20, 30, 1);
  const stage = buildMeadowStage();
  const version = stage.field.version;
  stage.paintGrass(meadow.grass);
  assert.ok(stage.field.version > version, "the field is sent to the GPU again");

  // How far each cell's grass has greened is written into the ground's field, which the ground's shader tints the
  // painted grass by: none at the floor, all of it at full grass, quickly at first.
  assert.equal(greening(GRASS_FLOOR), 0);
  assert.equal(greening(1), 1);
  assert.ok(greening(0.3) > 0.4, "a meadow still filling in is already well on its way to green");
  const field = stage.field.image.data as Uint8Array;
  for (let cell = 0; cell < GROUND_CELLS * GROUND_CELLS; cell += 1) {
    assert.ok(Math.abs(field[cell * 4]! / 255 - greening(meadow.grass[cell]!)) <= 1 / 255 + 1e-6, `cell ${cell} holds its greening`);
    assert.equal(field[cell * 4 + 1], 0, "no puddle");
    assert.equal(field[cell * 4 + 2], 0, "no cracks");
  }

  const levels = Array.from({ length: 21 }, (_, step) => GRASS_FLOOR + ((1 - GRASS_FLOOR) * step) / 20).map((biomass) => grassColour(biomass));
  // Green's share of the colour, whatever its lightness; and how light it is.
  const greenness = levels.map((c) => c.g / (c.r + c.g + c.b));
  const lightness = levels.map((c) => c.r + c.g + c.b);
  for (let step = 1; step < levels.length; step += 1) {
    assert.ok(greenness[step]! >= greenness[step - 1]!, "lusher is never less green");
    assert.ok(lightness[step]! <= lightness[step - 1]! + 1e-9, "lusher is never paler");
  }
  assert.ok(greenness.at(-1)! > greenness[0]! + 0.1, "lush is plainly greener than grazed bare");
  assert.ok(lightness[0]! > lightness.at(-1)! * 1.3, "grazed bare is plainly paler than lush");
  const shades = new Set(levels.map((c) => c.getHexString()));
  assert.ok(shades.size >= 15, `a smooth drift, not a few bands (saw ${shades.size})`);
});

test("3.2 and 3.3 a puddle shows as water and cracked ground as pale, cell by cell, as the meadow holds them", () => {
  const meadow = createMeadow({ seed: 5 });
  meadow.puddle[10 * GROUND_CELLS + 12] = 1;
  meadow.cracked[30 * GROUND_CELLS + 4] = 1;
  const stage = buildMeadowStage();
  stage.paintGrass(meadow.grass, meadow.puddle, meadow.cracked);
  const field = stage.field.image.data as Uint8Array;
  assert.equal(field[(10 * GROUND_CELLS + 12) * 4 + 1], 255, "the puddle's cell holds water");
  assert.equal(field[(30 * GROUND_CELLS + 4) * 4 + 2], 255, "the cracked cell holds cracks");
  assert.equal(field[(20 * GROUND_CELLS + 20) * 4 + 1]! + field[(20 * GROUND_CELLS + 20) * 4 + 2]!, 0, "the rest wears its grass");

  assert.ok(PUDDLE_COLOUR.b > PUDDLE_COLOUR.g && PUDDLE_COLOUR.g > PUDDLE_COLOUR.r, "water is blue");
  const palest = grassColour(GRASS_FLOOR);
  assert.ok(CRACKED_COLOUR.r + CRACKED_COLOUR.g + CRACKED_COLOUR.b > palest.r + palest.g + palest.b, "cracked ground is paler than the driest grass");
});
