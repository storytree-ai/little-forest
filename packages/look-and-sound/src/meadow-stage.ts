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
import { type Area, BROWNING, GRASS_FLOOR } from "@little-forest/meadow/meadow";
import { STREAM_SURFACE } from "@little-forest/meadow/terrain";
import { nearestOnCourse, OPEN_ABOVE, type WaterBody } from "@little-forest/meadow/water";

import { islandTopGeometry, LAND_REACH, LAND_VERTICES } from "./island.ts";

// storytree 0.2's forest camera: orthographic, looking down at a fixed 50 degrees from a fixed side. She never turns,
// pans or zooms it; it goes with her as she walks (follow.ts, ADR-0040 D5), its angle and size its own.
export const ELEVATION_DEGREES = 50;
export const AZIMUTH_DEGREES = 45;

// How many meadow cells the wider side of the screen shows (ADR-0030 D4; ADR-0033 D1 set 18, ADR-0032 D1 pulls it out
// further). 22 shows her patch as a section of a wider forest with room for one spirit to keep it: on her tablet's
// 1280x800 the whole glade and about four cells of forest beyond the glade's side corners
// are in view, half as much land again as at 18. A rabbit (RABBIT_CELLS long) still spans about 44 CSS px there, 65 of
// the tablet's own pixels: its eyes, ears and nose still read.
export const CELLS_ACROSS = 22;
export const RABBIT_CELLS = 0.75;

// The cells drawn: the meadow's living ones, round where she is, under the land (island.ts), which stands inside them. On a
// bigger map (ADR-0040 D5) they move with her, and each cell keeps its own texels in the ground's two textures, which
// repeat every GROUND_CELLS over the world: only the cells newly come into sight are drawn into them afresh.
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
// island's rim, water standing in a puddle, ground baked and cracked by drought, and the warm sand of a desert. The art factory's palette holds the
// same (palette.json's "meadow"), kept equal by a test.
export const GROUND_PALETTE = {
  straw: new Color("#cfc48c"),
  dirt: new Color("#a89683"),
  sand: new Color("#d3cbb0"),
  water: new Color("#5fa3d9"),
  baked: new Color("#efe3b8"),
  desert: new Color("#e2b878"),
} as const;
// Bare ground, in the dirt patches: the worn dirt warmed a little toward the kit's bark (palette.json's
// kit-bark), so it reads as brown earth beside the grass.
const BARE_COLOUR = GROUND_PALETTE.dirt.clone().lerp(new Color("#7b4a37"), 0.3);
export const PUDDLE_COLOUR = GROUND_PALETTE.water;
export const CRACKED_COLOUR = GROUND_PALETTE.baked;
export const DESERT_COLOUR = GROUND_PALETTE.desert;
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

// The land as the stage draws it (the meadow holds all of it): which of its cells to draw, its heights as she has shaped them, the bed of the stream's first course and how high its water stands there, the water's depth over each cell and which cells stand under open water.
export interface Land {
  readonly size: number;
  readonly live: Area;
  readonly height: ArrayLike<number>;
  readonly bed: ArrayLike<number>;
  readonly streamLevel: ArrayLike<number>;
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
  // And how far each cell has turned to desert, a texel a cell.
  readonly desert: DataTexture;
  // The bare ground as the shader reads it, an eighth of a cell a texel (bareGround), its alpha how far each texel lies
  // from the stream's edge (waterDistanceDrawn).
  readonly paths: DataTexture;
  // The light ramp the game's toon-shaded live things wear.
  readonly ramp: Texture;
  resize(width: number, height: number): void;
  // Looks at (x, z) on the ground, in world cells (the map's middle at 0), and shines the sun over what is seen there.
  look(x: number, z: number): void;
  // Draws these cells of the land from now on (the middle ones, until told): shape, paint and water them after.
  over(land: Pick<Land, "size" | "live">): void;
  // Paints each ground cell drawn by its grass biomass, from all the meadow's, row by row (cell = j * its size + i),
  // and as water where it holds a puddle, as baked earth where its ground is cracked, as brown dirt as far as its ground
  // has browned (all green, given no ground), and as sand as far as it has turned to desert.
  paintGrass(grass: ArrayLike<number>, puddle?: ArrayLike<number>, cracked?: ArrayLike<number>, ground?: ArrayLike<number>, desert?: ArrayLike<number>): void;
  // Shapes the ground to the land's heights: its hollows and hills, her holes with their earthy sides and floor.
  // Given a part of it, only the cells there.
  shapeLand(land: Land, part?: Area): void;
  // Lays the standing water over the land, from how deep it stands on each cell.
  paintWater(land: Land): void;
  // Draws the stream, a thin ribbon along its course with a thin muddy bank either side (none, given none), over a
  // meadow this many cells a side (GROUND_CELLS, unless told). The cells whose ground that changes, to shape again: none,
  // or all those from the least to the most.
  showStream(stream: WaterBody | undefined, size?: number): Area | undefined;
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
  field.wrapS = field.wrapT = RepeatWrapping;
  field.needsUpdate = true;
  const desert = new DataTexture(new Uint8Array(GROUND_CELLS * GROUND_CELLS), GROUND_CELLS, GROUND_CELLS, RedFormat);
  desert.magFilter = desert.minFilter = LinearFilter;
  desert.wrapS = desert.wrapT = RepeatWrapping;
  desert.needsUpdate = true;
  const colour = pictures?.colour ?? plain(118, 156, 102);
  const normal = pictures?.normal ?? plain(128, 255, 128);
  for (const texture of [colour, normal]) {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.minFilter = LinearMipmapNearestFilter;
    texture.needsUpdate = true;
  }
  colour.colorSpace = SRGBColorSpace;

