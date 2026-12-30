/// <reference types="vite/client" />
import {
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Float32BufferAttribute,
  HemisphereLight,
  LinearFilter,
  LinearMipmapLinearFilter,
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
  Vector3,
} from "three";

import { dirtAt } from "@little-forest/meadow/dirt";
export { dirtAt };
import { type Area, BROWNING, GRASS_FLOOR } from "@little-forest/meadow/meadow";
import { type River, rockAt, upMountains } from "@little-forest/meadow/river";
import { landAt } from "@little-forest/meadow/terrain";

import { CRACK_DARKENS, CRACKS_GLSL, crackNet, NET_CELLS, NET_TEXELS } from "./cracked-ground.ts";
import { type LoadFile, loadOnce, readTexture } from "./files.ts";
import { createFootGreen, type FootGreen } from "./foot-green.ts";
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
// dried nearly bare reads as straw.
const LUSH_CURVE = 2.5;
// How green grass at its floor is while its ground is not dry: eaten down by rabbits it is short, not straw, or it would look like a
// patch of dirt in the middle of the grass (ADR-0051 D7; Mick, voice.note_d5df22d9135b: "you get like weird dirt patches").
export const SHORT_GREEN = 0.75;

// How much of its green the grass of ground gone dry has lost by the time the warning comes (ADR-0043 D4): the drying she
// sees first, from a minute or so without rain.
export const DRY_PALES = 0.6;

// How long a cell's cracks take to open wide once its ground cracks, and to draw together once it is mended, in seconds.
export const CRACKS_OPEN = 12;
export const CRACKS_CLOSE = 6;
// But sooner where the ground has greened, so what is seen to spread from her feet is the green, not baked earth.
export const CRACKS_GREEN_OVER = 1;
const GREENED = 0.5;

// The ground's colours, from Mick's two pictures: grass dried to straw, bare dirt, the pale sand at the
// island's rim, water standing in a puddle, ground baked and cracked by drought, and the warm sand of a desert. The art factory's palette holds the
// same (palette.json's "meadow"), kept equal by a test.
export const GROUND_PALETTE = {
  straw: new Color("#cfc48c"),
  dirt: new Color("#a89683"),
  sand: new Color("#d3cbb0"),
  water: new Color("#5fa3d9"),
  baked: new Color("#efe3b8"),
  desert: new Color("#e6c692"),
} as const;
// The river's bed where it is dry: pale, wet-edged gravel; and the mountains' bare stone.
const GRAVEL_COLOUR = GROUND_PALETTE.sand.clone().lerp(new Color("#8f8d86"), 0.45);
const ROCK_COLOUR = new Color("#9a9b9c");
// Bare ground, in the dirt patches: the worn dirt warmed a little toward the kit's bark (palette.json's
// kit-bark), so it reads as brown earth beside the grass.
const BARE_COLOUR = GROUND_PALETTE.dirt.clone().lerp(new Color("#7b4a37"), 0.3);
export const PUDDLE_COLOUR = GROUND_PALETTE.water;
export const DESERT_COLOUR = GROUND_PALETTE.desert;
// Rain on desert: soft, dark wet earth, with the ground picture's own gentle variation and no added texture (ADR-0051 D10).
export const MUD_COLOUR = new Color("#79634d");
// Dried ground is part way to the sand it turns to, so the one comes in over the other softly (ADR-0051 D8).
export const CRACKED_COLOUR = GROUND_PALETTE.baked.clone().lerp(DESERT_COLOUR, 0.4);
// The water deepens from the palette's water in the shallows to this where it stands deep, the blue of the water
// control's picture: pale at its shallow edge, the palette's water by the first of these depths, deep by the second.
const DEEP_WATER = new Color("#3f86c4");
const SHALLOW_WATER = GROUND_PALETTE.water.clone().lerp(new Color("#ffffff"), 0.22);
const WATER_BANDS = [0.12, 0.36] as const;
// The swamp (ADR-0040 D7): dark wet mud with moss over it, and its water a still, murky green.
const BOG_COLOUR = new Color("#6a5a42");
const MOSS_COLOUR = new Color("#6f8a45");
export const SWAMP_WATER = new Color("#5c8f78");
const MURKY = 0.8;
// Water wearing the land away (ADR-0046 D2): the brown of the earth in it.
const MUDDY_WATER = new Color("#a07f56");
const MUDDY = 0.75;
// Beyond the land, never seen under the fixed camera: a pale, quiet haze.
export const BACKDROP = new Color("#e4ebe1");

export interface GroundPictures {
  readonly colour: Texture;
  readonly normal: Texture;
}

// The land as the stage draws it (the meadow holds all of it): which of its cells to draw, its heights, the water's depth over each cell and which cells stand under open water.
export interface Land {
  readonly size: number;
  readonly live: Area;
  readonly height: ArrayLike<number>;
  readonly depth: ArrayLike<number>;
  readonly open: ArrayLike<number>;
  // How muddy the water on each cell runs, if any does.
  readonly mud?: ArrayLike<number>;
  // How far each cell has turned to swamp, if any has.
  readonly swamp?: ArrayLike<number>;
  // The river running over it, if one does.
  readonly river?: River;
  readonly riverLevel?: number;
}

