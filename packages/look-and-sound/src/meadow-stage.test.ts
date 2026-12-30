import { test } from "node:test";
import assert from "node:assert/strict";

import { DirectionalLight, Mesh, Plane, Raycaster, Vector2, Vector3 } from "three";

import { DIRT_HALF } from "@little-forest/meadow/dirt";
import { BROWNING, createMeadow, glade, GRASS_FLOOR } from "@little-forest/meadow/meadow";

import {
  buildMeadowStage,
  CELLS_ACROSS,
  CRACKED_COLOUR,
  CRACKS_CLOSE,
  CRACKS_GREEN_OVER,
  CRACKS_OPEN,
  DESERT_COLOUR,
  dirtAt,
  ELEVATION_DEGREES,
  grassColour,
  greening,
  SHORT_GREEN,
  GROUND_CELLS,
  GROUND_PALETTE,
  MUD_COLOUR,
  groundBrown,
  groundDrift,
  PUDDLE_COLOUR,
  RABBIT_CELLS,
  sandiness,
  sandRipple,
  SUN_ELEVATION_DEGREES,
} from "./meadow-stage.ts";
import { ISLAND_HALF, islandEdge, LAND_REACH, LAND_VERTICES, RIM_CELLS } from "./island.ts";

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
  // The ground and the standing water over it are the only meshes the stage draws. (Compared by identity:
  // a deep comparison of three.js meshes walks their whole geometry.)
  const meshes = stage.scene.children.filter((child) => child instanceof Mesh);
  assert.ok(meshes.length === 2 && [stage.ground, stage.water].every((mesh) => meshes.includes(mesh)), "the ground and the water are the only meshes the stage draws");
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

test("the grass field wears its biomass: greener when lush, a little paler when grazed, and straw only when dry, as a smooth drift rather than bands", () => {
  const meadow = createMeadow({ seed: 5 });
  assert.equal(meadow.size, GROUND_CELLS, "a ground cell for every meadow cell");
  meadow.graze(20, 30, 1);
  const stage = buildMeadowStage();
  const version = stage.field.version;
  stage.paintGrass(meadow.grass);
  assert.ok(stage.field.version > version, "the field is sent to the GPU again");

  // How far each cell's grass has greened is written into the ground's field, which the ground's shader tints the
  // painted grass by: all of it at full grass, and at the floor, where rabbits have eaten it down, still most of it, so no
  // patch of dirt shows in the middle of grass (ADR-0051 D7); but none of it at the floor of land long dried.
  assert.equal(greening(GRASS_FLOOR), SHORT_GREEN);
  assert.ok(SHORT_GREEN > 0.6 && SHORT_GREEN < 0.9, "short grass is green, and still seen to be shorter");
  assert.equal(greening(GRASS_FLOOR, 1), 0);
  assert.equal(greening(1), 1);
  assert.ok(greening(0.3) > 0.4, "a meadow still filling in is already well on its way to green");
  const field = stage.field.image.data as Uint8Array;
  for (let cell = 0; cell < GROUND_CELLS * GROUND_CELLS; cell += 1) {
    assert.ok(Math.abs(field[cell * 4]! / 255 - greening(meadow.grass[cell]!)) <= 1 / 255 + 1e-6, `cell ${cell} holds its greening`);
    assert.equal(field[cell * 4 + 1], 0, "no puddle");
    assert.equal(field[cell * 4 + 2], 0, "no cracks");
  }

  const levels = Array.from({ length: 21 }, (_, step) => GRASS_FLOOR + ((1 - GRASS_FLOOR) * step) / 20).map((biomass) => grassColour(biomass, 1));
  // Green's share of the colour, whatever its lightness; and how light it is.
  const greenness = levels.map((c) => c.g / (c.r + c.g + c.b));
  const lightness = levels.map((c) => c.r + c.g + c.b);
  for (let step = 1; step < levels.length; step += 1) {
    assert.ok(greenness[step]! >= greenness[step - 1]!, "lusher is never less green");
    assert.ok(lightness[step]! <= lightness[step - 1]! + 1e-9, "lusher is never paler");
  }
  assert.ok(greenness.at(-1)! > greenness[0]! + 0.1, "lush is plainly greener than dried bare");
  assert.ok(lightness[0]! > lightness.at(-1)! * 1.3, "dried bare is plainly paler than lush");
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
  const palest = grassColour(GRASS_FLOOR, 1);
  assert.ok(CRACKED_COLOUR.r + CRACKED_COLOUR.g + CRACKED_COLOUR.b > palest.r + palest.g + palest.b, "cracked ground is paler than the driest grass");
});

