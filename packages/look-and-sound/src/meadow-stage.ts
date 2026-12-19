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

import { dirtAt } from "@little-forest/meadow/dirt";
export { dirtAt };
import { BROWNING, GRASS_FLOOR } from "@little-forest/meadow/meadow";
import { heightAt, waterDistance, type WaterBody } from "@little-forest/meadow/water";

import { islandTopGeometry } from "./island.ts";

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
// The water she makes (ADR-0032) deepens from the palette's water at its edge to this in its middle, the blue of the
// water control's picture.
const DEEP_WATER = new Color("#3f86c4");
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
  // green a puddle, blue cracked ground, alpha how green its ground is (ADR-0032: brown dirt 0 to lush green 1).
  readonly field: DataTexture;
  // The bare ground as the shader reads it, an eighth of a cell a texel (bareGround), its alpha how far each texel lies
  // from the water she made (waterDistanceDrawn).
  readonly paths: DataTexture;
  // The light ramp the game's toon-shaded live things wear.
  readonly ramp: Texture;
  resize(width: number, height: number): void;
  // Paints each ground cell by its grass biomass, row by row (cell = j * GROUND_CELLS + i), as the meadow holds it,
  // and as water where it holds a puddle, as baked earth where its ground is cracked, as brown dirt as far as its ground
  // has browned (all green, given no ground).
  paintGrass(grass: ArrayLike<number>, puddle?: ArrayLike<number>, cracked?: ArrayLike<number>, ground?: ArrayLike<number>): void;
  // Draws the water from its own shapes, smoothly (the stream, the ponds and rivers she made and the rain's pools): the
  // water, its muddy edge and the lush grass round it.
  paintWater(waters: readonly WaterBody[]): void;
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

  // Each body's drawing, worked out once: the water that stays (the stream, hers) is drawn again from it as the rain's
  // pools come and go.
  const shapes = new WeakMap<WaterBody, { row: number; column: number; columns: number; shades: Uint8Array }>();
  function shapeOf(body: WaterBody, side: number): { row: number; column: number; columns: number; shades: Uint8Array } {
    let shape = shapes.get(body);
    if (shape !== undefined) return shape;
    let [minX, minY, maxX, maxY] = [Infinity, Infinity, -Infinity, -Infinity];
    for (let k = 0; k + 1 < body.points.length; k += 2) {
      [minX, maxX] = [Math.min(minX, body.points[k]!), Math.max(maxX, body.points[k]!)];
      [minY, maxY] = [Math.min(minY, body.points[k + 1]!), Math.max(maxY, body.points[k + 1]!)];
    }
    const reach = body.radius + WATER_DRAWN_REACH;
    const [row, column] = [Math.max(0, Math.floor((minY - reach) * PATH_TEXELS)), Math.max(0, Math.floor((minX - reach) * PATH_TEXELS))];
    const [rows, columns] = [Math.max(0, Math.min(side, Math.ceil((maxY + reach) * PATH_TEXELS)) - row), Math.max(0, Math.min(side, Math.ceil((maxX + reach) * PATH_TEXELS)) - column)];
    const shades = new Uint8Array(rows * columns);
    for (let j = 0; j < rows; j += 1) {
      for (let i = 0; i < columns; i += 1) shades[j * columns + i] = Math.round(waterShade(waterDistance([body], (column + i + 0.5) / PATH_TEXELS, (row + j + 0.5) / PATH_TEXELS)) * 255);
    }
    shape = { row, column, columns, shades };
    shapes.set(body, shape);
    return shape;
  }

  function paintWater(waters: readonly WaterBody[]): void {
    const data = paths.image.data as Uint8Array;
    const side = paths.image.width;
    for (let texel = 3; texel < data.length; texel += 4) data[texel] = 0;
    for (const body of waters) {
      const { row, column, columns, shades } = shapeOf(body, side);
      for (let k = 0; k < shades.length; k += 1) {
        const texel = ((row + Math.floor(k / columns)) * side + column + (k % columns)) * 4 + 3;
        data[texel] = Math.max(data[texel]!, shades[k]!);
      }
    }
    paths.needsUpdate = true;
  }

  return { scene, camera, ground, field, paths, ramp: bands(), resize, paintGrass, paintWater };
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

// How far from the water she made the ground's texture tells, in cells either way of its edge; and how a distance is
// held there, 0 to 1 (0 at the reach and beyond, 1/2 at the edge, more inside), and read back.
const WATER_DRAWN_REACH = 2;
function waterShade(distance: number): number {
  return Math.min(1, Math.max(0, 0.5 - distance / (2 * WATER_DRAWN_REACH)));
}
export function waterDistanceDrawn(shade: number): number {
  return (0.5 - shade / 255) * 2 * WATER_DRAWN_REACH;
}