export interface MeadowStage {
  readonly scene: Scene;
  readonly camera: OrthographicCamera;
  readonly ground: Mesh;
  // The standing water, one sheet over the land.
  readonly water: Mesh;
  // The meadow's state as the ground's shader reads it, a texel a cell: red how far its grass has greened (greening),
  // green a puddle, blue how far its cracks have opened, alpha how green its ground is (ADR-0032: brown dirt 0 to lush green 1).
  readonly field: DataTexture;
  // And how far each cell has turned to desert, a texel a cell.
  readonly desert: DataTexture;
  // And how far rain-darkened earth shows on a cell recovering from desert or a drained flood.
  readonly wetEarth: DataTexture;
  // And to swamp.
  readonly swamp: DataTexture;
  // And the passing green at her feet as she walks, which is no part of the meadow's state.
  readonly footGreen: FootGreen;
  // The bare ground as the shader reads it, an eighth of a cell a texel (bareGround).
  readonly paths: DataTexture;
  // The light ramp the game's toon-shaded live things wear.
  readonly ramp: Texture;
  resize(width: number, height: number): void;
  // Looks at (x, z) on the ground, in world cells (the map's middle at 0), and shines the sun over what is seen there;
  // from `nearer` times as near as she plays, as an event does to show her what it is about; the land there about `height` up
  // (the slope the river runs down).
  look(x: number, z: number, nearer?: number, height?: number): void;
  // Draws these cells of the land from now on (the middle ones, until told): shape, paint and water them after.
  over(land: Pick<Land, "size" | "live" | "river">): void;
  // Paints each ground cell drawn by its grass biomass, from all the meadow's, row by row (cell = j * its size + i),
  // and as water where it holds a puddle, as baked earth where its ground is cracked, as brown dirt as far as its ground
  // has browned (all green, given no ground), and as sand as far as it has turned to desert; its grass paled toward straw as
  // far as it has dried. Told how many seconds the meadow has lived, its cracks open and close over some of them; else, and
  // on land not drawn before, they are drawn as they stand.
  paintGrass(grass: ArrayLike<number>, puddle?: ArrayLike<number>, cracked?: ArrayLike<number>, ground?: ArrayLike<number>, desert?: ArrayLike<number>, dry?: ArrayLike<number>, seconds?: number, wetEarth?: ArrayLike<number>): void;
  // Shapes the ground to the land's heights: its hollows and hills, their steep sides earthy.
  shapeLand(land: Land): void;
  // Lays the standing water over the land, from how deep it stands on each cell; murky, and the ground by it boggy, as far as it
  // has turned to swamp.
  paintWater(land: Land): void;
  // Runs the river's ripples on to this many seconds.
  run(seconds: number): void;
}

// How lush a cell's grass is, 0 grazed bare to 1 full.
function lushness(biomass: number): number {
  return Math.min(1, Math.max(0, (biomass - GRASS_FLOOR) / (1 - GRASS_FLOOR)));
}

// How far the grass has greened from straw at that lushness, 0 to 1, given how far its ground has dried: short, it is still green,
// but the less the drier.
export function greening(biomass: number, dry = 0): number {
  return 1 - (1 - SHORT_GREEN * (1 - dry)) * (1 - lushness(biomass)) ** LUSH_CURVE;
}

// How green the grass there still is, 1 lush to 0 all straw, given how far its ground has dried: what the ground's field holds.
export function grassGreen(biomass: number, dry = 0): number {
  return greening(biomass, dry) * (1 - DRY_PALES * dry);
}

// How far a cell's cracks stand open, 0 to 1, this many seconds after they stood at `was`; as they stand for good, not told.
export function cracksOpen(was: number, cracked: boolean, ground: number, since = NaN): number {
  if (!(since >= 0)) return cracked ? 1 : 0;
  return cracked ? Math.min(1, was + since / CRACKS_OPEN) : Math.max(0, was - since / (ground >= GREENED ? CRACKS_GREEN_OVER : CRACKS_CLOSE));
}

// The colour a cell of grass wears on average (the painted grass's own strokes and drift play over it): the paint as
// it is when lush, going through olive to pale straw as it shrinks on ground this dry. The shader's own sum, in JS.
export function grassColour(biomass: number, dry = 0): Color {
  return GROUND_PALETTE.straw.clone().lerp(PAINT_MEAN, greening(biomass, dry));
}

