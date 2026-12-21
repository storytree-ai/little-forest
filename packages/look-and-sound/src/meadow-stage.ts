/// <reference types="vite/client" />
import {
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Float32BufferAttribute,
  HemisphereLight,
  LinearFilter,
  LinearMipmapNearestFilter,
  Mesh,
  MeshLambertMaterial,
  MeshToonMaterial,
  NearestFilter,
  OrthographicCamera,
  RedFormat,
  RepeatWrapping,
  RGBAFormat,
  Scene,
  SRGBColorSpace,
  type Texture,
  TextureLoader,
  Vector3,
} from "three";

import { dirtAt } from "@little-forest/meadow/dirt";
export { dirtAt };
import { BROWNING, GRASS_FLOOR } from "@little-forest/meadow/meadow";
import { landAt, LAND_STEP, STREAM_SURFACE } from "@little-forest/meadow/terrain";
import { nearestOnCourse, OPEN_ABOVE, waterDistance, type WaterBody } from "@little-forest/meadow/water";

import { islandTopGeometry, LAND_REACH, LAND_VERTICES } from "./island.ts";

// storytree 0.2's forest camera: orthographic, looking down at a fixed 50 degrees from a fixed side. She never turns,
// pans or zooms it.
export const ELEVATION_DEGREES = 50;
export const AZIMUTH_DEGREES = 45;

// How many meadow cells the wider side of the screen shows (ADR-0030 D4; ADR-0033 D1 set 18, ADR-0032 D1 pulls it out
// further). 22 shows her patch as a section of a wider forest with room for one spirit to keep it: on her tablet's
// 1280x800 the whole glade and about four cells of forest beyond the glade's side corners
// are in view, half as much land again as at 18. A rabbit (RABBIT_CELLS long) still spans about 44 CSS px there, 65 of
// the tablet's own pixels: its eyes, ears and nose still read.
export const CELLS_ACROSS = 22;
export const RABBIT_CELLS = 0.75;

// The meadow's cells: the grass the simulation grows, under the land (island.ts), which stands inside them.
export const GROUND_CELLS = 48;

// How far either way of the sun's view its shadows are drawn, in cells: past the land the camera shows.
const SHADOW_REACH = 18;

// The sun: low, from her upper left, so everything casts a long, soft shadow to her right, as in Mick's pictures.
export const SUN_ELEVATION_DEGREES = 36;
const SUN_FROM = new Vector3(-1, 0, 0.42).normalize();

// The ground's painted grass (the art factory's flattened ground, ADR-0031) tiles every this many cells.
const TILE_CELLS = 6;
// How much of the paint's own strokes show: Mick's pictures' grass is brushed, but softly.
const STROKES = 0.7;
// Its average colour and lightness, in linear light, measured off the picture: what the tints are set against.
const PAINT_MEAN = new Color().setRGB(0.2083, 0.3261, 0.1346);
const PAINT_LUMA = 0.2872;

// How the grass greens with its lushness: quickly at first, so a meadow still filling in reads green-olive and only grass
// grazed or dried nearly bare reads as straw.
const LUSH_CURVE = 2.5;

// The ground's colours, from Mick's two pictures: grass grazed or dried to straw, bare dirt, the pale sand at the
// island's rim, water standing in a puddle and ground baked and cracked by drought. The art factory's palette holds the
// same (palette.json's "meadow"), kept equal by a test.
export const GROUND_PALETTE = {
  straw: new Color("#cfc48c"),
  dirt: new Color("#a89683"),
  sand: new Color("#d3cbb0"),
  water: new Color("#5fa3d9"),
  baked: new Color("#efe3b8"),
} as const;
// Bare ground, in the dirt patches: the worn dirt warmed a little toward the kit's bark (palette.json's
// kit-bark), so it reads as brown earth beside the grass.
const BARE_COLOUR = GROUND_PALETTE.dirt.clone().lerp(new Color("#7b4a37"), 0.3);
export const PUDDLE_COLOUR = GROUND_PALETTE.water;
export const CRACKED_COLOUR = GROUND_PALETTE.baked;
// The water deepens from the palette's water in the shallows to this where it stands deep, the blue of the water
// control's picture, in flat bands: pale at its shallow edge, the palette's water, then deep.
const DEEP_WATER = new Color("#3f86c4");
const SHALLOW_WATER = GROUND_PALETTE.water.clone().lerp(new Color("#ffffff"), 0.35);
const WATER_BANDS = [0.08, 0.25] as const;
// Beyond the land, never seen under the fixed camera: a pale, quiet haze.
export const BACKDROP = new Color("#e4ebe1");