test("ADR-0045 cracks open and close over some seconds, and land she comes to, or starts over, is drawn as it stands", () => {
  const meadow = createMeadow({ seed: 5 });
  const cell = 30 * GROUND_CELLS + 4;
  const stage = buildMeadowStage();
  const paint = (seconds: number): number => {
    stage.paintGrass(meadow.grass, meadow.puddle, meadow.cracked, meadow.ground, meadow.desert, meadow.dry, seconds);
    return (stage.field.image.data as Uint8Array)[cell * 4 + 2]! / 255;
  };
  assert.equal(paint(10), 0);
  meadow.cracked[cell] = 1;
  const opening = Array.from({ length: Math.ceil(CRACKS_OPEN) + 1 }, (_, k) => paint(11 + k));
  assert.ok(opening[0]! > 0 && opening[0]! < 0.2, `it begins to crack at once, and gently (${opening[0]})`);
  for (let k = 1; k < opening.length; k += 1) assert.ok(opening[k]! >= opening[k - 1]! && opening[k]! - opening[k - 1]! < 0.2, "bit by bit");
  assert.equal(opening.at(-1), 1, "and is cracked wide");
  const now = 11 + opening.length;
  assert.equal(paint(now), 1);
  assert.equal(paint(now), 1, "painted again at the same moment, nothing moves");
  meadow.cracked[cell] = 0;
  const closing = paint(now + CRACKS_CLOSE / 2);
  assert.ok(closing > 0.3 && closing < 0.7, `mended, they draw together (${closing})`);
  assert.equal(paint(now + CRACKS_CLOSE + 0.1), 0);
  // Greened, they are gone in a moment, so the green is what is seen to spread (ADR-0046 D6).
  meadow.cracked[cell] = 1;
  assert.equal(paint(NaN), 1);
  assert.equal(paint(0), 1);
  meadow.cracked[cell] = 0;
  const was = meadow.ground[cell]!;
  meadow.ground[cell] = 1;
  assert.ok(paint(CRACKS_GREEN_OVER / 2) > 0.3 && paint(CRACKS_GREEN_OVER + 0.1) === 0, "greened, they close at once, but in no jump");
  meadow.ground[cell] = was;
  // Begun again, it is drawn as it stands.
  meadow.cracked[cell] = 1;
  assert.equal(paint(0), 1);

  // Land that comes to be drawn as she walks was cracked already.
  const forest = createMeadow({ seed: 5, size: 3 * GROUND_CELLS });
  forest.cracked.fill(1);
  const wide = buildMeadowStage();
  const at = { minX: GROUND_CELLS, minY: GROUND_CELLS, maxX: 2 * GROUND_CELLS, maxY: 2 * GROUND_CELLS };
  for (const [seconds, east] of [[1, 0], [1.1, 5]] as const) {
    wide.over({ size: forest.size, live: { ...at, minX: at.minX + east, maxX: at.maxX + east } });
    wide.paintGrass(forest.grass, forest.puddle, forest.cracked, forest.ground, forest.desert, forest.dry, seconds);
    assert.ok((wide.field.image.data as Uint8Array).every((value, k) => k % 4 !== 2 || value === 255), "cracked wide at once");
  }
});

test("ADR-0043 D4 grass on ground gone dry is drawn paler toward straw, as far as it has dried", () => {
  const meadow = createMeadow({ seed: 5 });
  meadow.grass.fill(0.8);
  meadow.dry[30 * GROUND_CELLS + 4] = 0.3;
  meadow.dry[30 * GROUND_CELLS + 5] = 1;
  const stage = buildMeadowStage();
  stage.paintGrass(meadow.grass, meadow.puddle, meadow.cracked, meadow.ground, meadow.desert, meadow.dry);
  const field = stage.field.image.data as Uint8Array;
  const [moist, some, dry] = [3, 4, 5].map((x) => field[(30 * GROUND_CELLS + x) * 4]! / 255) as [number, number, number];
  assert.ok(Math.abs(moist - greening(0.8)) < 0.01, "moist, as green as its grass");
  assert.ok(some < moist - 0.1 && dry < some - 0.2 && dry > 0.2, `paler and paler, and not yet dead (${moist.toFixed(2)}, ${some.toFixed(2)}, ${dry.toFixed(2)})`);
});

