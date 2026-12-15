import { BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";

import type { Meadow } from "@little-forest/meadow/meadow";

import { bandedMaterial } from "./meadow-stage.ts";

// The meadow's plants, drawn in code: a grass tuft in every cell, standing taller where the grass is lusher, and the
// flowers she plants, sized and coloured by their stage, each in a little mound of dug soil so where she planted shows
// against the grass from the moment the seed goes in. One instanced mesh per kind, so the whole meadow is three draw
// calls whatever grows in it.

// A tuft's height in cells, from grazed bare to lush.
const TUFT_LOW = 0.12;
const TUFT_HIGH = 0.55;
// A flower's height in cells, and how much of it each stage shows.
const FLOWER_HEIGHT = 0.8;
const STAGE_SIZE = [0.6, 0.75, 1] as const;
// Each stage's tint over the flower's own colours: a green seedling, a pink bud, a white and yellow daisy in bloom.
const STAGE_TINT = [new Color("#b8ec6a"), new Color("#f2a7c3"), new Color("#ffffff")] as const;
// A plant she taps wiggles: a quick sway from its root that dies away, in seconds, and how far it leans at first.
const WIGGLE_SECONDS = 0.8;
const WIGGLE_LEAN = 0.35;
const WIGGLE_SPEED = 18;

export interface MeadowPlants {
  readonly group: Group;
  readonly tufts: InstancedMesh;
  readonly flowers: InstancedMesh;
  readonly mounds: InstancedMesh;
  // Draws the meadow as it is, with any wiggles as they stand at this many seconds of real time.
  update(meadow: Meadow, seconds?: number): void;
  // Starts a plant wiggling now: what a tap on something she planted does.
  wiggle(flower: number, seconds: number): void;
  // Whether any plant is still wiggling, so the drawing must update between the meadow's ticks.
  wiggling(seconds: number): boolean;
}

export function buildMeadowPlants(meadow: Meadow): MeadowPlants {
  const { size } = meadow;
  const cells = size * size;
  const material = bandedMaterial();
  const tufts = new InstancedMesh(tuftGeometry(), material, cells);
  const flowers = new InstancedMesh(flowerGeometry(), material, meadow.flowerX.length);
  flowers.count = 0;
  const mounds = new InstancedMesh(moundGeometry(), material, meadow.flowerX.length);
  mounds.count = 0;
  const group = new Group();
  group.add(tufts, mounds, flowers);

  // Where in its cell each tuft stands and which way it faces, fixed once so tufts never shuffle as they grow.
  const random = mulberry32(size);
  const tuftX = new Float32Array(cells);
  const tuftZ = new Float32Array(cells);
  const tuftTurn = Array.from({ length: cells }, () => new Quaternion());
  const up = new Vector3(0, 1, 0);
  for (let cell = 0; cell < cells; cell += 1) {
    tuftX[cell] = (cell % size) + 0.2 + random() * 0.6 - size / 2;
    tuftZ[cell] = Math.floor(cell / size) + 0.2 + random() * 0.6 - size / 2;
    tuftTurn[cell]!.setFromAxisAngle(up, random() * Math.PI * 2);
  }
  const still = new Quaternion();
  const lean = new Quaternion();
  const sideways = new Vector3(1, 0, -1).normalize();
  const wiggledAt = new Float32Array(meadow.flowerX.length).fill(-Infinity);
  let lastWiggle = -Infinity;
  const matrix = new Matrix4();
  const at = new Vector3();
  const scale = new Vector3();

  function update(state: Meadow, seconds = 0): void {
    for (let cell = 0; cell < cells; cell += 1) {
      const height = TUFT_LOW + (TUFT_HIGH - TUFT_LOW) * state.grass[cell]!;
      tufts.setMatrixAt(cell, matrix.compose(at.set(tuftX[cell]!, 0, tuftZ[cell]!), tuftTurn[cell]!, scale.set(1, height, 1)));
    }
    tufts.count = cells;
    tufts.instanceMatrix.needsUpdate = true;

    for (let flower = 0; flower < state.flowerCount; flower += 1) {
      const stage = state.stage(flower);
      const grown = FLOWER_HEIGHT * STAGE_SIZE[stage];
      at.set(state.flowerX[flower]! - size / 2, 0, state.flowerY[flower]! - size / 2);
      const since = seconds - wiggledAt[flower]!;
      const turn = since >= 0 && since < WIGGLE_SECONDS ? lean.setFromAxisAngle(sideways, WIGGLE_LEAN * (1 - since / WIGGLE_SECONDS) * Math.sin(since * WIGGLE_SPEED)) : still;
      flowers.setMatrixAt(flower, matrix.compose(at, turn, scale.set(grown, grown, grown)));
      flowers.setColorAt(flower, STAGE_TINT[stage]);
      mounds.setMatrixAt(flower, matrix.compose(at, still, scale.set(1, 1, 1)));
    }
    flowers.count = state.flowerCount;
    mounds.count = state.flowerCount;
    mounds.instanceMatrix.needsUpdate = true;
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  }

  update(meadow);
  return {
    group,
    tufts,
    flowers,
    mounds,
    update,
    wiggle(flower, seconds) {
      wiggledAt[flower] = seconds;
      lastWiggle = seconds;
    },
    wiggling: (seconds) => seconds - lastWiggle <= WIGGLE_SECONDS,
  };
}

// Three flat blades leaning out from the middle, one unit tall, in two greens.
function tuftGeometry(): BufferGeometry {
  const shape = new Shape();
  const greens = [new Color("#5f9e34"), new Color("#82bf4c")];
  for (let blade = 0; blade < 3; blade += 1) {
    const turn = (blade * Math.PI * 2) / 3;
    const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
    const [sx, sz] = [-dz * 0.06, dx * 0.06];
    shape.triangle([-sx, 0, -sz], [sx, 0, sz], [dx * 0.12, 1, dz * 0.12], greens[blade % 2]!);
  }
  return shape.geometry();
}

// A daisy one unit tall: a thin stem, a ring of white petals and a yellow middle.
function flowerGeometry(): BufferGeometry {
  const shape = new Shape();
  const stem = new Color("#4f8f2f");
  const petal = new Color("#ffffff");
  const middle = new Color("#f4c430");
  shape.triangle([-0.03, 0, 0], [0.03, 0, 0], [0, 0.85, 0], stem);
  shape.triangle([0, 0, -0.03], [0, 0, 0.03], [0, 0.85, 0], stem);
  const petals = 8;
  for (let k = 0; k < petals; k += 1) {
    const a = (k * Math.PI * 2) / petals;
    const b = ((k + 0.5) * Math.PI * 2) / petals;
    shape.triangle([0, 0.85, 0], [Math.cos(a) * 0.12, 0.86, Math.sin(a) * 0.12], [Math.cos(b) * 0.3, 0.9, Math.sin(b) * 0.3], petal);
    shape.triangle([0, 0.85, 0], [Math.cos(b) * 0.3, 0.9, Math.sin(b) * 0.3], [Math.cos(a + Math.PI / 4) * 0.12, 0.86, Math.sin(a + Math.PI / 4) * 0.12], petal);
  }
  for (let k = 0; k < 6; k += 1) {
    const a = (k * Math.PI * 2) / 6;
    const b = ((k + 1) * Math.PI * 2) / 6;
    shape.triangle([0, 0.95, 0], [Math.cos(a) * 0.1, 0.9, Math.sin(a) * 0.1], [Math.cos(b) * 0.1, 0.9, Math.sin(b) * 0.1], middle);
  }
  return shape.geometry();
}

// A low mound of dug soil, about a fifth of a cell across, a darker ring round a lighter crown.
function moundGeometry(): BufferGeometry {
  const shape = new Shape();
  const rim = new Color("#7a4e2b");
  const crown = new Color("#9a6a3d");
  const sides = 9;
  for (let k = 0; k < sides; k += 1) {
    const [a, b] = [(k * Math.PI * 2) / sides, ((k + 1) * Math.PI * 2) / sides];
    const outer = (t: number): number[] => [Math.cos(t) * 0.24, 0.08, Math.sin(t) * 0.24];
    const inner = (t: number): number[] => [Math.cos(t) * 0.13, 0.13, Math.sin(t) * 0.13];
    shape.triangle(outer(a), inner(a), outer(b), rim);
    shape.triangle(outer(b), inner(a), inner(b), rim);
    shape.triangle([0, 0.15, 0], inner(b), inner(a), crown);
  }
  return shape.geometry();
}

// Collects flat-coloured, two-sided triangles into a geometry.
class Shape {
  private readonly positions: number[] = [];
  private readonly colours: number[] = [];

  triangle(a: readonly number[], b: readonly number[], c: readonly number[], colour: Color): void {
    for (const corner of [a, b, c, a, c, b]) {
      this.positions.push(...corner);
      this.colours.push(colour.r, colour.g, colour.b);
    }
  }

  geometry(): BufferGeometry {
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(this.positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(this.colours, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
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