  // The cells drawn, and how many a side the meadow has; the stream as told; and which cell each of the bare ground's
  // slots holds now.
  let size = GROUND_CELLS;
  let area: Area = { minX: 0, minY: 0, maxX: GROUND_CELLS, maxY: GROUND_CELLS };
  let course: Course | undefined;
  const paths = bareGround();
  const holds = new Float64Array(GROUND_CELLS * GROUND_CELLS).fill(NaN);
  let unfilled = false;
  // Its bare ground is there already, and only the stream's part to draw again, where a slot holds a cell's key less than
  // nothing (-key - 1).
  fillPaths();
  const ground = new Mesh(islandTopGeometry(), groundMaterial(colour, normal, field, paths, desert));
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

  scene.add(new HemisphereLight("#fff8e7", "#5b7f3a", 1.6));
  const sun = new DirectionalLight("#fffbe8", 1.8);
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
  scene.add(sun, sun.target);

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  camera.position.copy(towardCamera().multiplyScalar(60));
  camera.lookAt(0, 0, 0);
  // The sun's own view, across and up its shadow map, and the size of a texel of it: it moves over the land by whole
  // texels, so no shadow's edge crawls as she walks.
  const shining = towardSun();
  const sunRight = new Vector3(0, 1, 0).cross(shining).normalize();
  const sunUp = shining.clone().cross(sunRight);
  const texel = (2 * SHADOW_REACH) / sun.shadow.mapSize.x;

  function look(x: number, z: number): void {
    camera.position.copy(towardCamera().multiplyScalar(60));
    camera.position.x += x;
    camera.position.z += z;
    camera.updateMatrixWorld();
    const at = new Vector3(x, 0, z);
    const [across, up, along] = [Math.round(at.dot(sunRight) / texel) * texel, Math.round(at.dot(sunUp) / texel) * texel, at.dot(shining)];
    sun.target.position.copy(sunRight).multiplyScalar(across).addScaledVector(sunUp, up).addScaledVector(shining, along);
    sun.position.copy(sun.target.position).addScaledVector(shining, 30);
    sun.target.updateMatrixWorld();
  }
  look(0, 0);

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

  function over(land: Pick<Land, "size" | "live">): void {
    if (unfilled) fillPaths(FILL_A_FRAME);
    if (land.size === size && land.live.minX === area.minX && land.live.minY === area.minY) return;
    size = land.size;
    area = land.live;
    unfilled = true;
    for (const mesh of [ground, water]) mesh.position.set(area.minX + GROUND_CELLS / 2 - size / 2, 0, area.minY + GROUND_CELLS / 2 - size / 2);
    fillPaths(FILL_A_FRAME);
  }

  // Which slot of the ground's textures the cell in column x (or row y) of the meadow has.
  function slot(at: number): number {
    return wrapped(at - size / 2 + GROUND_CELLS / 2);
  }