test("3.5 a desert shows as warm sand, cell by cell, coming in over the ground in ragged blobs, nothing like its dirt", () => {
  const meadow = createMeadow({ seed: 5 });
  meadow.desert[30 * GROUND_CELLS + 4] = 1;
  meadow.desert[30 * GROUND_CELLS + 5] = 0.4;
  const stage = buildMeadowStage();
  const version = stage.desert.version;
  stage.paintGrass(meadow.grass, meadow.puddle, meadow.cracked, meadow.ground, meadow.desert);
  assert.ok(stage.desert.version > version, "sent to the GPU");
  const sand = stage.desert.image.data as Uint8Array;
  assert.deepEqual([4, 5, 6].map((x) => sand[30 * GROUND_CELLS + x]), [255, 102, 0]);
  stage.paintGrass(meadow.grass);
  assert.ok(sand.every((value) => value === 0), "given none, no sand");

  const half = GROUND_CELLS / 2;
  const share = (desert: number): number => {
    let [sandy, points] = [0, 0];
    for (let z = -half; z < half; z += 0.25) for (let x = -half; x < half; x += 0.25) [sandy, points] = [sandy + (sandiness(desert, groundDrift(x, z)) > 0.5 ? 1 : 0), points + 1];
    return sandy / points;
  };
  const shares = [0, 0.25, 0.5, 0.75, 1].map(share);
  assert.equal(shares[0], 0);
  assert.equal(shares[4], 1);
  for (let k = 1; k < shares.length; k += 1) assert.ok(shares[k]! > shares[k - 1]! && shares[k]! - shares[k - 1]! < 0.7, `it comes in bit by bit (${shares.map((s) => s.toFixed(2)).join(", ")})`);

  const dirt = GROUND_PALETTE.dirt;
  assert.ok(DESERT_COLOUR.r - DESERT_COLOUR.b > 2 * (dirt.r - dirt.b) && DESERT_COLOUR.r > dirt.r * 1.5, "far yellower and brighter than bare dirt");
});

test("3.5 ADR-0051 D10 rain-darkened desert is drawn as soft brown mud, cell by cell, before the green", () => {
  const luma = ({ r, g, b }: { r: number; g: number; b: number }): number => 0.2126 * r + 0.7152 * g + 0.0722 * b;
  assert.ok(luma(MUD_COLOUR) < luma(GROUND_PALETTE.dirt) * 0.8, "wet earth is plainly darker than dry dirt");
  assert.ok(luma(MUD_COLOUR) < luma(GROUND_PALETTE.desert) * 0.65, "and darker still than sand");
  assert.ok(MUD_COLOUR.r > MUD_COLOUR.g && MUD_COLOUR.g > MUD_COLOUR.b, "a soft warm brown, not black or swamp green");

  const meadow = createMeadow({ seed: 5 });
  const cell = 30 * GROUND_CELLS + 4;
  meadow.wetEarth[cell] = 1;
  meadow.wetEarth[cell + 1] = 0.4;
  const stage = buildMeadowStage();
  const version = stage.wetEarth.version;
  stage.paintGrass(meadow.grass, meadow.puddle, meadow.cracked, meadow.ground, meadow.desert, meadow.dry, undefined, meadow.wetEarth);
  const mud = stage.wetEarth.image.data as Uint8Array;
  assert.ok(stage.wetEarth.version > version, "sent to the GPU");
  assert.deepEqual([cell, cell + 1, cell + 2].map((at) => mud[at]), [255, 102, 0]);
  stage.paintGrass(meadow.grass);
  assert.ok(mud.every((value) => value === 0), "with no recovering ground there is no mud");
});