export interface GroundPictures {
  readonly colour: Texture;
  readonly normal: Texture;
}

// The land as the stage draws it (the meadow holds all of it): its heights as she has shaped them and as the forest
// opened, the stream's bed, the water's depth over each cell and which cells stand under open water.
export interface Land {
  readonly size: number;
  readonly height: ArrayLike<number>;
  readonly natural: ArrayLike<number>;
  readonly bed: ArrayLike<number>;
  readonly depth: ArrayLike<number>;
  readonly open: ArrayLike<number>;
}

export interface MeadowStage {
  readonly scene: Scene;
  readonly camera: OrthographicCamera;
  readonly ground: Mesh;
  // The standing water, one sheet over the land; and the stream, a thin ribbon along its course.
  readonly water: Mesh;
  readonly stream: Mesh;
  // The meadow's state as the ground's shader reads it, a texel a cell: red how far its grass has greened (greening),
  // green a puddle, blue cracked ground, alpha how green its ground is (ADR-0032: brown dirt 0 to lush green 1).
  readonly field: DataTexture;
  // The bare ground as the shader reads it, an eighth of a cell a texel (bareGround), its alpha how far each texel lies
  // from the stream's edge (waterDistanceDrawn).
  readonly paths: DataTexture;
  // The light ramp the game's toon-shaded live things wear.
  readonly ramp: Texture;
  resize(width: number, height: number): void;
  // Paints each ground cell by its grass biomass, row by row (cell = j * GROUND_CELLS + i), as the meadow holds it,
  // and as water where it holds a puddle, as baked earth where its ground is cracked, as brown dirt as far as its ground
  // has browned (all green, given no ground).
  paintGrass(grass: ArrayLike<number>, puddle?: ArrayLike<number>, cracked?: ArrayLike<number>, ground?: ArrayLike<number>): void;
  // Shapes the ground to the land's heights: its hollows and hills, her holes with their earthy sides and floor.
  shapeLand(land: Land): void;
  // Lays the standing water over the land, from how deep it stands on each cell.
  paintWater(land: Land): void;
  // Draws the stream, a thin ribbon along its course with a thin muddy bank either side (none, given none).
  showStream(stream: WaterBody | undefined): void;
  // Moves the stream's ripples on to this moment, in seconds, so she sees which way it runs.
  flow(seconds: number): void;
}

// How lush a cell's grass is, 0 grazed bare to 1 full.
function lushness(biomass: number): number {
  return Math.min(1, Math.max(0, (biomass - GRASS_FLOOR) / (1 - GRASS_FLOOR)));
}

// How far the grass has greened from straw at that lushness, 0 to 1: what the ground's field holds for its shader.
export function greening(biomass: number): number {
  return 1 - (1 - lushness(biomass)) ** LUSH_CURVE;
}

// The colour a cell of grass wears on average (the painted grass's own strokes and drift play over it): the paint as
// it is when lush, drying through olive to pale straw as it is grazed or dries. The shader's own sum, in JS.
export function grassColour(biomass: number): Color {
  return GROUND_PALETTE.straw.clone().lerp(PAINT_MEAN, greening(biomass));
}

// The pictures the ground is painted with, fetched by Vite from the art factory's flattened ground.
export async function groundPictures(): Promise<GroundPictures> {
  const urls = import.meta.glob<string>("../art/flattened/ground-*.webp", { eager: true, query: "?url", import: "default" });
  const loader = new TextureLoader();
  const [colour, normal] = await Promise.all(["colour", "normal"].map((name) => loader.loadAsync(urls[`../art/flattened/ground-${name}.webp`]!)));
  return { colour: colour!, normal: normal! };
}

// A one-texel stand-in, where no pictures are loaded (the tests, in Node).
function plain(r: number, g: number, b: number): Texture {
  const texture = new DataTexture(new Uint8Array([r, g, b, 255]), 1, 1, RGBAFormat);
  texture.needsUpdate = true;
  return texture;
}

