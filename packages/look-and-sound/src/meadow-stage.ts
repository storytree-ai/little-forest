/// <reference types="vite/client" />
import {
  Color,
  DataTexture,
  DirectionalLight,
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

import { forestGap } from "@little-forest/animals/gap";
import { GRASS_FLOOR } from "@little-forest/meadow/meadow";

import { ISLAND_HALF, islandTopGeometry } from "./island.ts";

// storytree 0.2's forest camera: orthographic, looking down at a fixed 50 degrees from a fixed side. She never turns,
// pans or zooms it.
export const ELEVATION_DEGREES = 50;
export const AZIMUTH_DEGREES = 45;

// How many meadow cells the wider side of the screen shows (ADR-0030 D4; ADR-0033 D1 set 18, ADR-0032 D1 pulls it out
// further). 22 shows her patch as a section of a wider forest with room for one spirit to keep it: on her tablet's
// 1280x800 the whole glade, the way in through the gap and about four cells of forest beyond the glade's side corners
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

// The ground's colours, from Mick's two pictures: grass grazed or dried to straw, worn dirt paths, the pale sand at the
// island's rim, water standing in a puddle and ground baked and cracked by drought. The art factory's palette holds the
// same (palette.json's "meadow"), kept equal by a test.
export const GROUND_PALETTE = {
  straw: new Color("#cfc48c"),
  dirt: new Color("#a89683"),
  sand: new Color("#d3cbb0"),
  water: new Color("#5fa3d9"),
  baked: new Color("#efe3b8"),
} as const;
// Bare ground, on the paths and in the dirt patches: the worn dirt warmed a little toward the kit's bark (palette.json's
// kit-bark), so it reads as brown earth beside the grass.
const BARE_COLOUR = GROUND_PALETTE.dirt.clone().lerp(new Color("#7b4a37"), 0.3);
export const PUDDLE_COLOUR = GROUND_PALETTE.water;
export const CRACKED_COLOUR = GROUND_PALETTE.baked;
// Beyond the land, never seen under the fixed camera: a pale, quiet haze.
export const BACKDROP = new Color("#e4ebe1");

export interface GroundPictures {
  readonly colour: Texture;
  readonly normal: Texture;
}

export interface MeadowStage {
  readonly scene: Scene;
  readonly camera: OrthographicCamera;
  readonly ground: Mesh;
  // The meadow's state as the ground's shader reads it, a texel a cell: red how far its grass has greened (greening),
  // green a puddle, blue cracked ground.
  readonly field: DataTexture;
  // The light ramp the game's toon-shaded live things wear.
  readonly ramp: Texture;
  resize(width: number, height: number): void;
  // Paints each ground cell by its grass biomass, row by row (cell = j * GROUND_CELLS + i), as the meadow holds it,
  // and as water where it holds a puddle, as baked earth where its ground is cracked.
  paintGrass(grass: ArrayLike<number>, puddle?: ArrayLike<number>, cracked?: ArrayLike<number>): void;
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

  const ground = new Mesh(islandTopGeometry(), groundMaterial(colour, normal, field, wornPaths()));
  ground.receiveShadow = true;
  scene.add(ground);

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

  function paintGrass(grass: ArrayLike<number>, puddle?: ArrayLike<number>, cracked?: ArrayLike<number>): void {
    if (grass.length !== GROUND_CELLS * GROUND_CELLS) throw new RangeError(`the meadow has ${grass.length} cells, the ground ${GROUND_CELLS ** 2}`);
    const data = field.image.data as Uint8Array;
    for (let cell = 0; cell < grass.length; cell += 1) {
      data[cell * 4] = Math.round(greening(grass[cell]!) * 255);
      data[cell * 4 + 1] = puddle?.[cell] === 1 ? 255 : 0;
      data[cell * 4 + 2] = cracked?.[cell] === 1 ? 255 : 0;
      data[cell * 4 + 3] = 255;
    }
    field.needsUpdate = true;
  }

  return { scene, camera, ground, field, ramp: bands(), resize, paintGrass };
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

// The worn path: the animals' way in, from the forest beyond through the gap, fading a few cells into
// the glade. How worn the ground is at a point, 0 to 1, in world cells.
const WAY: [number, number, number][] = (() => {
  const gap = forestGap(GROUND_CELLS);
  const [gx, gz] = [gap.x - GROUND_CELLS / 2, gap.y - GROUND_CELLS / 2];
  // Points along it, in world cells, each with its wear.
  return [
    [gx + 3.2, gz - 0.4, 0],
    [gx + 1.4, gz + 0.1, 0.55],
    [gx, gz, 0.85],
    [gx - 1.6, gz - 0.2, 1],
    [gx - 3.1, gz + 0.7, 1],
    [gx - 4.4, gz + 2.1, 1],
    [gx - 6.5, gz + 3, 1],
  ];
})();
export function wornAt(x: number, z: number): number {
  let worn = 0;
  for (let k = 0; k + 1 < WAY.length; k += 1) {
    const [ax, az, aw] = WAY[k]!;
    const [bx, bz, bw] = WAY[k + 1]!;
    const [dx, dz] = [bx - ax, bz - az];
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    const off = Math.hypot(x - ax - t * dx, z - az - t * dz);
    // A ragged edge: the path's width drifts along it.
    const width = 0.42 + 0.12 * Math.sin(x * 2.3 + z * 1.7) + 0.06 * Math.sin(x * 7.1 - z * 5.3);
    const edge = Math.min(1, Math.max(0, (width - off) / 0.35));
    worn = Math.max(worn, edge * edge * (3 - 2 * edge) * (aw + (bw - aw) * t));
  }
  return worn;
}

// Natural dirt patches among the grass (ADR-0032 D1): bare brown ground, in the glade and through the forest, that she
// will green later. Set out once on a jittered grid over the land, a ragged blob at most of its points, so where they
// lie never depends on the meadow's seed. Each is [x, z, its two reaches in cells, its turn, its edge's phase].
const DIRT_SPACING = 4.2;
const DIRT_PATCHES: [number, number, number, number, number, number][] = (() => {
  let state = 20261217;
  const random = () => ((state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 4294967296);
  const patches: [number, number, number, number, number, number][] = [];
  for (let gx = -ISLAND_HALF; gx <= ISLAND_HALF; gx += DIRT_SPACING) {
    for (let gz = -ISLAND_HALF; gz <= ISLAND_HALF; gz += DIRT_SPACING) {
      const [x, z, keep] = [gx + random() * DIRT_SPACING, gz + random() * DIRT_SPACING, random()];
      const reach = 0.7 + random() * 1.1;
      const [stretch, turn, phase] = [0.6 + random() * 0.8, random() * Math.PI, random() * Math.PI * 2];
      if (keep < 0.7) patches.push([x, z, reach * stretch, reach / stretch, turn, phase]);
    }
  }
  return patches;
})();
// How much a point is dirt patch, 0 grass to 1 bare, in world cells.
export function dirtAt(x: number, z: number): number {
  let dirt = 0;
  for (const [px, pz, rx, rz, turn, phase] of DIRT_PATCHES) {
    const [dx, dz] = [x - px, z - pz];
    if (Math.abs(dx) > 3 || Math.abs(dz) > 3) continue;
    const [u, v] = [dx * Math.cos(turn) + dz * Math.sin(turn), dz * Math.cos(turn) - dx * Math.sin(turn)];
    const angle = Math.atan2(v / rz, u / rx);
    // A ragged edge: its reach drifts round it, and in and out along the ground.
    const ragged = 0.2 * Math.sin(angle * 3 + phase) + 0.1 * Math.sin(angle * 7 + phase * 2) + 0.07 * Math.sin(x * 3.1 + z * 2.3);
    const edge = Math.min(1, Math.max(0, (1 + ragged - Math.hypot(u / rx, v / rz)) / 0.3));
    dirt = Math.max(dirt, edge * edge * (3 - 2 * edge));
  }
  return dirt;
}

// How bare the ground is at a point, 0 to 1: worn along the path or a dirt patch.
export function bareAt(x: number, z: number): number {
  return Math.max(wornAt(x, z), dirtAt(x, z));
}

// The bare ground, worn paths and dirt patches, as the ground's shader reads it, a texel every eighth of a cell over the
// meadow.
const PATH_TEXELS = 8;
function wornPaths(): DataTexture {
  const side = GROUND_CELLS * PATH_TEXELS;
  const half = GROUND_CELLS / 2;
  const data = new Uint8Array(side * side);
  for (let row = 0; row < side; row += 1) {
    for (let column = 0; column < side; column += 1) data[row * side + column] = Math.round(bareAt((column + 0.5) / PATH_TEXELS - half, (row + 0.5) / PATH_TEXELS - half) * 255);
  }
  const texture = new DataTexture(data, side, side, RedFormat);
  texture.magFilter = LinearFilter;
  texture.minFilter = LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

// The ground: the painted grass lit by its own normal map and the game's light, receiving shadows, tinted cell by cell
// by the meadow's field (smoothly, as the field is sampled between cells), bare dirt along the paths and in its patches,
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
      groundWater: { value: GROUND_PALETTE.water },
      groundBaked: { value: GROUND_PALETTE.baked },
    });
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float rim;\nvarying vec2 vGround;\nvarying float vRim;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvGround = (modelMatrix * vec4(transformed, 1.0)).xz;\nvRim = rim;");
    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        [
          "#include <common>",
          "varying vec2 vGround;",
          "varying float vRim;",
          "uniform sampler2D groundPaint;",
          "uniform sampler2D groundNormal;",
          "uniform sampler2D groundField;",
          "uniform sampler2D groundPaths;",
          "uniform vec3 groundStraw;",
          "uniform vec3 groundDirt;",
          "uniform vec3 groundSand;",
          "uniform vec3 groundWater;",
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
        float bare = smoothstep(0.15, 0.85, texture2D(groundPaths, meadowUv).r + (paintLuma - ${PAINT_LUMA.toFixed(4)}) * 1.2);
        grass = mix(grass, groundDirt * paintLuma, bare * 0.9);
        // The rim's sand, its inner edge broken up by the strokes.
        float sand = smoothstep(0.0, 0.8, vRim + (paintLuma - ${PAINT_LUMA.toFixed(4)}) * 1.4);
        grass = mix(grass, groundSand * (0.85 + 0.5 * paintLuma), sand);
        grass = mix(grass, groundBaked * 1.12, field.b);
        grass = mix(grass, groundWater * (0.9 + 0.3 * paintLuma), field.g * 0.88);
        diffuseColor.rgb *= grass;
        `,
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `
        vec3 groundFacing = normalize(mix(vec3(0.0, 1.0, 0.0), texture2D(groundNormal, tileUv).xyz * 2.0 - 1.0, 0.8 * (1.0 - field.g)));
        normal = normalize((viewMatrix * vec4(groundFacing, 0.0)).xyz);
        `,
      );
  };
  material.customProgramCacheKey = () => "little-forest-ground";
  return material;
}