// The land's gentle heights (ADR-0038 D5), drawn subtly so the forest still reads as flat ground: the ground a touch
// darker in its hollows and lighter on its rises, by HOLLOW_LIGHT for each step of height from the land's middling
// height, and a touch lighter where it slopes toward the low sun, darker where it slopes away, by SLOPE_LIGHT for each
// step of height a cell. Held in the bare ground's texture as LIGHT_LOW to LIGHT_LOW + LIGHT_SPAN.
const HOLLOW_LIGHT = 0.12;
const MIDDLING_HEIGHT = 0.45;
const SLOPE_LIGHT = 0.35;
const LIGHT_LOW = 0.85;
const LIGHT_SPAN = 0.3;
// How the land's light falls at (x, z), in world cells: 1 on flat ground of middling height.
export function landLight(x: number, z: number): number {
  const step = 0.25;
  const [slopeX, slopeZ] = [(heightAt(x + step, z) - heightAt(x - step, z)) / (2 * step), (heightAt(x, z + step) - heightAt(x, z - step)) / (2 * step)];
  const light = 1 + HOLLOW_LIGHT * (heightAt(x, z) - MIDDLING_HEIGHT) - SLOPE_LIGHT * (slopeX * SUN_FROM.x + slopeZ * SUN_FROM.z);
  return Math.min(LIGHT_LOW + LIGHT_SPAN, Math.max(LIGHT_LOW, light));
}
export function landLightDrawn(shade: number): number {
  return LIGHT_LOW + (LIGHT_SPAN * shade) / 255;
}

// The bare ground as the ground's shader reads it, a texel every eighth of a cell over the meadow: red the land's
// light (landLight), green the dirt patches, blue the drift browning ground goes dirt by, alpha the water (paintWater).
const PATH_TEXELS = 8;
function bareGround(): DataTexture {
  const side = GROUND_CELLS * PATH_TEXELS;
  const half = GROUND_CELLS / 2;
  const data = new Uint8Array(side * side * 4);
  for (let row = 0; row < side; row += 1) {
    for (let column = 0; column < side; column += 1) {
      const [x, z] = [(column + 0.5) / PATH_TEXELS - half, (row + 0.5) / PATH_TEXELS - half];
      const texel = (row * side + column) * 4;
      data[texel] = Math.round(((landLight(x, z) - LIGHT_LOW) / LIGHT_SPAN) * 255);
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
      groundWater: { value: GROUND_PALETTE.water },
      groundBaked: { value: GROUND_PALETTE.baked },
      groundDeep: { value: DEEP_WATER },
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
          "uniform vec3 groundDeep;",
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
        grass = mix(grass, groundWater * (0.9 + 0.3 * paintLuma), field.g * 0.88);
        // The water she made, from its own shape: lush grass round it, a thin muddy edge, then water deepening to its
        // middle, the edge broken up a little by the strokes.
        float shore = (0.5 - bareSample.a) * ${(2 * WATER_DRAWN_REACH).toFixed(1)} + jitter * 0.4;
        grass = mix(grass, paint * 0.95, (1.0 - smoothstep(0.2, 1.4, shore)) * step(0.0005, bareSample.a));
        grass = mix(grass, groundDirt * paintLuma * 0.8, (1.0 - smoothstep(0.02, 0.2, shore)) * 0.7);
        float openWater = 1.0 - smoothstep(-0.07, 0.0, shore);
        grass = mix(grass, mix(groundWater * 1.05, groundDeep * 0.85, smoothstep(-0.1, -0.9, shore)), openWater);
        // The lie of the land: its hollows and slopes, subtly, on the ground but not on the water.
        grass *= mix(${LIGHT_LOW.toFixed(2)} + ${LIGHT_SPAN.toFixed(2)} * bareSample.r, 1.0, openWater);
        diffuseColor.rgb *= grass;
        `,
      )
      .replace(
        "#include <normal_fragment_maps>",
        /* glsl */ `
        vec3 groundFacing = normalize(mix(vec3(0.0, 1.0, 0.0), texture2D(groundNormal, tileUv).xyz * 2.0 - 1.0, 0.8 * (1.0 - max(field.g, openWater))));
        normal = normalize((viewMatrix * vec4(groundFacing, 0.0)).xyz);
        `,
      );
  };
  material.customProgramCacheKey = () => "little-forest-ground";
  return material;
}