  // Draws into the bare ground's texture whichever of the cells drawn now it does not hold yet: the dirt patches, the
  // drift and the stream there. All those that may be in her sight at once; of the rest, further off, `most`, so
  // walking on never holds a frame up.
  function fillPaths(most = Infinity): void {
    const data = paths.image.data as Uint8Array;
    const side = paths.image.width;
    let [spare, shown] = [most, false];
    unfilled = false;
    for (let y = area.minY; y < area.maxY; y += 1) {
      for (let x = area.minX; x < area.maxX; x += 1) {
        const [left, top] = [x - size / 2, y - size / 2];
        const at = slot(y) * GROUND_CELLS + slot(x);
        const cell = cellKey(left, top);
        if (holds[at] === cell) continue;
        const known = holds[at] === -cell - 1;
        const inSight = Math.max(Math.abs(x + 0.5 - area.minX - GROUND_CELLS / 2), Math.abs(y + 0.5 - area.minY - GROUND_CELLS / 2)) < IN_SIGHT;
        if (!inSight && spare <= 0) {
          unfilled = true;
          continue;
        }
        if (inSight) shown = true;
        else spare -= 1;
        holds[at] = cell;
        const nearStream = course?.near(left, top);
        for (let row = 0; row < PATH_TEXELS; row += 1) {
          for (let column = 0; column < PATH_TEXELS; column += 1) {
            const [u, v] = [left + (column + 0.5) / PATH_TEXELS, top + (row + 0.5) / PATH_TEXELS];
            const texel = ((slot(y) * PATH_TEXELS + row) * side + slot(x) * PATH_TEXELS + column) * 4;
            if (!known) {
              data[texel + 1] = Math.round(dirtAt(u, v) * 255);
              data[texel + 2] = Math.round(groundDrift(u, v) * 255);
            }
            data[texel + 3] = nearStream === undefined ? 0 : Math.round(waterShade(nearStream(u, v)) * 255);
          }
        }
      }
    }
    // Sent to the GPU once, when they are all there, or at once if any may be in her sight.
    if (shown || !unfilled) paths.needsUpdate = true;
  }

  function paintGrass(grass: ArrayLike<number>, puddle?: ArrayLike<number>, cracked?: ArrayLike<number>, ground?: ArrayLike<number>, sands?: ArrayLike<number>): void {
    if (grass.length !== size * size) throw new RangeError(`the meadow has ${grass.length} cells, the ground is over one of ${size ** 2}`);
    const data = field.image.data as Uint8Array;
    const sand = desert.image.data as Uint8Array;
    for (let y = area.minY; y < area.maxY; y += 1) {
      for (let x = area.minX; x < area.maxX; x += 1) {
        const [cell, texel] = [y * size + x, (slot(y) * GROUND_CELLS + slot(x)) * 4];
        data[texel] = Math.round(greening(grass[cell]!) * 255);
        data[texel + 1] = puddle?.[cell] === 1 ? 255 : 0;
        data[texel + 2] = cracked?.[cell] === 1 ? 255 : 0;
        data[texel + 3] = ground === undefined ? 255 : Math.round(Math.min(1, Math.max(0, ground[cell]!)) * 255);
        sand[texel / 4] = Math.round((sands?.[cell] ?? 0) * 255);
      }
    }
    field.needsUpdate = desert.needsUpdate = true;
  }

