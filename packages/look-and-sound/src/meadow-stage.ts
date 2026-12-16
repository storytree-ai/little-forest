import {
  BufferGeometry,
  Color,
  DataTexture,
  DirectionalLight,
  Float32BufferAttribute,
  HemisphereLight,
  Mesh,
  MeshToonMaterial,
  NearestFilter,
  OrthographicCamera,
  RedFormat,
  Scene,
  Vector3,
} from "three";

import { GRASS_FLOOR } from "@little-forest/meadow/meadow";

// storytree 0.2's forest camera: orthographic, looking down at a fixed 50 degrees from a fixed side. She never turns,
// pans or zooms it.
export const ELEVATION_DEGREES = 50;
export const AZIMUTH_DEGREES = 45;

// How many meadow cells the wider side of the screen shows. 14 makes a rabbit-sized thing (RABBIT_CELLS long) about
// 68 CSS px on a 1280x800 screen: big enough to see and tap (the research spike's 24 made it about 25 px).
export const CELLS_ACROSS = 14;
export const RABBIT_CELLS = 0.75;

// The grass reaches well past the framed meadow, so no screen shape ever shows its edge.
export const GROUND_CELLS = 48;

// Banded flat greens in the spirit of 0.2's look: a few exact shades, chosen in soft patches.
const GREENS = ["#6fa83a", "#7fb845", "#8fc653", "#a1d264"].map((hex) => new Color(hex));
const JITTER = 0.08;

// The grass field's ladder by biomass, from grazed or dried straw to lush green: a few exact shades, so the meadow
// reads in bands rather than a smooth gradient.
const GRASS_LADDER = ["#d9cf8f", "#c2c46e", "#a7bf5c", "#8fc653", "#7cbc45", "#6cb33c"].map((hex) => new Color(hex));
// A puddle wears clear water; cracked ground a pale, baked earth, paler than the driest grass.
export const PUDDLE_COLOUR = new Color("#5fa3d9");
export const CRACKED_COLOUR = new Color("#efe3b8");

export interface MeadowStage {
  readonly scene: Scene;
  readonly camera: OrthographicCamera;
  readonly ground: Mesh;
  resize(width: number, height: number): void;
  // Colours each ground cell by its grass biomass, row by row (cell = j * GROUND_CELLS + i), as the meadow holds it,
  // and as water where it holds a puddle, as baked earth where its ground is cracked.
  paintGrass(grass: ArrayLike<number>, puddle?: ArrayLike<number>, cracked?: ArrayLike<number>): void;
}

// The colour a cell of grass wears: greener when lush, paler when grazed or dry.
export function grassColour(biomass: number): Color {
  const level = (biomass - GRASS_FLOOR) / (1 - GRASS_FLOOR);
  const band = Math.min(GRASS_LADDER.length - 1, Math.max(0, Math.floor(level * GRASS_LADDER.length)));
  return GRASS_LADDER[band]!;
}

export function buildMeadowStage(seed = 1): MeadowStage {
  const scene = new Scene();
  scene.background = GREENS[1]!.clone();

  const ground = new Mesh(groundGeometry(seed), bandedMaterial());
  scene.add(ground);

  scene.add(new HemisphereLight("#fff8e7", "#5b7f3a", 1.6));
  const sun = new DirectionalLight("#fffbe8", 1.8);
  sun.position.set(-6, 12, 4);
  scene.add(sun);

  const camera = new OrthographicCamera(-1, 1, 1, -1, 0.1, 200);
  const elevation = (ELEVATION_DEGREES * Math.PI) / 180;
  const azimuth = (AZIMUTH_DEGREES * Math.PI) / 180;
  camera.position.copy(
    new Vector3(Math.cos(elevation) * Math.sin(azimuth), Math.sin(elevation), Math.cos(elevation) * Math.cos(azimuth)).multiplyScalar(60),
  );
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
    const colour = ground.geometry.getAttribute("color");
    for (let cell = 0; cell < grass.length; cell += 1) {
      const { r, g, b } = puddle?.[cell] === 1 ? PUDDLE_COLOUR : cracked?.[cell] === 1 ? CRACKED_COLOUR : grassColour(grass[cell]!);
      for (let vertex = cell * 6; vertex < cell * 6 + 6; vertex += 1) colour.setXYZ(vertex, r, g, b);
    }
    colour.needsUpdate = true;
  }

  return { scene, camera, ground, resize, paintGrass };
}

// The flat, banded look everything in the meadow wears: vertex colours under a toon ramp.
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

// A flat field of low-poly cells: corners nudged a little up and down so the faces catch the light differently, each
// cell two triangles, each triangle one flat green from soft patches.
function groundGeometry(seed: number): BufferGeometry {
  const random = mulberry32(seed);
  const side = GROUND_CELLS + 1;
  const heights = Array.from({ length: side * side }, () => (random() - 0.5) * 2 * JITTER);
  const offset = GROUND_CELLS / 2;
  const at = (i: number, j: number): [number, number, number] => [i - offset, heights[j * side + i]!, j - offset];

  const positions: number[] = [];
  const colours: number[] = [];
  for (let j = 0; j < GROUND_CELLS; j += 1) {
    for (let i = 0; i < GROUND_CELLS; i += 1) {
      const triangles = [
        [at(i, j), at(i, j + 1), at(i + 1, j)],
        [at(i + 1, j), at(i, j + 1), at(i + 1, j + 1)],
      ];
      for (const [k, triangle] of triangles.entries()) {
        const green = GREENS[patch(i + k * 0.5, j + k * 0.5, seed, random())]!;
        for (const corner of triangle) {
          positions.push(...corner);
          colours.push(green.r, green.g, green.b);
        }
      }
    }
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colours, 3));
  geometry.computeVertexNormals();
  return geometry;
}

// Which green a spot of ground wears: smooth overlapping waves make soft patches, with a little speckle at their edges.
function patch(x: number, z: number, seed: number, speckle: number): number {
  const wave = Math.sin(x * 0.45 + seed) + Math.sin(z * 0.38 - seed * 0.7) + Math.sin((x + z) * 0.21 + seed * 1.3);
  const level = (wave + 3) / 6 + (speckle - 0.5) * 0.18;
  return Math.min(GREENS.length - 1, Math.max(0, Math.floor(level * GREENS.length)));
}

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