// The pictures the ground is painted with, fetched by Vite from the art factory's flattened ground.
export async function groundPictures(load: LoadFile = loadOnce): Promise<GroundPictures> {
  const urls = import.meta.glob<string>("../art/flattened/ground-*.webp", { eager: true, query: "?url", import: "default" });
  const [colour, normal] = await Promise.all(["colour", "normal"].map((name) => load(urls[`../art/flattened/ground-${name}.webp`]!, readTexture)));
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
  const wetEarth = new DataTexture(new Uint8Array(GROUND_CELLS * GROUND_CELLS), GROUND_CELLS, GROUND_CELLS, RedFormat);
  wetEarth.magFilter = wetEarth.minFilter = LinearFilter;
  wetEarth.wrapS = wetEarth.wrapT = RepeatWrapping;
  wetEarth.needsUpdate = true;
  const swamp = new DataTexture(new Uint8Array(GROUND_CELLS * GROUND_CELLS), GROUND_CELLS, GROUND_CELLS, RedFormat);
  swamp.magFilter = swamp.minFilter = LinearFilter;
  swamp.wrapS = swamp.wrapT = RepeatWrapping;
  swamp.needsUpdate = true;
  const footGreen = createFootGreen(GROUND_CELLS);
  const colour = pictures?.colour ?? plain(118, 156, 102);
  const normal = pictures?.normal ?? plain(128, 255, 128);
  for (const texture of [colour, normal]) {
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.minFilter = LinearMipmapNearestFilter;
    texture.needsUpdate = true;
  }
  colour.colorSpace = SRGBColorSpace;

  // The cells drawn, and how many a side the meadow has; and which cell each of the bare ground's
  // slots holds now.
  let size = GROUND_CELLS;
  let area: Area = { minX: 0, minY: 0, maxX: GROUND_CELLS, maxY: GROUND_CELLS };
  const paths = bareGround();
  const holds = new Float64Array(GROUND_CELLS * GROUND_CELLS).fill(NaN);
  let unfilled = false;
  let river: River | undefined;
  fillPaths();
  const ground = new Mesh(islandTopGeometry(), groundMaterial(colour, normal, field, paths, desert, wetEarth, swamp, crackPicture(), footGreen));
  // The land's own shape casts shadows too: a hole's near lip shades its floor, a hill shades the ground behind it.
  ground.receiveShadow = ground.castShadow = true;
  scene.add(ground);
  const running = { value: 0 };
  const water = new Mesh(waterSheet(), waterMaterial(running));
  water.receiveShadow = true;
  // Always about her, so never looked at whether it is in sight.
  water.frustumCulled = false;
  scene.add(water);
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

  function look(x: number, z: number, nearer = 1, height = 0): void {
    if (camera.zoom !== nearer) {
      camera.zoom = nearer;
      camera.updateProjectionMatrix();
    }
    camera.position.copy(towardCamera().multiplyScalar(60));
    camera.position.x += x;
    camera.position.y += height;
    camera.position.z += z;
    camera.updateMatrixWorld();
    const at = new Vector3(x, height, z);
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

  function over(land: Pick<Land, "size" | "live" | "river">): void {
    // Another forest has another river.
    if (land.river !== river) {
      river = land.river;
      holds.fill(NaN);
      runs.fill(NaN);
      unfilled = true;
    }
    if (land.size === size && land.live.minX === area.minX && land.live.minY === area.minY) {
      if (unfilled) fillPaths(FILL_A_FRAME);
      return;
    }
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

  // Draws into the bare ground's texture whichever of the cells drawn now it does not hold yet: the dirt patches and the
  // drift there. All those that may be in her sight at once; of the rest, further off, `most`, so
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
        const inSight = Math.max(Math.abs(x + 0.5 - area.minX - GROUND_CELLS / 2), Math.abs(y + 0.5 - area.minY - GROUND_CELLS / 2)) < IN_SIGHT;
        if (!inSight && spare <= 0) {
          unfilled = true;
          continue;
        }
        if (inSight) shown = true;
        else spare -= 1;
        holds[at] = cell;
        const there = river?.near(x + 0.5, y + 0.5);
        const banked = there !== undefined && there.away < there.half + BED_SEEN + 1;
        for (let row = 0; row < PATH_TEXELS; row += 1) {
          for (let column = 0; column < PATH_TEXELS; column += 1) {
            const [u, v] = [left + (column + 0.5) / PATH_TEXELS, top + (row + 0.5) / PATH_TEXELS];
            const texel = ((slot(y) * PATH_TEXELS + row) * side + slot(x) * PATH_TEXELS + column) * 4;
            data[texel] = banked ? Math.round(255 * bedAt(river!, u + size / 2, v + size / 2)) : 0;
            data[texel + 3] = river === undefined ? 0 : Math.round(255 * rockAt(river, u + size / 2, v + size / 2));
            data[texel + 1] = Math.round(dirtAt(u, v) * 255);
            data[texel + 2] = Math.round(groundDrift(u, v) * 255);
          }
        }
      }
    }
    // Sent to the GPU once, when they are all there, or at once if any may be in her sight.
    if (shown || !unfilled) paths.needsUpdate = true;
  }

  // How far each cell drawn has its cracks open, which cell that was, and when, in the meadow's seconds.
  const opened = new Float32Array(GROUND_CELLS * GROUND_CELLS);
  const paintedCell = new Int32Array(GROUND_CELLS * GROUND_CELLS).fill(-1);
  let paintedAt = NaN;
  function paintGrass(grass: ArrayLike<number>, puddle?: ArrayLike<number>, cracked?: ArrayLike<number>, ground?: ArrayLike<number>, sands?: ArrayLike<number>, dry?: ArrayLike<number>, seconds?: number, earth?: ArrayLike<number>): void {
    if (grass.length !== size * size) throw new RangeError(`the meadow has ${grass.length} cells, the ground is over one of ${size ** 2}`);
    const data = field.image.data as Uint8Array;
    const sand = desert.image.data as Uint8Array;
    const mud = wetEarth.image.data as Uint8Array;
    const since = seconds === undefined ? -1 : seconds - paintedAt;
    paintedAt = seconds ?? NaN;
    for (let y = area.minY; y < area.maxY; y += 1) {
      for (let x = area.minX; x < area.maxX; x += 1) {
        const cell = y * size + x;
        const own = slot(y) * GROUND_CELLS + slot(x);
        const texel = own * 4;
        opened[own] = cracksOpen(opened[own]!, cracked?.[cell] === 1, ground?.[cell] ?? 0, paintedCell[own] === cell ? since : undefined);
        paintedCell[own] = cell;
        data[texel] = Math.round(grassGreen(grass[cell]!, dry?.[cell]) * 255);
        data[texel + 1] = puddle?.[cell] === 1 ? 255 : 0;
        data[texel + 2] = Math.round(opened[own]! * 255);
        data[texel + 3] = ground === undefined ? 255 : Math.round(Math.min(1, Math.max(0, ground[cell]!)) * 255);
        sand[texel / 4] = Math.round((sands?.[cell] ?? 0) * 255);
        mud[texel / 4] = Math.round((earth?.[cell] ?? 0) * 255);
      }
    }
    field.needsUpdate = desert.needsUpdate = wetEarth.needsUpdate = true;
  }

  // The land's heights as drawn, over the cells drawn.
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
  function shapeLand(land: Land): void {
    over(land);
    for (let y = 0; y < GROUND_CELLS; y += 1) {
      for (let x = 0; x < GROUND_CELLS; x += 1) drawn[y * GROUND_CELLS + x] = land.height[(area.minY + y) * size + area.minX + x] ?? 0;
    }
    for (let y = 0; y < GROUND_CELLS; y += 1) {
      for (let i = 0; i < vertices; i += 1) {
        const { cells, by } = shares[i]!;
        const row = y * GROUND_CELLS;
        rows[y * vertices + i] = drawn[row + cells[0]]! * by[0] + drawn[row + cells[1]]! * by[1] + drawn[row + cells[2]]! * by[2] + drawn[row + cells[3]]! * by[3];
      }
    }
    const geometry = ground.geometry;
    const position = geometry.getAttribute("position") as Float32BufferAttribute;
    const facing = geometry.getAttribute("normal") as Float32BufferAttribute;
    const [at, faces] = [position.array, facing.array];
    for (let j = 0; j < vertices; j += 1) {
      const { cells, by } = shares[j]!;
      for (let i = 0; i < vertices; i += 1) {
        at[(j * vertices + i) * 3 + 1] = rows[cells[0] * vertices + i]! * by[0] + rows[cells[1] * vertices + i]! * by[1] + rows[cells[2] * vertices + i]! * by[2] + rows[cells[3] * vertices + i]! * by[3];
      }
    }
    // Each vertex faces up the slope's way.
    const step = 1 / LAND_VERTICES;
    for (let j = 0; j < vertices; j += 1) {
      const [above, below] = [Math.max(0, j - 1) * vertices, Math.min(vertices - 1, j + 1) * vertices];
      for (let i = 0; i < vertices; i += 1) {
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
    geometry.computeBoundingSphere();
  }

  // The sheet: each cell's middle at the water's surface where the meadow holds it open, else sunk under the ground, however wet: so
  // what looks like water is water, and drowns what stands in it (ADR-0046 D5). Where it meets the ground between them is the shore.
  function paintWater(land: Land): void {
    over(land);
    const geometry = water.geometry;
    const position = geometry.getAttribute("position") as Float32BufferAttribute;
    const colours = geometry.getAttribute("color") as Float32BufferAttribute;
    const colour = new Color();
    if (river !== undefined) runWater(river);
    if (land.mud !== undefined) stain(land, land.mud);
    const bog = swamp.image.data as Uint8Array;
    let turned = false;
    lieShore(land);
    for (let vertex = 0; vertex < GROUND_CELLS * GROUND_CELLS; vertex += 1) {
      const cell = (area.minY + Math.floor(vertex / GROUND_CELLS)) * size + area.minX + (vertex % GROUND_CELLS);
      const deep = land.depth[cell]!;
      position.setY(vertex, land.height[cell]! + (shore[vertex]! > 0 ? deep - shrinks(land, vertex) : SHELVES * shore[vertex]!));
      colour.copy(SHALLOW_WATER).lerp(GROUND_PALETTE.water, smooth(deep / WATER_BANDS[0])).lerp(DEEP_WATER, smooth((deep - WATER_BANDS[0]) / (WATER_BANDS[1] - WATER_BANDS[0])));
      const mud = stains[vertex]!;
      if (mud > 0) colour.lerp(MUDDY_WATER, MUDDY * Math.min(1, mud * 1.1));
      const swampy = land.swamp?.[cell] ?? 0;
      if (swampy > 0) colour.lerp(SWAMP_WATER, MURKY * smooth(swampy * 1.5));
      const texel = slot(area.minY + Math.floor(vertex / GROUND_CELLS)) * GROUND_CELLS + slot(cell % size);
      const shade = Math.round(swampy * 255);
      if (bog[texel] !== shade) [bog[texel], turned] = [shade, true];
      colours.setXYZ(vertex, colour.r, colour.g, colour.b);
    }
    if (turned) swamp.needsUpdate = true;
    between(land, position.array as Float32Array, colours.array as Float32Array);
    position.needsUpdate = colours.needsUpdate = true;
  }

  // How muddy the water is drawn at each vertex of the sheet: where none stands, as the muddiest water beside it, so its colour runs
  // on to the shore. Spread from the muddy cells alone, for there are few.
  const stains = new Float32Array(GROUND_CELLS * GROUND_CELLS);
  function stain(land: Land, mud: ArrayLike<number>): void {
    stains.fill(0);
    for (let y = 0; y < GROUND_CELLS; y += 1) {
      for (let x = 0; x < GROUND_CELLS; x += 1) {
        const cell = (area.minY + y) * size + area.minX + x;
        const muddy = mud[cell]!;
        if (muddy === 0) continue;
        stains[y * GROUND_CELLS + x] = muddy;
        for (let b = Math.max(0, y - 1); b <= Math.min(GROUND_CELLS - 1, y + 1); b += 1) {
          for (let a = Math.max(0, x - 1); a <= Math.min(GROUND_CELLS - 1, x + 1); a += 1) {
            if (land.open[(area.minY + b) * size + area.minX + a] !== 1) stains[b * GROUND_CELLS + a] = Math.max(stains[b * GROUND_CELLS + a]!, muddy);
          }
        }
      }
    }
  }

  // How much lower than it stands the river is drawn as it runs dry, so the last of it is a thin thread, not cells wide.
  function shrinks(land: Land, vertex: number): number {
    return river === undefined || Number.isNaN(downAt[vertex]!) ? 0 : RIVER_THINS * (1 - (land.riverLevel ?? 1)) ** 3;
  }

  // How far inside the water each cell's middle lies, over 0 in it and below 0 on dry land: the cells' own steps smoothed away, but no
  // cell ever put on the other side, so the shore is a soft line that keeps to the meadow's water.
  const shore = new Float32Array(GROUND_CELLS * GROUND_CELLS);
  const smoothing = new Float32Array(GROUND_CELLS * GROUND_CELLS);
  const wet = new Uint8Array(GROUND_CELLS * GROUND_CELLS);
  function lieShore(land: Land): void {
    const last = GROUND_CELLS - 1;
    for (let vertex = 0; vertex < wet.length; vertex += 1) {
      const cell = (area.minY + Math.floor(vertex / GROUND_CELLS)) * size + area.minX + (vertex % GROUND_CELLS);
      wet[vertex] = land.open[cell] === 1 && land.depth[cell]! > shrinks(land, vertex) ? 1 : 0;
      shore[vertex] = wet[vertex] === 1 ? 1 : -1;
    }
    for (let pass = 0; pass < SHORE_SMOOTHED; pass += 1) {
      for (let y = 0; y < GROUND_CELLS; y += 1) {
        const row = y * GROUND_CELLS;
        for (let x = 0; x < GROUND_CELLS; x += 1) smoothing[row + x] = (shore[row + (x === 0 ? 0 : x - 1)]! + 2 * shore[row + x]! + shore[row + (x === last ? last : x + 1)]!) / 4;
      }
      for (let y = 0; y < GROUND_CELLS; y += 1) {
        const [row, above, below] = [y * GROUND_CELLS, Math.max(0, y - 1) * GROUND_CELLS, Math.min(last, y + 1) * GROUND_CELLS];
        for (let x = 0; x < GROUND_CELLS; x += 1) shore[row + x] = (smoothing[above + x]! + 2 * smoothing[row + x]! + smoothing[below + x]!) / 4;
      }
    }
    for (let vertex = 0; vertex < wet.length; vertex += 1) shore[vertex] = wet[vertex] === 1 ? Math.max(SHORE_LEAST, shore[vertex]!) : Math.min(-SHORE_LEAST, shore[vertex]!);
  }

  // The sheet's vertices between the cells' middles: as the middles round each, but by the shore as far over the ground there or under
  // it as it lies inside the water, so the shore runs where that says, however steep the bank.
  function between(land: Land, at: Float32Array, colours: Float32Array): void {
    for (let k = 0; k < SHEET_BETWEEN.length; k += 4) {
      const vertex = GROUND_CELLS * GROUND_CELLS + k / 4;
      const [a, b, c, d] = [SHEET_BETWEEN[k]!, SHEET_BETWEEN[k + 1]!, SHEET_BETWEEN[k + 2]!, SHEET_BETWEEN[k + 3]!];
      const many = wet[a]! + wet[b]! + wet[c]! + wet[d]!;
      if (many === 0 || many === 4) at[vertex * 3 + 1] = (at[a * 3 + 1]! + at[b * 3 + 1]! + at[c * 3 + 1]! + at[d * 3 + 1]!) / 4;
      else at[vertex * 3 + 1] = landAt(land.height, size, at[vertex * 3]! + GROUND_CELLS / 2 + area.minX, at[vertex * 3 + 2]! + GROUND_CELLS / 2 + area.minY) + (SHELVES * (shore[a]! + shore[b]! + shore[c]! + shore[d]!)) / 4;
      // Under the ground on every side its colour is never seen.
      if (many > 0) for (let part = 0; part < 3; part += 1) colours[vertex * 3 + part] = (colours[a * 3 + part]! + colours[b * 3 + part]! + colours[c * 3 + part]! + colours[d * 3 + part]!) / 4;
    }
  }

  // Which way the river runs over the cells drawn: how far along its course each vertex of the sheet is, how far across it, and
  // how strongly it runs there. Worked out only for cells newly drawn.
  const runs = new Float64Array(GROUND_CELLS * GROUND_CELLS).fill(NaN);
  // And, by its banks, how far down the map the river is nearest: NaN further off.
  const downAt = new Float64Array(GROUND_CELLS * GROUND_CELLS).fill(NaN);
  function runWater(of: River): void {
    const course = water.geometry.getAttribute("course") as Float32BufferAttribute;
    let moved = false;
    for (let vertex = 0; vertex < GROUND_CELLS * GROUND_CELLS; vertex += 1) {
      const [x, y] = [area.minX + (vertex % GROUND_CELLS), area.minY + Math.floor(vertex / GROUND_CELLS)];
      if (runs[vertex] === y * size + x) continue;
      runs[vertex] = y * size + x;
      const { away, side, along, half, at } = of.near(x + 0.5, y + 0.5);
      downAt[vertex] = away < half + 1.6 ? at : NaN;
      const runsAt = smooth((half + 0.6 - away) / 0.9) * (1 + upMountains(at));
      // A stream runs down its own line to the river, till it is in it.
      const brook = runsAt > 0 ? undefined : of.brookNear(x + 0.5, y + 0.5);
      if (brook === undefined) course.setXYZ(vertex, along, side * away, runsAt);
      else course.setXYZ(vertex, brook.brook.joins - brook.along, brook.side * brook.away, smooth((brook.half + 0.9 - brook.away) / 0.9));
      moved = true;
    }
    if (!moved) return;
    const flows = course.array;
    for (let k = 0; k < SHEET_BETWEEN.length; k += 1) {
      const part = 3 * (GROUND_CELLS * GROUND_CELLS + Math.floor(k / 4));
      for (let of = 0; of < 3; of += 1) flows[part + of] = (k % 4 === 0 ? 0 : flows[part + of]!) + flows[SHEET_BETWEEN[k]! * 3 + of]! / 4;
    }
    course.needsUpdate = true;
  }

  return {
    scene,
    camera,
    ground,
    water,
    field,
    desert,
    wetEarth,
    swamp,
    footGreen,
    paths,
    ramp: bands(),
    resize,
    look,
    over,
    paintGrass,
    shapeLand,
    paintWater,
    run(seconds) {
      running.value = seconds;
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
const SAND_EDGE = 0.4;
const SWAMP_EDGE = 0.2;
// How close the wind's ripples lie on it, in radians a cell, and how much lighter and darker than the sand they are at the most.
const SAND_RIPPLES = 5;
const RIPPLE_SHADE = 0.075;
// How much lighter or darker a point of the sand is drawn for the wind's ripples (ADR-0051 D8): long, wavering, faint swells
// that fade out and in again over the land. And the shader's own sum.
export function sandRipple(x: number, z: number): number {
  const blown = x * 0.55 + z + 0.45 * Math.sin(x * 0.9 - z * 0.35) + 0.2 * Math.sin(x * 2.3 + z * 0.8);
  return RIPPLE_SHADE * Math.sin(blown * SAND_RIPPLES) * (0.5 + 0.5 * Math.sin(x * 0.37 + 1.4 * Math.sin(z * 0.29)));
}
const RIPPLE_GLSL = /* glsl */ `
float sandRipple(vec2 p) {
  float blown = p.x * 0.55 + p.y + 0.45 * sin(p.x * 0.9 - p.y * 0.35) + 0.2 * sin(p.x * 2.3 + p.y * 0.8);
  return ${RIPPLE_SHADE.toFixed(3)} * sin(blown * ${SAND_RIPPLES.toFixed(1)}) * (0.5 + 0.5 * sin(p.x * 0.37 + 1.4 * sin(p.y * 0.29)));
}
`;
export function sandiness(desert: number, drift: number): number {
  return smooth((desert * (1 + SAND_EDGE) - drift / BROWNING) / SAND_EDGE);
}
function smooth(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

// How much lighter or darker a slope is drawn for each step its facing turns to or from the sun (the cosine's change
// from flat ground's).
const HILLSHADE = 1.6;
// How many times over the shore's line is smoothed; how far inside the water, or out of it, a cell's middle lies at the least; and how
// far over or under the ground the sheet stands by the shore for how far inside it is.
const SHORE_SMOOTHED = 2;
const SHORE_LEAST = 0.12;
const SHELVES = 0.4;
const RIVER_THINS = 0.05;
// How far either side of the river's banks its bed's picture tells how far off they are, in cells.
const BED_SEEN = 2;
// How far (x, y) lies inside the river's banks, as that picture holds it: a half at the bank, 1 well inside and 0 well out.
export function bedAt(river: River, x: number, y: number): number {
  const { away, half } = river.near(x, y);
  return Math.min(1, Math.max(0, 0.5 + (half - away) / (2 * BED_SEEN)));
}
// The bare ground as the ground's shader reads it, a texel every eighth of a cell over the cells drawn: red the river's bed
// (bedAt), green the dirt patches, blue the drift browning ground goes dirt by, alpha the mountains' rock (river.ts's rockAt).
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

// The net of cracks as the ground's shader reads it.
function crackPicture(): DataTexture {
  const texture = new DataTexture(crackNet([SUN_FROM.x, SUN_FROM.z]), NET_TEXELS, NET_TEXELS, RGBAFormat);
  texture.wrapS = texture.wrapT = RepeatWrapping;
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

// A cell's own number, from its low corner in world cells.
function cellKey(left: number, top: number): number {
  return (top + 4096) * 8192 + left + 4096;
}

// The water's sheet: a vertex at each cell's middle, row by row, each coloured by how deep the water stands there; then those between
// (SHEET_BETWEEN: the four cells' middles round each, or two of them twice), one half way to each next middle and one at the middle of each square of four;
// and eight triangles to each square, round its middle.
const SHEET_BETWEEN = sheetBetween();
function sheetBetween(): Int32Array {
  const round: number[] = [];
  const [cells, last] = [GROUND_CELLS, GROUND_CELLS - 1];
  for (let j = 0; j < cells; j += 1) for (let i = 0; i < last; i += 1) round.push(j * cells + i, j * cells + i + 1, j * cells + i, j * cells + i + 1);
  for (let j = 0; j < last; j += 1) for (let i = 0; i < cells; i += 1) round.push(j * cells + i, (j + 1) * cells + i, j * cells + i, (j + 1) * cells + i);
  for (let j = 0; j < last; j += 1) for (let i = 0; i < last; i += 1) round.push(j * cells + i, j * cells + i + 1, (j + 1) * cells + i, (j + 1) * cells + i + 1);
  return Int32Array.from(round);
}
function waterSheet(): BufferGeometry {
  const half = GROUND_CELLS / 2;
  const positions: number[] = [];
  for (let j = 0; j < GROUND_CELLS; j += 1) for (let i = 0; i < GROUND_CELLS; i += 1) positions.push(i + 0.5 - half, -SHELVES, j + 0.5 - half);
  for (let k = 0; k < SHEET_BETWEEN.length; k += 4) {
    const round = [...SHEET_BETWEEN.subarray(k, k + 4)];
    for (const part of [0, 1, 2]) positions.push(round.reduce((sum, near) => sum + positions[near * 3 + part]!, 0) / 4);
  }
  const index: number[] = [];
  const [across, down, middle] = [GROUND_CELLS * GROUND_CELLS, GROUND_CELLS * (2 * GROUND_CELLS - 1), GROUND_CELLS * (3 * GROUND_CELLS - 2)];
  for (let j = 0; j + 1 < GROUND_CELLS; j += 1) {
    for (let i = 0; i + 1 < GROUND_CELLS; i += 1) {
      const from = j * GROUND_CELLS + i;
      const top = across + j * (GROUND_CELLS - 1) + i;
      // Round its edge, against the clock as seen from over it.
      const round = [from, down + from, from + GROUND_CELLS, top + GROUND_CELLS - 1, from + GROUND_CELLS + 1, down + from + 1, from + 1, top];
      round.forEach((vertex, k) => index.push(middle + j * (GROUND_CELLS - 1) + i, vertex, round[(k + 1) % round.length]!));
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("normal", new Float32BufferAttribute(positions.map((_, k) => (k % 3 === 1 ? 1 : 0)), 3));
  geometry.setAttribute("color", new Float32BufferAttribute(new Float32Array(positions.length), 3));
  geometry.setAttribute("course", new Float32BufferAttribute(new Float32Array(positions.length), 3));
  geometry.setIndex(index);
  return geometry;
}

// The water: flat colours by its depth, and where the river runs, soft pale streaks drifting down it, so she sees which way it
// goes; more and whiter in the mountains, where it runs steep.
function waterMaterial(running: { value: number }): MeshLambertMaterial {
  const material = new MeshLambertMaterial({ vertexColors: true });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.running = running;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute vec3 course;\nvarying vec3 vCourse;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvCourse = course;");
    shader.fragmentShader = shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vCourse;\nuniform float running;").replace(
      "#include <color_fragment>",
      /* glsl */ `#include <color_fragment>
      if (vCourse.z > 0.0) {
        float along = vCourse.x - running * (0.7 + 0.5 * vCourse.z);
        float across = vCourse.y + 0.25 * sin(along * 0.8) + 0.12 * sin(along * 1.9 + 1.3);
        // Long, thin and uneven: three sizes of streak over one another, thick in one stretch and thin in the next.
        float streaks = sin(across * 7.3 + 1.1 * sin(along * 0.43)) * sin(along * 0.95 + across * 2.9) + 0.6 * sin(across * 12.7 + 2.0) * sin(along * 1.7 - across * 3.1) + 0.35 * sin(along * 0.31 + across * 1.3);
        float white = smoothstep(0.88, 1.2, streaks);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.72, 0.86, 0.95), (0.14 + 0.2 * vCourse.z) * white * min(1.0, vCourse.z));
      }`,
    );
  };
  material.customProgramCacheKey = () => "little-forest-water";
  return material;
}

// The ground: the painted grass lit by its own normal map and the game's light, receiving shadows, tinted cell by cell
// by the meadow's field (smoothly, as the field is sampled between cells), bare dirt wherever its ground has browned,
// their edges broken up by the strokes, paling to sand across the land's far rim.
function groundMaterial(colour: Texture, normal: Texture, field: DataTexture, paths: DataTexture, desert: DataTexture, wetEarth: DataTexture, swamp: DataTexture, cracks: DataTexture, footGreen: FootGreen): MeshLambertMaterial {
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
      groundBaked: { value: CRACKED_COLOUR },
      groundDesert: { value: desert },
      groundWetEarth: { value: wetEarth },
      groundSwamp: { value: swamp },
      groundFootGreen: { value: footGreen.texture },
      footGreenShown: footGreen.shown,
      wetMud: { value: tint(MUD_COLOUR) },
      swampMud: { value: tint(BOG_COLOUR) },
      swampMoss: { value: tint(MOSS_COLOUR) },
      groundCracks: { value: cracks },
      riverGravel: { value: tint(GRAVEL_COLOUR) },
      mountainRock: { value: tint(ROCK_COLOUR) },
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
          "uniform sampler2D groundWetEarth;",
          "uniform sampler2D groundSwamp;",
          "uniform sampler2D groundFootGreen;",
          "uniform bool footGreenShown;",
          "uniform vec3 wetMud;",
          "uniform vec3 swampMud;",
          "uniform vec3 swampMoss;",
          "uniform vec3 desertSand;",
          "uniform sampler2D groundCracks;",
          "uniform vec3 riverGravel;",
          "uniform vec3 mountainRock;",
          CRACKS_GLSL,
          RIPPLE_GLSL,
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
        // Dried, the grass pales to straw but keeps its strokes.
        vec3 grass = mix(groundStraw * paintLuma, paint, lush);
        vec4 bareGround = texture2D(groundPaths, meadowUv);
        float jitter = paintLuma - ${PAINT_LUMA.toFixed(4)};
        // The living ground: a dirt patch shows until its ground is greened; browning ground goes dirt where its drift
        // stands above how green it is. Their edges are broken up by the strokes.
        float dirtPatch = smoothstep(0.15, 0.85, bareGround.g + jitter * 1.2) * (1.0 - smoothstep(${(BROWNING + 0.05).toFixed(2)}, ${PATCH_GREEN.toFixed(2)}, field.a));
        float bare = max(dirtPatch, smoothstep(field.a, field.a + ${BROWN_EDGE.toFixed(2)}, bareGround.b + jitter * 0.5));
        grass = mix(grass, groundDirt * paintLuma, bare * 0.9);
        // The rim's sand, its inner edge broken up by the strokes.
        float sand = smoothstep(0.0, 0.8, vRim + (paintLuma - ${PAINT_LUMA.toFixed(4)}) * 1.4);
        grass = mix(grass, groundSand * (0.85 + 0.5 * paintLuma), sand);
        // Ground gone dry: it bakes pale and creases softly, each plate of it hardly its own shade.
        vec4 net = texture2D(groundCracks, vGround / ${NET_CELLS.toFixed(1)});
        float crack = crackAt(field.b, net.r, net.b, bareGround.b / ${BROWNING.toFixed(2)});
        vec3 bakedGround = groundBaked * (0.95 + 0.5 * paintLuma) * (1.0 + 0.2 * (net.g - 0.5)) * (1.0 - ${CRACK_DARKENS.toFixed(2)} * crack);
        grass = mix(grass, bakedGround, smoothstep(0.0, 1.0, field.b));
        // Swamp: wet mud coming in over the grass by its drift, in ragged blobs, moss creeping over it from the higher spots.
        float drift = bareGround.b / ${BROWNING.toFixed(2)};
        float boggy = smoothstep(0.0, ${SWAMP_EDGE.toFixed(2)}, texture2D(groundSwamp, meadowUv).r * ${(1 + SWAMP_EDGE).toFixed(2)} - drift * 0.8 - jitter * 0.4);
        float moss = smoothstep(0.32, 0.68, 0.5 + 0.3 * sin(vGround.x * 2.7 + 1.3 * sin(vGround.y * 1.9)) * sin(vGround.y * 2.3 + 0.8) + 0.2 * sin(vGround.x * 6.1 - vGround.y * 4.7) + jitter);
        grass = mix(grass, mix(swampMud, swampMoss, moss) * paintLuma * 0.82, 0.88 * boggy);
        // Desert: warm sand coming in softly over the baked earth, blown into faint ripples.
        float sandy = texture2D(groundDesert, meadowUv).r * ${(1 + SAND_EDGE).toFixed(2)} - (bareGround.b + jitter * 0.3) / ${BROWNING.toFixed(2)};
        sandy = smoothstep(0.0, ${SAND_EDGE.toFixed(2)}, sandy);
        vec3 desertGround = desertSand * (0.88 + 0.25 * paintLuma + sandRipple(vGround));
        grass = mix(grass, desertGround, sandy);
        // Rain darkens the recovering sand to wet earth; the mud fades as the first green washes over it.
        float muddy = texture2D(groundWetEarth, meadowUv).r;
        grass = mix(grass, wetMud * (0.92 + 0.16 * paintLuma), 0.88 * muddy);
        // The green at her feet as she walks, and fading behind her, its edge broken up by the strokes.
        if (footGreenShown) {
          float footGreen = texture2D(groundFootGreen, meadowUv).r;
          grass = mix(grass, paint, 0.9 * smoothstep(0.0, 0.9, footGreen + jitter * 0.8 * step(0.004, footGreen)));
        }
        // Soaked ground (a puddle the meadow holds) darkens; the water itself stands in its own sheet.
        grass *= 1.0 - 0.18 * field.g;
        // The mountains' stone, breaking through the grass in ragged slabs, more of it the higher.
        float rock = smoothstep(0.0, 0.1, bareGround.a * 1.35 - 0.25 - bareGround.b * 0.75 - jitter * 0.4);
        vec3 slabs = texture2D(groundCracks, vGround / ${(NET_CELLS * 2.3).toFixed(1)}).rgb;
        grass = mix(grass, mountainRock * (0.35 * paintLuma + 0.65 * ${PAINT_LUMA.toFixed(4)}) * (0.8 + 0.4 * slabs.g), rock);
        // The river's bed: gravel between its banks, each stone its own shade, and a line of wet earth along them.
        float bed = bareGround.r + jitter * 0.05;
        vec3 stones = texture2D(groundCracks, vGround / ${(NET_CELLS / 3).toFixed(2)}).rgb;
        grass = mix(grass, groundDirt * paintLuma * 0.72, 0.85 * smoothstep(0.42, 0.45, bed));
        grass = mix(grass, riverGravel * (0.4 * paintLuma + 0.6 * ${PAINT_LUMA.toFixed(4)}) * (0.72 + 0.5 * stones.g), smoothstep(0.49, 0.53, bed));
        // The land's shape (research_d7bf9e6fe83a (a)), in flat bands: earthier on its steeper sides and bare earth on
        // the steepest. Low ground keeps its grass, with nothing marking it as dug (ADR-0040 D1).
        float up = normalize(vLand).y;
        float earth = max(0.5 * (1.0 - smoothstep(0.88, 0.9, up)), 1.0 - smoothstep(0.75, 0.77, up));
        grass = mix(grass, groundDirt * paintLuma, earth * 0.9);
        // And a hill's or a hollow's sides softly lighter where they turn to the low sun and darker where they turn from
        // it (hillshading), so a raise reads as a hill.
        float toSun = dot(normalize(vLand), vec3(${towardSun().toArray().map((v) => v.toFixed(4)).join(", ")})) - ${towardSun().y.toFixed(4)};
        grass *= 1.0 + clamp(toSun * ${HILLSHADE.toFixed(2)}, -0.3, 0.15);
        diffuseColor.rgb *= grass;
        `,
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `
        vec3 groundFacing = normalize(normalize(vLand) + 0.8 * (texture2D(groundNormal, tileUv).xyz * 2.0 - 1.0 - vec3(0.0, 1.0, 0.0)));
        normal = normalize((viewMatrix * vec4(groundFacing, 0.0)).xyz);
        `,
      );
  };
  material.customProgramCacheKey = () => "little-forest-ground";
  return material;
}