  // The land's heights as drawn: the meadow's, but the stream's bed raised to just over its water, so the valley's floor
  // never shows through the ribbon; the ribbon lies in a groove of its own instead.
  const drawn = new Float32Array(GROUND_CELLS * GROUND_CELLS);
  // Between the cells' middles the ground is the same smooth surface everything stands on (terrain.ts's landAt), worked out
  // for all its vertices at once: first along each row of cells, then down each column of vertices, each from the four
  // cells round it by these shares.
  const vertices = Math.round(2 * LAND_REACH * LAND_VERTICES) + 1;
  const shares = Array.from({ length: vertices }, (_, k) => {
    const from = GROUND_CELLS / 2 - LAND_REACH + k / LAND_VERTICES - 0.5;
    const first = Math.floor(from + 1e-9);
    const t = Math.max(0, from - first);
    const kept = (cell: number): number => Math.min(GROUND_CELLS - 1, Math.max(0, cell));
    return {
      cells: [kept(first - 1), kept(first), kept(first + 1), kept(first + 2)] as const,
      by: [(-t + 2 * t ** 2 - t ** 3) / 2, 1 + (-5 * t ** 2 + 3 * t ** 3) / 2, (t + 4 * t ** 2 - 3 * t ** 3) / 2, (-(t ** 2) + t ** 3) / 2] as const,
    };
  });
  const rows = new Float64Array(GROUND_CELLS * vertices);
  function shapeLand(land: Land, part: Area = land.live): void {
    over(land);
    // The cells to shape, and the vertices over them.
    const [minX, minY, maxX, maxY] = [Math.max(area.minX, part.minX), Math.max(area.minY, part.minY), Math.min(area.maxX, part.maxX), Math.min(area.maxY, part.maxY)];
    if (minX >= maxX || minY >= maxY) return;
    const whole = maxX - minX === GROUND_CELLS && maxY - minY === GROUND_CELLS;
    const vertexAt = (cells: number): number => Math.min(vertices, Math.max(0, Math.round((cells - GROUND_CELLS / 2 + LAND_REACH) * LAND_VERTICES)));
    const [fromI, fromJ, toI, toJ] = whole ? [0, 0, vertices, vertices] : [vertexAt(minX - area.minX), vertexAt(minY - area.minY), Math.min(vertices, vertexAt(maxX - area.minX) + 1), Math.min(vertices, vertexAt(maxY - area.minY) + 1)];
    for (let y = 0; y < GROUND_CELLS; y += 1) {
      for (let x = 0; x < GROUND_CELLS; x += 1) {
        const cell = (area.minY + y) * size + area.minX + x;
        const height = land.height[cell] ?? 0;
        drawn[y * GROUND_CELLS + x] = land.bed[cell] === 1 ? Math.max(height, land.streamLevel[cell]! + BANK_LIFT) : height;
      }
    }
    for (let y = Math.max(0, minY - area.minY - 3); y < Math.min(GROUND_CELLS, maxY - area.minY + 3); y += 1) {
      for (let i = fromI; i < toI; i += 1) {
        const { cells, by } = shares[i]!;
        const row = y * GROUND_CELLS;
        rows[y * vertices + i] = drawn[row + cells[0]]! * by[0] + drawn[row + cells[1]]! * by[1] + drawn[row + cells[2]]! * by[2] + drawn[row + cells[3]]! * by[3];
      }
    }
    const geometry = ground.geometry;
    const position = geometry.getAttribute("position") as Float32BufferAttribute;
    const facing = geometry.getAttribute("normal") as Float32BufferAttribute;
    const [at, faces] = [position.array, facing.array];
    for (let j = fromJ; j < toJ; j += 1) {
      const { cells, by } = shares[j]!;
      for (let i = fromI; i < toI; i += 1) {
        at[(j * vertices + i) * 3 + 1] = rows[cells[0] * vertices + i]! * by[0] + rows[cells[1] * vertices + i]! * by[1] + rows[cells[2] * vertices + i]! * by[2] + rows[cells[3] * vertices + i]! * by[3];
      }
    }
    // The groove, along whatever of the stream is here.
    for (let y = Math.max(area.minY, minY - 1); course !== undefined && y < Math.min(area.maxY, maxY + 1); y += 1) {
      for (let x = Math.max(area.minX, minX - 1); x < Math.min(area.maxX, maxX + 1); x += 1) {
        const [left, top] = [x - size / 2, y - size / 2];
        const nearStream = course.near(left, top);
        if (nearStream === undefined) continue;
        const [i, j] = [(x - area.minX - GROUND_CELLS / 2 + LAND_REACH) * LAND_VERTICES, (y - area.minY - GROUND_CELLS / 2 + LAND_REACH) * LAND_VERTICES];
        for (let b = Math.max(0, j); b < Math.min(vertices, j + LAND_VERTICES); b += 1) {
          for (let a = Math.max(0, i); a < Math.min(vertices, i + LAND_VERTICES); a += 1) {
            const [u, v] = [left + (a - i) / LAND_VERTICES, top + (b - j) / LAND_VERTICES];
            const off = nearStream(u, v);
            const height = (b * vertices + a) * 3 + 1;
            if (off < GROOVE_REACH) at[height] = Math.min(at[height]!, course.surface(left, top, u, v) - GROOVE_DEPTH + GROOVE_SLOPE * Math.max(0, off));
          }
        }
      }
    }
    // Each vertex faces up the slope's way.
    const step = 1 / LAND_VERTICES;
    for (let j = Math.max(0, fromJ - 1); j < Math.min(vertices, toJ + 1); j += 1) {
      const [above, below] = [Math.max(0, j - 1) * vertices, Math.min(vertices - 1, j + 1) * vertices];
      for (let i = Math.max(0, fromI - 1); i < Math.min(vertices, toI + 1); i += 1) {
        const vertex = j * vertices + i;
        const dx = (at[(j * vertices + Math.min(vertices - 1, i + 1)) * 3 + 1]! - at[(j * vertices + Math.max(0, i - 1)) * 3 + 1]!) / (2 * step);
        const dz = (at[(below + i) * 3 + 1]! - at[(above + i) * 3 + 1]!) / (2 * step);
        const length = Math.sqrt(dx * dx + 1 + dz * dz);
        faces[vertex * 3] = -dx / length;
        faces[vertex * 3 + 1] = 1 / length;
        faces[vertex * 3 + 2] = -dz / length;
      }
    }
    for (const attribute of [position, facing]) attribute.needsUpdate = true;
    if (whole) geometry.computeBoundingSphere();
  }