export function buildMeadowStage(pictures?: GroundPictures): MeadowStage {
  const scene = new Scene();
  scene.background = BACKDROP.clone();

  const field = new DataTexture(new Uint8Array(GROUND_CELLS * GROUND_CELLS * 4), GROUND_CELLS, GROUND_CELLS, RGBAFormat);
  field.magFilter = LinearFilter;
  field.minFilter = LinearFilter;
  field.needsUpdate = true;
  const colour = pictures?.colour ?? plain(118, 156, 102);
  const normal = pictures?.normal ?? plain(128, 255, 128);
  for (const texture of [colour, normal]) {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.minFilter = LinearMipmapNearestFilter;
    texture.needsUpdate = true;
  }
  colour.colorSpace = SRGBColorSpace;

  const paths = bareGround();
  const ground = new Mesh(islandTopGeometry(), groundMaterial(colour, normal, field, paths));
  // The land's own shape casts shadows too: a hole's near lip shades its floor, a hill shades the ground behind it.
  ground.receiveShadow = ground.castShadow = true;
  scene.add(ground);
  const water = new Mesh(waterSheet(), new MeshLambertMaterial({ vertexColors: true }));
  water.receiveShadow = true;
  scene.add(water);
  const ribbon = streamMaterial();
  const stream = new Mesh(new BufferGeometry(), ribbon);
  stream.receiveShadow = true;
  scene.add(stream);
  // How far each of the ground's vertices lies from the stream's course, for the groove its ribbon lies in.
  let fromCourse: Float32Array | undefined;

  scene.add(new HemisphereLight("#fff8e7", "#5b7f3a", 1.6));
  const sun = new DirectionalLight("#fffbe8", 1.8);
  sun.position.copy(towardSun()).multiplyScalar(30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 3;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  // Over all the land in sight, at any screen shape.
  Object.assign(sun.shadow.camera, { left: -SHADOW_REACH, right: SHADOW_REACH, top: SHADOW_REACH, bottom: -SHADOW_REACH, near: 1, far: 70 });
  sun.shadow.camera.updateProjectionMatrix();
  // The flattened pieces' own shapes cast their shadows from layer 1, which the camera never draws (flattened.ts).
  sun.shadow.camera.layers.enable(1);
  scene.add(sun);

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  camera.position.copy(towardCamera().multiplyScalar(60));
  camera.lookAt(0, 0, 0);

  function resize(width: number, height: number): void {
    const aspect = width / height;
    const half = CELLS_ACROSS / 2;
    const [halfWidth, halfHeight] = aspect >= 1 ? [half, half / aspect] : [half * aspect, half];
    camera.left = -halfWidth;
    camera.right = halfWidth;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
  }
  resize(1280, 800);

  function paintGrass(grass: ArrayLike<number>, puddle?: ArrayLike<number>, cracked?: ArrayLike<number>, ground?: ArrayLike<number>): void {
    if (grass.length !== GROUND_CELLS * GROUND_CELLS) throw new RangeError(`the meadow has ${grass.length} cells, the ground ${GROUND_CELLS ** 2}`);
    const data = field.image.data as Uint8Array;
    for (let cell = 0; cell < grass.length; cell += 1) {
      data[cell * 4] = Math.round(greening(grass[cell]!) * 255);
      data[cell * 4 + 1] = puddle?.[cell] === 1 ? 255 : 0;
      data[cell * 4 + 2] = cracked?.[cell] === 1 ? 255 : 0;
      data[cell * 4 + 3] = ground === undefined ? 255 : Math.round(Math.min(1, Math.max(0, ground[cell]!)) * 255);
    }
    field.needsUpdate = true;
  }

  // The land's heights as drawn: the meadow's, but the stream's bed raised to just over its water, so the valley's floor
  // never shows through the ribbon; the ribbon lies in a groove of its own instead.
  const drawn = new Float32Array(GROUND_CELLS * GROUND_CELLS);
  function shapeLand(land: Land): void {
    drawn.set(land.height);
    for (let cell = 0; cell < drawn.length; cell += 1) if (land.bed[cell] === 1) drawn[cell] = Math.max(drawn[cell]!, STREAM_SURFACE + BANK_LIFT);
    const geometry = ground.geometry;
    const position = geometry.getAttribute("position") as Float32BufferAttribute;
    const facing = geometry.getAttribute("normal") as Float32BufferAttribute;
    const dug = geometry.getAttribute("dug") as Float32BufferAttribute;
    const hollow = geometry.getAttribute("hollow") as Float32BufferAttribute;
    const side = Math.round(2 * LAND_REACH * LAND_VERTICES) + 1;
    const half = GROUND_CELLS / 2;
    for (let vertex = 0; vertex < position.count; vertex += 1) {
      const [x, z] = [position.getX(vertex) + half, position.getZ(vertex) + half];
      let y = landAt(drawn, GROUND_CELLS, x, z);
      const off = fromCourse?.[vertex] ?? Infinity;
      if (off < GROOVE_REACH) y = Math.min(y, STREAM_SURFACE - GROOVE_DEPTH + GROOVE_SLOPE * Math.max(0, off));
      position.setY(vertex, y);
      dug.setX(vertex, Math.min(1, Math.max(0, (landAt(land.natural, GROUND_CELLS, x, z) - landAt(land.height, GROUND_CELLS, x, z)) / LAND_STEP)));
    }
    // Each vertex faces up the slope's way, and lies in a hollow by how far below the four round it it stands.
    const step = 1 / LAND_VERTICES;
    for (let j = 0; j < side; j += 1) {
      for (let i = 0; i < side; i += 1) {
        const vertex = j * side + i;
        const at = (a: number, b: number): number => position.getY(Math.min(side - 1, Math.max(0, b)) * side + Math.min(side - 1, Math.max(0, a)));
        const [dx, dz] = [(at(i + 1, j) - at(i - 1, j)) / (2 * step), (at(i, j + 1) - at(i, j - 1)) / (2 * step)];
        const length = Math.hypot(dx, 1, dz);
        facing.setXYZ(vertex, -dx / length, 1 / length, -dz / length);
        const below = (at(i + 1, j) + at(i - 1, j) + at(i, j + 1) + at(i, j - 1)) / 4 - at(i, j);
        hollow.setX(vertex, Math.min(1, Math.max(0, below * HOLLOW_DARK)));
      }
    }
    for (const attribute of [position, facing, dug, hollow]) attribute.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  // The sheet: each cell's middle at the water's surface where it stands open (and where the stream overfills its bed),
  // else sunk under the ground, so the shore is where the sheet meets the ground, rounded between the cells' middles.
  function paintWater(land: Land): void {
    const geometry = water.geometry;
    const position = geometry.getAttribute("position") as Float32BufferAttribute;
    const colours = geometry.getAttribute("color") as Float32BufferAttribute;
    for (let cell = 0; cell < GROUND_CELLS * GROUND_CELLS; cell += 1) {
      const deep = land.depth[cell]!;
      const surface = land.height[cell]! + deep;
      const shown = land.bed[cell] === 1 ? surface > STREAM_SURFACE + OPEN_ABOVE : land.open[cell] === 1;
      position.setY(cell, shown ? surface : Math.min(land.height[cell]!, drawn[cell]!) - SHEET_SUNK);
      const colour = deep < WATER_BANDS[0] ? SHALLOW_WATER : deep < WATER_BANDS[1] ? GROUND_PALETTE.water : DEEP_WATER;
      colours.setXYZ(cell, colour.r, colour.g, colour.b);
    }
    position.needsUpdate = colours.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  function showStream(course: WaterBody | undefined): void {
    stream.geometry.dispose();
    stream.geometry = course === undefined ? new BufferGeometry() : ribbonGeometry(course);
    const half = GROUND_CELLS / 2;
    const position = ground.geometry.getAttribute("position") as Float32BufferAttribute;
    fromCourse = course === undefined ? undefined : Float32Array.from({ length: position.count }, (_, vertex) => {
      const [x, z] = [position.getX(vertex) + half, position.getZ(vertex) + half];
      return waterDistance([course], x, z);
    });
    const data = paths.image.data as Uint8Array;
    const side = paths.image.width;
    for (let texel = 0; texel < side * side; texel += 1) {
      const [x, y] = [((texel % side) + 0.5) / PATH_TEXELS, (Math.floor(texel / side) + 0.5) / PATH_TEXELS];
      data[texel * 4 + 3] = course === undefined ? 0 : Math.round(waterShade(nearestOnCourse(course, x, y).distance - course.radius) * 255);
    }
    paths.needsUpdate = true;
  }

  return {
    scene,
    camera,
    ground,
    water,
    stream,
    field,
    paths,
    ramp: bands(),
    resize,
    paintGrass,
    shapeLand,
    paintWater,
    showStream,
    flow(seconds) {
      ribbon.userData.flowing.value = seconds;
    },
  };
}

// The direction toward the sun.
export function towardSun(): Vector3 {
  const elevation = (SUN_ELEVATION_DEGREES * Math.PI) / 180;
  return SUN_FROM.clone().multiplyScalar(Math.cos(elevation)).setY(Math.sin(elevation));
}

// Where the sun lays the shadow of a point this high over (x, z): along the ground away from the sun, in cells.
export function shadowOnGround(x: number, z: number, height: number): [number, number] {
  const elevation = (SUN_ELEVATION_DEGREES * Math.PI) / 180;
  const reach = height / Math.tan(elevation);
  return [x - SUN_FROM.x * reach, z - SUN_FROM.z * reach];
}

// The direction from what the camera looks at toward it.
export function towardCamera(): Vector3 {
  const elevation = (ELEVATION_DEGREES * Math.PI) / 180;
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  return new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth));
}

// The flat, banded look the game's own live things wear: vertex colours under a toon ramp.
export function bandedMaterial(): MeshToonMaterial {
  return new MeshToonMaterial({ vertexColors: true, gradientMap: bands() });
}

// A three-step light ramp for the toon material, so light falls in bands rather than a smooth gradient.
function bands(): DataTexture {
  const ramp = new DataTexture(new Uint8Array([150, 210, 255]), 3, 1, RedFormat);
  ramp.minFilter = NearestFilter;
  ramp.magFilter = NearestFilter;
  ramp.needsUpdate = true;
  return ramp;
}

// How bare the ground is at a point, 0 to 1, in a fresh forest: its dirt patches. No path is worn into it: the animals
// come in from anywhere along the forest's edge (ADR-0036 D1).
export function bareAt(x: number, z: number): number {
  return dirtAt(x, z);
}

// The living ground (ADR-0032). A dirt patch shows as long as its ground is not greened: brownish ground (as the meadow
// starts its dirt patches) shows the patch's own ragged shape, and green ground past PATCH_GREEN hides it. Ground
// browning further, below the meadow's BROWNING (where its grass begins to die), goes dirt over the grass by a soft, uneven drift, the drift's highest spots first,
// so brown spreads in ragged blobs; and greened again, the brown draws back the same way.
export const PATCH_GREEN = 0.95;
const DRIFT_LOW = 0.05;
// Where browning ground goes dirt first: its drift, 0 to BROWNING, in world cells.
export function groundDrift(x: number, z: number): number {
  const wave = 0.5 + 0.22 * Math.sin(x * 1.13 + z * 0.71 + 0.3) + 0.16 * Math.sin(z * 1.91 - x * 0.83 + 1.7) + 0.12 * Math.sin(x * 2.9 - z * 2.3 + 0.4);
  return DRIFT_LOW + (BROWNING - DRIFT_LOW) * wave;
}
// How brown a point is drawn, 0 to 1, where its ground stands at this shade, given how much it is dirt patch and its
// drift: none on lush green ground, all of it once the ground is brown, soft edges between. The shader's own sum, in JS.
const BROWN_EDGE = 0.1;
export function brownness(ground: number, dirt: number, drift: number): number {
  const patch = smooth((dirt - 0.15) / 0.7) * smooth((PATCH_GREEN - ground) / (PATCH_GREEN - BROWNING - 0.05));
  return Math.max(patch, smooth((drift - ground) / BROWN_EDGE));
}
export function groundBrown(ground: number, x: number, z: number): number {
  return brownness(ground, dirtAt(x, z), groundDrift(x, z));
}
function smooth(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

// How far from the stream the ground's texture tells, in cells either way of its edge; and how a distance is held there,
// 0 to 1 (0 at the reach and beyond, 1/2 at the edge, more inside), and read back. Linearly filtered at eight texels a
// cell and cut in the shader, the bank's edges come out crisp (Valve's distance fields, Green 2007).
const WATER_DRAWN_REACH = 2;
function waterShade(distance: number): number {
  return Math.min(1, Math.max(0, 0.5 - distance / (2 * WATER_DRAWN_REACH)));
}
export function waterDistanceDrawn(shade: number): number {
  return (0.5 - shade / 255) * 2 * WATER_DRAWN_REACH;
}

// The stream's banks (Mick, voice.note_e51dcd4b2fd0: "too wide ... and blotchy"; research_d7bf9e6fe83a (d)): a band of
// wet mud BANK_WIDTH wide either side of the ribbon and a thin darker line BANK_LINE wide at the water's edge, each edge
// a pixel, then grass: no green halo, no broken-up edge.
export const BANK_WIDTH = 0.15;
const BANK_LINE = 0.04;
// The ribbon lies in a groove of its own: the ground under it GROOVE_DEPTH below its water, rising GROOVE_SLOPE a cell
// from its edge, out to GROOVE_REACH from its course; the valley's floor round it is drawn BANK_LIFT over the water.
const GROOVE_DEPTH = 0.05;
const GROOVE_SLOPE = 0.25;
const GROOVE_REACH = 0.8;
const BANK_LIFT = 0.02;
// How dark a hollow goes (research (a)): by this much for each cell its ground lies below the four round it.
const HOLLOW_DARK = 6;
// How much lighter or darker a slope is drawn for each step its facing turns to or from the sun (the cosine's change
// from flat ground's).
const HILLSHADE = 1.6;
// Where the water stands no deeper than a cell's open-water line, the sheet sinks this far under the ground.
const SHEET_SUNK = 0.15;
// The stream's ripples: this many to a cell along it, moving along its course this fast, in cells a second.
const RIPPLES = 1.4;
const RIPPLE_SPEED = 0.5;

// The bare ground as the ground's shader reads it, a texel every eighth of a cell over the meadow: green the dirt
// patches, blue the drift browning ground goes dirt by, alpha the stream (showStream).
const PATH_TEXELS = 8;
function bareGround(): DataTexture {
  const side = GROUND_CELLS * PATH_TEXELS;
  const half = GROUND_CELLS / 2;
  const data = new Uint8Array(side * side * 4);
  for (let row = 0; row < side; row += 1) {
    for (let column = 0; column < side; column += 1) {
      const [x, z] = [(column + 0.5) / PATH_TEXELS - half, (row + 0.5) / PATH_TEXELS - half];
      const texel = (row * side + column) * 4;
      data[texel + 1] = Math.round(dirtAt(x, z) * 255);
      data[texel + 2] = Math.round(groundDrift(x, z) * 255);
    }
  }
  const texture = new DataTexture(data, side, side, RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// The water's sheet: a vertex at each cell's middle, two triangles to each square between four, each vertex coloured
// by how deep the water stands there.
function waterSheet(): BufferGeometry {
  const half = GROUND_CELLS / 2;
  const positions: number[] = [];
  for (let j = 0; j < GROUND_CELLS; j += 1) for (let i = 0; i < GROUND_CELLS; i += 1) positions.push(i + 0.5 - half, -SHEET_SUNK, j + 0.5 - half);
  const index: number[] = [];
  for (let j = 0; j + 1 < GROUND_CELLS; j += 1) {
    for (let i = 0; i + 1 < GROUND_CELLS; i += 1) {
      const [a, b, c, d] = [j * GROUND_CELLS + i, (j + 1) * GROUND_CELLS + i, j * GROUND_CELLS + i + 1, (j + 1) * GROUND_CELLS + i + 1];
      index.push(a, b, c, c, b, d);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(positions.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute("color", new Float32BufferAttribute(new Float32Array(positions.length), 3));
  geometry.setIndex(index);
  return geometry;
}

// The stream's ribbon (research (d): a spline ribbon in a carved channel, as Unreal's water and Godot's Waterways draw
// rivers): two vertices across its course at each of its points, its radius either side, at its water's surface; each
// carrying how far along the course it is and which side (uv).
function ribbonGeometry(course: WaterBody): BufferGeometry {
  const half = GROUND_CELLS / 2;
  const { points, radius } = course;
  const count = points.length / 2;
  const positions: number[] = [];
  const uv: number[] = [];
  let along = 0;
  for (let k = 0; k < count; k += 1) {
    const [x, y] = [points[2 * k]!, points[2 * k + 1]!];
    const [before, after] = [Math.max(0, k - 1), Math.min(count - 1, k + 1)];
    const [tx, ty] = [points[2 * after]! - points[2 * before]!, points[2 * after + 1]! - points[2 * before + 1]!];
    const length = Math.hypot(tx, ty) || 1;
    const [nx, ny] = [-ty / length, tx / length];
    if (k > 0) along += Math.hypot(x - points[2 * k - 2]!, y - points[2 * k - 1]!);
    positions.push(x + nx * radius - half, STREAM_SURFACE, y + ny * radius - half, x - nx * radius - half, STREAM_SURFACE, y - ny * radius - half);
    uv.push(along, 0, along, 1);
  }
  const index: number[] = [];
  for (let k = 0; k + 1 < count; k += 1) {
    const [a, b, c, d] = [2 * k, 2 * k + 1, 2 * k + 2, 2 * k + 3];
    // Wound so each faces up whichever way the course turns.
    const cross = (positions[3 * c]! - positions[3 * a]!) * (positions[3 * b + 2]! - positions[3 * a + 2]!) - (positions[3 * c + 2]! - positions[3 * a + 2]!) * (positions[3 * b]! - positions[3 * a]!);
    index.push(...(cross > 0 ? [a, b, c, c, b, d] : [a, c, b, c, d, b]));
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(positions.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

// The stream's water, toon-flat: deep blue down its middle, the palette's water toward its edges and a thin pale line at
// each, with short pale glints moving slowly down it, so a child sees which way it runs.
function streamMaterial(): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ color: GROUND_PALETTE.water });
  const flowing = { value: 0 };
  material.userData.flowing = flowing;
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, { flowing, streamDeep: { value: DEEP_WATER }, streamPale: { value: SHALLOW_WATER } });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vStream;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvStream = uv;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec2 vStream;\nuniform float flowing;\nuniform vec3 streamDeep;\nuniform vec3 streamPale;")
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        float across = abs(vStream.y - 0.5) * 2.0;
        vec3 stream = mix(streamDeep, diffuseColor.rgb, step(0.45, across));
        // Short glints, one lane each side of its middle, the two lanes out of step, so it reads as running water.
        float lane = step(0.5, vStream.y);
        float run = fract(vStream.x * ${RIPPLES.toFixed(2)} - flowing * ${(RIPPLE_SPEED * RIPPLES).toFixed(2)} + 0.5 * lane);
        float ripple = smoothstep(0.84, 0.88, run) * (1.0 - smoothstep(0.92, 0.96, run)) * step(0.12, across) * step(across, 0.42);
        stream = mix(stream, streamPale, max(ripple * 0.5, step(0.8, across)));
        diffuseColor.rgb = stream;
        `,
      );
  };
  material.customProgramCacheKey = () => "little-forest-stream";
  return material;
}

// The ground: the painted grass lit by its own normal map and the game's light, receiving shadows, tinted cell by cell
// by the meadow's field (smoothly, as the field is sampled between cells), bare dirt wherever its ground has browned,
// their edges broken up by the strokes, paling to sand across the land's far rim.
function groundMaterial(colour: Texture, normal: Texture, field: DataTexture, paths: DataTexture): MeshLambertMaterial {
  const material = new MeshLambertMaterial();
  const tint = (c: Color) => c.clone().multiplyScalar(1 / PAINT_LUMA);
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      groundPaint: { value: colour },
      groundNormal: { value: normal },
      groundField: { value: field },
      groundPaths: { value: paths },
      groundStraw: { value: tint(GROUND_PALETTE.straw) },
      groundDirt: { value: tint(BARE_COLOUR) },
      groundSand: { value: GROUND_PALETTE.sand },
      groundBaked: { value: GROUND_PALETTE.baked },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float rim;\nattribute float dug;\nattribute float hollow;\nvarying vec2 vGround;\nvarying float vRim;\nvarying float vDug;\nvarying float vHollow;\nvarying vec3 vLand;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;\nvRim = rim;\nvDug = dug;\nvHollow = hollow;\nvLand = objectNormal;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        [
          "#include <common>",
          "varying vec2 vGround;",
          "varying float vRim;",
          "varying float vDug;",
          "varying float vHollow;",
          "varying vec3 vLand;",
          "uniform sampler2D groundPaint;",
          "uniform sampler2D groundNormal;",
          "uniform sampler2D groundField;",
          "uniform sampler2D groundPaths;",
          "uniform vec3 groundStraw;",
          "uniform vec3 groundDirt;",
          "uniform vec3 groundSand;",
          "uniform vec3 groundBaked;",
        ].join("\n"),
      )
      .replace(
        "#include <map_fragment>",
        /* glsl */ `
        vec2 tileUv = vGround / ${TILE_CELLS.toFixed(1)};
        vec3 paint = mix(vec3(${PAINT_MEAN.r.toFixed(4)}, ${PAINT_MEAN.g.toFixed(4)}, ${PAINT_MEAN.b.toFixed(4)}), texture2D(groundPaint, tileUv).rgb, ${STROKES.toFixed(2)});
        float paintLuma = dot(paint, vec3(0.2126, 0.7152, 0.0722));
        vec2 meadowUv = (vGround + ${(GROUND_CELLS / 2).toFixed(1)}) / ${GROUND_CELLS.toFixed(1)};
        vec4 field = texture2D(groundField, meadowUv);
        float lush = field.r;
        // Grazed or dried, the grass pales to straw but keeps its strokes.
        vec3 grass = mix(groundStraw * paintLuma, paint, lush);
        vec4 bareSample = texture2D(groundPaths, meadowUv);
        vec3 bareGround = bareSample.rgb;
        float jitter = paintLuma - ${PAINT_LUMA.toFixed(4)};
        // The living ground: a dirt patch shows until its ground is greened; browning ground goes dirt where its drift
        // stands above how green it is. Their edges are broken up by the strokes.
        float dirtPatch = smoothstep(0.15, 0.85, bareGround.g + jitter * 1.2) * (1.0 - smoothstep(${(BROWNING + 0.05).toFixed(2)}, ${PATCH_GREEN.toFixed(2)}, field.a));
        float bare = max(dirtPatch, smoothstep(field.a, field.a + ${BROWN_EDGE.toFixed(2)}, bareGround.b + jitter * 0.5));
        grass = mix(grass, groundDirt * paintLuma, bare * 0.9);
        // The rim's sand, its inner edge broken up by the strokes.
        float sand = smoothstep(0.0, 0.8, vRim + (paintLuma - ${PAINT_LUMA.toFixed(4)}) * 1.4);
        grass = mix(grass, groundSand * (0.85 + 0.5 * paintLuma), sand);
        grass = mix(grass, groundBaked * 1.12, field.b);
        // Soaked ground (a puddle the meadow holds) darkens; the water itself stands in its own sheet.
        grass *= 1.0 - 0.18 * field.g;
        // The land's shape (research_d7bf9e6fe83a (a)), in flat bands: earthier on its steeper sides and bare earth on
        // the steepest, bare earth where she dug, and darker the deeper a hollow lies, so a dug hole reads as a hole.
        float up = normalize(vLand).y;
        float earth = max(0.5 * (1.0 - smoothstep(0.88, 0.9, up)), 1.0 - smoothstep(0.75, 0.77, up));
        earth = max(earth, smoothstep(0.25, 0.35, vDug));
        grass = mix(grass, groundDirt * paintLuma * (1.0 - 0.15 * smoothstep(0.7, 0.8, vDug)), earth * 0.9);
        grass *= 1.0 - 0.15 * step(0.15, vHollow) - 0.15 * step(0.5, vHollow);
        // And a hill's or a hollow's sides softly lighter where they turn to the low sun and darker where they turn from
        // it (hillshading), so a raise reads as a hill.
        float toSun = dot(normalize(vLand), vec3(${towardSun().toArray().map((v) => v.toFixed(4)).join(", ")})) - ${towardSun().y.toFixed(4)};
        grass *= 1.0 + clamp(toSun * ${HILLSHADE.toFixed(2)}, -0.3, 0.15);
        // The stream's banks, from its own course: a thin band of wet mud and a thinner dark line at the water's edge,
        // each edge a pixel wide.
        float bank = (0.5 - bareSample.a) * ${(2 * WATER_DRAWN_REACH).toFixed(1)};
        float edge = fwidth(bank);
        float nearStream = step(0.0005, bareSample.a);
        float mud = (1.0 - smoothstep(${BANK_WIDTH.toFixed(3)} - edge, ${BANK_WIDTH.toFixed(3)} + edge, bank)) * nearStream;
        grass = mix(grass, groundDirt * paintLuma * 0.75, mud);
        grass = mix(grass, groundDirt * paintLuma * 0.45, (1.0 - smoothstep(${BANK_LINE.toFixed(3)} - edge, ${BANK_LINE.toFixed(3)} + edge, bank)) * nearStream);
        diffuseColor.rgb *= grass;
        `,
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `
        vec3 groundFacing = normalize(normalize(vLand) + 0.8 * (1.0 - mud) * (texture2D(groundNormal, tileUv).xyz * 2.0 - 1.0 - vec3(0.0, 1.0, 0.0)));
        normal = normalize((viewMatrix * vec4(groundFacing, 0.0)).xyz);
        `,
      );
  };
  material.customProgramCacheKey = () => "little-forest-ground";
  return material;
}
