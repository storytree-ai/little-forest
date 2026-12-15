import { BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";

import type { Meadow } from "@little-forest/meadow/meadow";

import { bandedMaterial } from "./meadow-stage.ts";

// The meadow's plants, drawn in code: a grass tuft in every cell, standing taller where the grass is lusher, and the
// flowers she plants, sized and coloured by their stage. One instanced mesh per kind, so the whole meadow is two
// draw calls whatever grows in it.

// A tuft's height in cells, from grazed bare to lush.
const TUFT_LOW = 0.12;
const TUFT_HIGH = 0.55;
// A flower's height in cells, and how much of it each stage shows.
const FLOWER_HEIGHT = 0.8;
const STAGE_SIZE = [0.45, 0.7, 1] as const;
// Each stage's tint over the flower's own colours: a green seedling, a pink bud, a white and yellow daisy in bloom.
const STAGE_TINT = [new Color("#7cc45a"), new Color("#f2a7c3"), new Color("#ffffff")] as const;

export interface MeadowPlants {
  readonly group: Group;
  readonly tufts: InstancedMesh;
  readonly flowers: InstancedMesh;
  update(meadow: Meadow): void;
}

export function buildMeadowPlants(meadow: Meadow): MeadowPlants {
  const { size } = meadow;
  const cells = size * size;
  const material = bandedMaterial();
  const tufts = new InstancedMesh(tuftGeometry(), material, cells);
  const flowers = new InstancedMesh(flowerGeometry(), material, meadow.flowerX.length);
  flowers.count = 0;
  const group = new Group();
  group.add(tufts, flowers);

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
  const matrix = new Matrix4();
  const at = new Vector3();
  const scale = new Vector3();

  function update(state: Meadow): void {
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
      flowers.setMatrixAt(flower, matrix.compose(at, still, scale.set(grown, grown, grown)));
      flowers.setColorAt(flower, STAGE_TINT[stage]);
    }
    flowers.count = state.flowerCount;
    flowers.instanceMatrix.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
  }

  update(meadow);
  return { group, tufts, flowers, update };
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