  // The sheet: each cell's middle at the water's surface where it stands open (and where the stream overfills its bed),
  // else sunk under the ground, so the shore is where the sheet meets the ground, rounded between the cells' middles.
  function paintWater(land: Land): void {
    over(land);
    const geometry = water.geometry;
    const position = geometry.getAttribute("position") as Float32BufferAttribute;
    const colours = geometry.getAttribute("color") as Float32BufferAttribute;
    for (let vertex = 0; vertex < GROUND_CELLS * GROUND_CELLS; vertex += 1) {
      const cell = (area.minY + Math.floor(vertex / GROUND_CELLS)) * size + area.minX + (vertex % GROUND_CELLS);
      const deep = land.depth[cell]!;
      const surface = land.height[cell]! + deep;
      const shown = land.bed[cell] === 1 ? surface > land.streamLevel[cell]! + OPEN_ABOVE : land.open[cell] === 1;
      position.setY(vertex, shown ? surface : Math.min(land.height[cell]!, drawn[vertex]!) - SHEET_SUNK);
      const colour = deep < WATER_BANDS[0] ? SHALLOW_WATER : deep < WATER_BANDS[1] ? GROUND_PALETTE.water : DEEP_WATER;
      colours.setXYZ(vertex, colour.r, colour.g, colour.b);
    }
    position.needsUpdate = colours.needsUpdate = true;
    geometry.computeBoundingSphere();
  }

