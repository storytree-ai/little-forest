import { test } from "node:test";
import assert from "node:assert/strict";

import { DirectionalLight, Mesh, Plane, Raycaster, Vector2, Vector3 } from "three";

import { DIRT_HALF } from "@little-forest/meadow/dirt";
import { createMeadow, glade, GRASS_FLOOR } from "@little-forest/meadow/meadow";
import { heightAt, POND_RADIUS } from "@little-forest/meadow/water";

import {
  buildMeadowStage,
  CELLS_ACROSS,
  CRACKED_COLOUR,
  dirtAt,
  ELEVATION_DEGREES,
  greening,
  groundBrown,
  GROUND_CELLS,
  grassColour,
  landLight,
  landLightDrawn,
  PUDDLE_COLOUR,
  RABBIT_CELLS,
  SUN_ELEVATION_DEGREES,
  waterDistanceDrawn,
} from "./meadow-stage.ts";
import { ISLAND_HALF, islandEdge, RIM_CELLS } from "./island.ts";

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

test("1.1 the app module builds a scene with the natural ground under the fixed camera: the painterly grass and its field, with no stone-sided border", () => {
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
  // Her patch is a section of a wider forest (ADR-0032 D1): no stone sides frame it as a garden.
  assert.equal("sides" in stage, false, "no stone sides");
  assert.deepEqual(stage.scene.children.filter((child) => child instanceof Mesh), [stage.ground], "the ground is the only mesh the stage draws");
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

test("ADR-0032 D1 the camera is pulled out past 18 cells across for room to play, but a rabbit still spans 40 to 50 CSS px on 1280x800, 60 of the tablet's own", () => {
  const stage = buildMeadowStage();
  assert.ok(CELLS_ACROSS > 18 && CELLS_ACROSS <= 24, `${CELLS_ACROSS} cells across`);
  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const right = new Vector3().setFromMatrixColumn(stage.camera.matrixWorld, 0).normalize();
  const tail = new Vector3(0, 0, 0).project(stage.camera);
  const nose = right.multiplyScalar(RABBIT_CELLS).project(stage.camera);
  const pixels = ((nose.x - tail.x) / 2) * 1280;
  assert.ok(pixels >= 40 && pixels <= 50, `a rabbit spans ${pixels.toFixed(1)} CSS px`);
  assert.ok(pixels * 1.5 >= 60, `${(pixels * 1.5).toFixed(0)} of the tablet's own pixels, enough for its face`);
});

test("ADR-0032 D1 on her tablet's 1280x800 the whole glade is in view, and on every screen the land runs on past every edge", () => {
  const stage = buildMeadowStage();
  const size = GROUND_CELLS;
  const half = size / 2;
  const { min, max } = glade(size);
  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const onScreen = (x: number, y: number) => {
    const at = new Vector3(x - half, 0, y - half).project(stage.camera);
    return Math.abs(at.x) <= 1 && Math.abs(at.y) <= 1;
  };
  for (const [x, y] of [[min, min], [min, max], [max, min], [max, max]] as const) assert.ok(onScreen(x, y), `the glade's corner (${x}, ${y}) is in view`);

  for (const [width, height] of SCREENS) {
    stage.resize(width, height);
    stage.camera.updateMatrixWorld();
    // Every point of the screen's edge, and a little past it, looks at grass well in from the land's rim: no edge, no
    // sand, no stone shows anywhere.
    for (let k = 0; k <= 16; k += 1) {
      const t = (k / 16) * 2 - 1;
      for (const [x, y] of [[t, -1.1], [t, 1.1], [-1.1, t], [1.1, t]] as const) {
        const hit = groundUnder(stage, x, y);
        assert.ok(islandEdge(hit.x, hit.z) < -RIM_CELLS - 1, `the screen's (${x.toFixed(2)}, ${y.toFixed(2)}) of ${width}x${height} looks at land, at ${hit.x.toFixed(1)}, ${hit.z.toFixed(1)}`);
      }
    }
  }
});

test("the land holds the glade and the forest round it, stays within the meadow's field, and its far edge is a soft, uneven line", () => {
  const half = GROUND_CELLS / 2;
  const { min, max } = glade(GROUND_CELLS);
  for (let x = min - 3; x <= max + 3; x += 0.5) for (let y = min - 3; y <= max + 3; y += 0.5) assert.ok(islandEdge(x - half, y - half) < -0.5, `(${x}, ${y}) is well inside the land`);
  assert.ok(ISLAND_HALF < half, "the field the ground is tinted by covers all of it");
  assert.equal(DIRT_HALF, ISLAND_HALF, "the dirt patches are set out over all the land");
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

test("ADR-0032 D1 the forest has natural dirt patches among its grass: several, ragged, in the glade and beyond it, a fair share of the land in sight", () => {
  const stage = buildMeadowStage();
  stage.resize(1280, 800);
  stage.camera.updateMatrixWorld();
  const half = GROUND_CELLS / 2;
  const { min, max } = glade(GROUND_CELLS);
  // The land in sight, an eighth of a cell at a time, and which of it is dirt.
  const step = 0.125;
  const columns = Math.round(GROUND_CELLS / step);
  const dirt = new Uint8Array(columns * columns);
  let [seen, bare, inGlade, gladeBare] = [0, 0, 0, 0];
  for (let row = 0; row < columns; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const [x, z] = [(column + 0.5) * step - half, (row + 0.5) * step - half];
      const value = dirtAt(x, z);
      assert.ok(value >= 0 && value <= 1);
      dirt[row * columns + column] = value > 0.5 ? 1 : 0;
      const at = new Vector3(x, 0, z).project(stage.camera);
      if (Math.abs(at.x) > 1 || Math.abs(at.y) > 1) continue;
      seen += 1;
      bare += dirt[row * columns + column]!;
      const [i, j] = [x + half, z + half];
      if (i > min && i < max && j > min && j < max) (inGlade += 1), (gladeBare += dirt[row * columns + column]!);
    }
  }
  assert.ok(bare / seen > 0.08 && bare / seen < 0.3, `${((100 * bare) / seen).toFixed(0)}% of the land in sight is dirt: patches among grass, not all one or the other`);
  assert.ok(gladeBare / inGlade > 0.03 && gladeBare / inGlade < 0.3, `the glade has dirt she can green later (${((100 * gladeBare) / inGlade).toFixed(0)}%)`);
  // Patches: count the separate pieces of dirt, each a fair size.
  const label = new Int32Array(columns * columns).fill(-1);
  const sizes: number[] = [];
  for (let start = 0; start < dirt.length; start += 1) {
    if (dirt[start] !== 1 || label[start] !== -1) continue;
    const queue = [start];
    label[start] = sizes.length;
    let count = 0;
    while (queue.length > 0) {
      const at = queue.pop()!;
      count += 1;
      const [row, column] = [Math.floor(at / columns), at % columns];
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const [r, c] = [row + dr, column + dc];
        if (r < 0 || c < 0 || r >= columns || c >= columns) continue;
        const next = r * columns + c;
        if (dirt[next] === 1 && label[next] === -1) (label[next] = sizes.length), queue.push(next);
      }
    }
    sizes.push(count * step * step);
  }
  const patches = sizes.filter((area) => area >= 0.5);
  assert.ok(patches.length >= 8, `${patches.length} patches of dirt`);
  // Ragged, not round: a patch's outline is longer than a circle's of the same area.
  const biggest = sizes.indexOf(Math.max(...sizes));
  let edge = 0;
  for (let at = 0; at < label.length; at += 1) {
    if (label[at] !== biggest) continue;
    const [row, column] = [Math.floor(at / columns), at % columns];
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) if (label[(row + dr) * columns + column + dc] !== biggest) edge += step;
  }
  assert.ok(edge > 1.15 * 2 * Math.sqrt(Math.PI * sizes[biggest]!), "a ragged outline");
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

test("ADR-0032 the ground wears its life: green where the meadow's ground is green, brown dirt where it is brown, smoothly, the dirt patches browning first", () => {
  const meadow = createMeadow({ seed: 5 });
  meadow.ground[4 * GROUND_CELLS + 9] = 0.25;
  const stage = buildMeadowStage();
  stage.paintGrass(meadow.grass, meadow.puddle, meadow.cracked, meadow.ground);
  const field = stage.field.image.data as Uint8Array;
  for (let cell = 0; cell < GROUND_CELLS * GROUND_CELLS; cell += 1) assert.ok(Math.abs(field[cell * 4 + 3]! / 255 - meadow.ground[cell]!) <= 1 / 255 + 1e-6, `cell ${cell} holds its ground`);
  stage.paintGrass(meadow.grass);
  assert.ok((stage.field.image.data as Uint8Array).every((value, k) => k % 4 !== 3 || value === 255), "given no ground, it is all green");

  // Every point of the land, an eighth of a cell at a time, and how brown it is drawn at one shade of ground.
  const half = GROUND_CELLS / 2;
  const points: [number, number][] = [];
  for (let z = -half + 0.0625; z < half; z += 0.125) for (let x = -half + 0.0625; x < half; x += 0.125) points.push([x, z]);
  const brownShare = (ground: number, among = points): number => among.filter(([x, z]) => groundBrown(ground, x, z) > 0.5).length / among.length;
  assert.equal(brownShare(1), 0, "lush green ground shows no dirt at all");
  assert.equal(brownShare(0), 1, "ground gone brown is dirt all over");
  const shares = [0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1].map((ground) => brownShare(ground));
  for (let k = 1; k < shares.length; k += 1) assert.ok(shares[k]! >= shares[k - 1]!, "the browner the ground, the more dirt shows");
  for (let k = 1; k < shares.length; k += 1) assert.ok(shares[k]! - shares[k - 1]! < 0.35, `and it spreads, not all at once (${shares.map((s) => s.toFixed(2)).join(", ")})`);
  const patches = points.filter(([x, z]) => dirtAt(x, z) > 0.9);
  const between = points.filter(([x, z]) => dirtAt(x, z) === 0);
  assert.ok(brownShare(0.5, patches) > brownShare(0.5, between) + 0.3, "the dirt patches go brown first");
  // A browning cell's dirt grows in ragged blobs, not as a square: along a line through it the brown comes and goes.
  let changes = 0;
  for (let x = -half; x < half; x += 0.125) if ((groundBrown(0.55, x, 3.1) > 0.5) !== (groundBrown(0.55, x + 0.125, 3.1) > 0.5)) changes += 1;
  assert.ok(changes > 6, `brown and green come and go along a line (${changes} changes)`);
});

test("ADR-0032 the ponds and rivers she makes are drawn from their own shapes, smoothly, an eighth of a cell at a time, not as squares of cells", () => {
  const meadow = createMeadow({ seed: 5 });
  const stage = buildMeadowStage();
  const shoreAt = (x: number, y: number): number => {
    // The meadow's (x, y) on the bare ground's texture: an eighth of a cell a texel.
    const data = stage.paths.image.data as Uint8Array;
    const side = stage.paths.image.width;
    return data[(Math.floor(y * 8) * side + Math.floor(x * 8)) * 4 + 3]!;
  };
  stage.paintWater(meadow.waters);
  assert.equal(shoreAt(10.5, 10.5), 0, "with no water, none is drawn");

  meadow.makeWater(10.5, 10.5);
  meadow.makeWater(15.5, 12.5);
  assert.equal(meadow.waters.length, 2, "a pond, and a river from it");
  stage.paintWater(meadow.waters);
  const at = (x: number, y: number) => waterDistanceDrawn(shoreAt(x, y));
  assert.ok(at(10.5, 10.5) < -1, `the pond's middle is deep in the water (${at(10.5, 10.5).toFixed(2)})`);
  for (const [x, y] of [[10.5 + POND_RADIUS, 10.5], [10.5, 10.5 - POND_RADIUS], [10.5 - POND_RADIUS * Math.SQRT1_2, 10.5 + POND_RADIUS * Math.SQRT1_2]] as const) {
    assert.ok(Math.abs(at(x, y)) < 0.15, `its edge is round, a pond's radius out every way (${at(x, y).toFixed(2)} at ${x.toFixed(2)}, ${y.toFixed(2)})`);
  }
  const river = meadow.waters[1]!;
  const mid = river.points.length / 2 - (river.points.length / 2) % 2;
  assert.ok(at(river.points[mid]!, river.points[mid + 1]!) < 0, "the river is drawn along its course");
  assert.ok(at(5, 20) > 1.9, "and the ground away from the water is dry land");
});

test("ADR-0038 D5 the land's gentle heights are drawn subtly on its ground: hollows a touch darker, slopes toward the low sun a touch lighter, so it still reads as flat", () => {
  const stage = buildMeadowStage();
  const data = stage.paths.image.data as Uint8Array;
  const side = stage.paths.image.width;
  const half = GROUND_CELLS / 2;
  // The land's light as drawn, at (x, z) in world cells: an eighth of a cell a texel.
  const drawn = (x: number, z: number): number => landLightDrawn(data[(Math.floor((z + half) * 8) * side + Math.floor((x + half) * 8)) * 4]!);
  let [low, high] = [[0, 0, Infinity], [0, 0, -Infinity]];
  let [darkest, lightest] = [Infinity, -Infinity];
  for (let z = -DIRT_HALF; z <= DIRT_HALF; z += 0.5) {
    for (let x = -DIRT_HALF; x <= DIRT_HALF; x += 0.5) {
      const height = heightAt(x, z);
      if (height < low[2]!) low = [x, z, height];
      if (height > high[2]!) high = [x, z, height];
      const light = landLight(x, z);
      [darkest, lightest] = [Math.min(darkest, light), Math.max(lightest, light)];
      assert.ok(Math.abs(drawn(x, z) - light) < 0.01, "the ground's texture holds the land's light");
    }
  }
  assert.ok(landLight(low[0]!, low[1]!) < landLight(high[0]!, high[1]!), "the lowest hollow is darker than the highest rise");
  assert.ok(darkest > 0.88 && lightest < 1.12, `subtly: never more than about a tenth darker or lighter (${darkest.toFixed(3)} to ${lightest.toFixed(3)})`);
  assert.ok(lightest - darkest > 0.06, "but enough to see the lie of the land");
});