test("ADR-0051 D8 the desert's sand is soft: its ripples are faint swells that fade in and out, and it comes in with no hard edge", () => {
  const along = Array.from({ length: 4000 }, (_, k) => sandRipple(k * 0.01, k * 0.013));
  assert.ok(Math.max(...along) - Math.min(...along) < 0.16, "no plain stripes");
  assert.ok(Math.max(...along) - Math.min(...along) > 0.05, "but sand still, not flat paint");
  for (let k = 1; k < along.length; k += 1) assert.ok(Math.abs(along[k]! - along[k - 1]!) < 0.01, "no hard line");
  let steepest = 0;
  for (let drift = 0; drift < BROWNING; drift += BROWNING / 100) steepest = Math.max(steepest, Math.abs(sandiness(0.5, drift + BROWNING / 100) - sandiness(0.5, drift)));
  assert.ok(steepest < 0.08, `the sand's edge is soft (${steepest.toFixed(3)})`);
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

test("ADR-0040 D1 the land is drawn at its own heights: lowered ground as a wide hollow that keeps its grass, not bare dug earth, and a raise as a hill", () => {
  const meadow = createMeadow({ seed: 5 });
  const stage = buildMeadowStage();
  const half = GROUND_CELLS / 2;
  const side = Math.round(2 * LAND_REACH * LAND_VERTICES) + 1;
  const vertexAt = (x: number, y: number): number => Math.round((y - half + LAND_REACH) * LAND_VERTICES) * side + Math.round((x - half + LAND_REACH) * LAND_VERTICES);
  const position = () => stage.ground.geometry.getAttribute("position");
  stage.shapeLand(meadow);
  for (const [x, y] of [[26, 21], [30, 18], [24, 24]] as const) {
    assert.ok(Math.abs(position().getY(vertexAt(x, y)) - meadow.heightAt(x, y)) < 1e-4, `the ground stands at the land's height at ${x}, ${y}`);
  }
  // A new forest opens on other heights, and the ground is drawn on them.
  const other = createMeadow({ seed: 6 });
  stage.shapeLand(other);
  assert.ok(Math.abs(position().getY(vertexAt(30, 18)) - other.heightAt(30, 18)) < 1e-4);
  assert.notEqual(other.heightAt(30, 18).toFixed(3), meadow.heightAt(30, 18).toFixed(3), "two forests, two lands");

  const [hx, hy] = [27.5, 21.5];
  const [kx, ky] = [21.5, 27.5];
  const before = { hollow: meadow.heightAt(hx, hy), hill: meadow.heightAt(kx, ky) };
  for (let tap = 0; tap < 3; tap += 1) assert.ok(meadow.lower(hx, hy), "she lowers");
  for (let tap = 0; tap < 3; tap += 1) assert.ok(meadow.raise(kx, ky), "she raises");
  stage.shapeLand(meadow);
  const floor = position().getY(vertexAt(hx, hy));
  assert.ok(floor < before.hollow - 0.4, `the hollow's floor is well down (${(before.hollow - floor).toFixed(2)} cells)`);
  for (const [dx, dy] of [[2, 0], [0, 2], [-2, 0], [0, -2]] as const) {
    assert.ok(position().getY(vertexAt(hx + dx, hy + dy)) > floor + 0.3, "the ground round it stands above its floor, so it has sides");
  }
  for (const mark of ["dug", "hollow"]) assert.equal(stage.ground.geometry.hasAttribute(mark), false, "nothing marks it as dug, so its ground is drawn as any other");
  const top = position().getY(vertexAt(kx, ky));
  assert.ok(top > before.hill + 0.4, `the raise stands as a hill (${(top - before.hill).toFixed(2)} cells up)`);
  for (const [dx, dy] of [[3, 0], [0, 3], [-3, 0], [0, -3]] as const) assert.ok(position().getY(vertexAt(kx + dx, ky + dy)) < top - 0.3, "falling away all round");
});

test("ADR-0039 the standing water lies in its own sheet at the water's surface where the land holds it open, and under the ground where it is dry", () => {
  const meadow = createMeadow({ seed: 5 });
  const stage = buildMeadowStage();
  const [hx, hy] = [27.5, 21.5];
  for (let tap = 0; tap < 3; tap += 1) meadow.lower(hx, hy);
  meadow.rain(hx, hy);
  for (let tick = 0; tick < 40; tick += 1) meadow.tick();
  const cell = Math.floor(hy) * GROUND_CELLS + Math.floor(hx);
  assert.equal(meadow.open[cell], 1, "rain poured in her hole stands in it");
  stage.shapeLand(meadow);
  stage.paintWater(meadow);
  const sheet = stage.water.geometry.getAttribute("position");
  assert.ok(Math.abs(sheet.getY(cell) - (meadow.height[cell]! + meadow.depth[cell]!)) < 1e-5, "the sheet stands at the water's surface");
  assert.ok(sheet.getY(cell) > meadow.height[cell]!, "over the hole's floor");
  const dry = 10 * GROUND_CELLS + 34;
  assert.equal(meadow.open[dry], 0);
  assert.ok(sheet.getY(dry) < meadow.height[dry]!, "and sunk under the dry ground");
});

test("ADR-0046 D2 water that is wearing the land away is drawn as brown as it is muddy, and clear water blue", () => {
  const meadow = createMeadow({ seed: 7 });
  const { size } = meadow;
  const stage = buildMeadowStage();
  const [clear, muddy] = [20 * size + 20, 20 * size + 30];
  for (const cell of [clear, muddy]) [meadow.open[cell], meadow.depth[cell]] = [1, 0.3];
  meadow.mud[muddy] = 1;
  stage.paintWater(meadow);
  const colours = stage.water.geometry.getAttribute("color");
  assert.ok(colours.getZ(clear) > 1.5 * colours.getX(clear), "clear water is blue");
  assert.ok(colours.getX(muddy) > 1.2 * colours.getZ(muddy), "and muddy water brown");
});