  function showStream(body: WaterBody | undefined, cells = GROUND_CELLS): Area | undefined {
    stream.geometry.dispose();
    stream.geometry = body === undefined ? new BufferGeometry() : ribbonGeometry(body, cells);
    const before = course;
    course = body === undefined ? undefined : courseIndex(body, cells);
    // Only the ground where its course has changed is drawn again: its end moves a little at a time (stream.ts).
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let at = 0; at < holds.length; at += 1) {
      const key = holds[at]! < 0 ? -holds[at]! - 1 : holds[at]!;
      if (sameRun(before?.pieces(key), course?.pieces(key))) continue;
      holds[at] = -key - 1;
      const [x, y] = [(key % 8192) - 4096 + size / 2, Math.floor(key / 8192) - 4096 + size / 2];
      [minX, minY, maxX, maxY] = [Math.min(minX, x), Math.min(minY, y), Math.max(maxX, x + 1), Math.max(maxY, y + 1)];
    }
    fillPaths();
    return maxX > minX ? { minX, minY, maxX, maxY } : undefined;
  }

  return {
    scene,
    camera,
    ground,
    water,
    stream,
    field,
    desert,
    paths,
    ramp: bands(),
    resize,
    look,
    over,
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
// How sandy a point is drawn, 0 to 1, where its ground has turned this far to desert (ADR-0040 D3): sand comes in over the
// same drift the brown does, in ragged blobs, none on ground that is no desert and all of it once it is. The shader's own
// sum, in JS.
const SAND_EDGE = 0.12;
// How close the wind's ripples lie on it, in radians a cell.
const SAND_RIPPLES = 7;
export function sandiness(desert: number, drift: number): number {
  return smooth((desert * (1 + SAND_EDGE) - drift / BROWNING) / SAND_EDGE);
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
// The ribbon is drawn this far over its water, so it shows running on over the open water of land she lowered.
const RIBBON_LIFT = 0.01;
// How much lighter or darker a slope is drawn for each step its facing turns to or from the sun (the cosine's change
// from flat ground's).
const HILLSHADE = 1.6;
// Where the water stands no deeper than a cell's open-water line, the sheet sinks this far under the ground.
const SHEET_SUNK = 0.15;
// The stream's ripples: this many to a cell along it, moving along its course this fast, in cells a second.
const RIPPLES = 1.4;
const RIPPLE_SPEED = 0.5;

// The bare ground as the ground's shader reads it, a texel every eighth of a cell over the cells drawn: green the dirt
// patches, blue the drift browning ground goes dirt by, alpha the stream (showStream).
const PATH_TEXELS = 8;
// How far from the middle of the cells drawn she may see, in cells either way; and how many of the cells newly living
// past that are drawn into it a frame: all of them long before she comes to see them.
const IN_SIGHT = 19;
const FILL_A_FRAME = 16;
function bareGround(): DataTexture {
  const side = GROUND_CELLS * PATH_TEXELS;
  const texture = new DataTexture(new Uint8Array(side * side * 4), side, side, RGBAFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.wrapS = texture.wrapT = RepeatWrapping;
  return texture;
}

function wrapped(at: number): number {
  return ((at % GROUND_CELLS) + GROUND_CELLS) % GROUND_CELLS;
}

// The stream's course, told cell by cell: how far a point in the cell whose low corner is at (left, top), in world cells,
// lies from the water's edge; undefined for a cell further from it than is ever drawn.
interface Course {
  near(left: number, top: number): ((x: number, z: number) => number) | undefined;
  // How high its water stands at the nearest point of it to one in that cell.
  surface(left: number, top: number, x: number, z: number): number;
  // The pieces of it near the cell with this key.
  pieces(key: number): readonly CoursePiece[] | undefined;
}
interface CoursePiece extends WaterBody {
  readonly surfaces: readonly [number, number];
}
function cellKey(left: number, top: number): number {
  return (top + 4096) * 8192 + left + 4096;
}
function sameRun(a: readonly CoursePiece[] = [], b: readonly CoursePiece[] = []): boolean {
  return a.length === b.length && a.every((piece, k) => piece.points.every((at, n) => at === b[k]!.points[n]));
}
function courseIndex({ points, radius, surfaces }: WaterBody, size: number): Course {
  const reach = WATER_DRAWN_REACH + radius;
  const cells = new Map<number, CoursePiece[]>();
  for (let k = 0; k + 3 < points.length; k += 2) {
    const [ax, ay, bx, by] = [points[k]! - size / 2, points[k + 1]! - size / 2, points[k + 2]! - size / 2, points[k + 3]! - size / 2];
    const piece: CoursePiece = { points: [ax, ay, bx, by], radius, surfaces: [surfaces?.[k / 2] ?? STREAM_SURFACE, surfaces?.[k / 2 + 1] ?? STREAM_SURFACE] };
    for (let top = Math.floor(Math.min(ay, by) - reach); top <= Math.floor(Math.max(ay, by) + reach); top += 1) {
      for (let left = Math.floor(Math.min(ax, bx) - reach); left <= Math.floor(Math.max(ax, bx) + reach); left += 1) {
        const there = cells.get(cellKey(left, top));
        if (there === undefined) cells.set(cellKey(left, top), [piece]);
        else there.push(piece);
      }
    }
  }
  return {
    near(left, top) {
      const pieces = cells.get(cellKey(left, top));
      if (pieces === undefined) return undefined;
      return (x, z) => {
        // nearestOnCourse's sum for each piece, kept to plain numbers: it runs for every texel near the stream.
        let least = Infinity;
        for (const { points } of pieces) {
          const [ax, ay] = [points[0]!, points[1]!];
          const [dx, dy] = [points[2]! - ax, points[3]! - ay];
          const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - ay) * dy) / (dx * dx + dy * dy || 1)));
          const [offX, offZ] = [x - ax - t * dx, z - ay - t * dy];
          least = Math.min(least, offX * offX + offZ * offZ);
        }
        return Math.sqrt(least) - radius;
      };
    },
    surface(left, top, x, z) {
      let [nearest, stands] = [Infinity, STREAM_SURFACE];
      for (const piece of cells.get(cellKey(left, top)) ?? []) {
        const on = nearestOnCourse(piece, x, z);
        if (on.distance >= nearest) continue;
        const [ax, ay, bx, by] = piece.points as [number, number, number, number];
        const along = Math.hypot(on.x - ax, on.y - ay) / (Math.hypot(bx - ax, by - ay) || 1);
        [nearest, stands] = [on.distance, piece.surfaces[0] + (piece.surfaces[1] - piece.surfaces[0]) * along];
      }
      return stands;
    },
    pieces: (key) => cells.get(key),
  };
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
function ribbonGeometry(course: WaterBody, size: number): BufferGeometry {
  const half = size / 2;
  const { points, radius, surfaces } = course;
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
    const stands = (surfaces?.[k] ?? STREAM_SURFACE) + RIBBON_LIFT;
    positions.push(x + nx * radius - half, stands, y + ny * radius - half, x - nx * radius - half, stands, y - ny * radius - half);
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
function groundMaterial(colour: Texture, normal: Texture, field: DataTexture, paths: DataTexture, desert: DataTexture): MeshLambertMaterial {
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
      groundDesert: { value: desert },
      desertSand: { value: GROUND_PALETTE.desert },
    });
    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        "#include <common>\nattribute float rim;\nvarying vec2 vGround;\nvarying float vRim;\nvarying vec3 vLand;",
      )
      .replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;\nvRim = rim;\nvLand = objectNormal;",
      );
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        [
          "#include <common>",
          "varying vec2 vGround;",
          "varying float vRim;",
          "varying vec3 vLand;",
          "uniform sampler2D groundPaint;",
          "uniform sampler2D groundNormal;",
          "uniform sampler2D groundField;",
          "uniform sampler2D groundPaths;",
          "uniform vec3 groundStraw;",
          "uniform vec3 groundDirt;",
          "uniform vec3 groundSand;",
          "uniform vec3 groundBaked;",
          "uniform sampler2D groundDesert;",
          "uniform vec3 desertSand;",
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
        // Desert: warm sand over the baked earth, blown into long, wavering ripples, each a pale crest and a shaded side.
        float sandy = texture2D(groundDesert, meadowUv).r * ${(1 + SAND_EDGE).toFixed(2)} - (bareGround.b + jitter * 0.3) / ${BROWNING.toFixed(2)};
        sandy = smoothstep(0.0, ${SAND_EDGE.toFixed(2)}, sandy);
        float blown = vGround.x * 0.55 + vGround.y + 0.45 * sin(vGround.x * 0.9 - vGround.y * 0.35) + 0.2 * sin(vGround.x * 2.3 + vGround.y * 0.8);
        float dune = sin(blown * ${SAND_RIPPLES.toFixed(1)});
        vec3 desertGround = desertSand * (0.88 + 0.25 * paintLuma + 0.12 * smoothstep(0.55, 0.75, dune) - 0.13 * (1.0 - smoothstep(-0.8, -0.55, dune)));
        grass = mix(grass, desertGround, sandy);
        // Soaked ground (a puddle the meadow holds) darkens; the water itself stands in its own sheet.
        grass *= 1.0 - 0.18 * field.g;
        // The land's shape (research_d7bf9e6fe83a (a)), in flat bands: earthier on its steeper sides and bare earth on
        // the steepest. Ground she lowered keeps its grass, with nothing marking it as dug (ADR-0040 D1).
        float up = normalize(vLand).y;
        float earth = max(0.5 * (1.0 - smoothstep(0.88, 0.9, up)), 1.0 - smoothstep(0.75, 0.77, up));
        grass = mix(grass, groundDirt * paintLuma, earth * 0.9);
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
