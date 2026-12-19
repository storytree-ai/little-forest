import { BufferGeometry, Color, Float32BufferAttribute, Group, InstancedMesh, Matrix4, Quaternion, Vector3 } from "three";

import { HEALTHY, type Meadow } from "@little-forest/meadow/meadow";
import { waterDistance, type WaterBody } from "@little-forest/meadow/water";

import { islandEdge } from "./island.ts";
import { dirtAt } from "@little-forest/meadow/dirt";

import { bandedMaterial, brownness, groundDrift, wornAt } from "./meadow-stage.ts";

// The meadow's plants, drawn in code: a grass tuft in every cell of green ground (none in the water she made), standing taller where the grass is
// lusher (and sunk under a puddle), and the flowers, sized and coloured by their stage, each one she sowed in a little mound of dug soil so
// where she planted shows against the grass from the moment the seed goes in, and the wild ones their seed sprouts
// standing in the grass alone, so what she placed reads as hers. A plant in trouble leans over and fades
// into its trouble's colour as its health falls, a soggy violet drooping in a puddle, a dry autumn brown wilting in drought, and
// straightens again as it recovers. Cracked ground shows its cracks. One instanced mesh per kind, so the whole meadow
// is four draw calls whatever grows in it.

// A tuft's height in cells, from grazed bare to lush.
const TUFT_LOW = 0.12;
const TUFT_HIGH = 0.55;
// Under a puddle a tuft sinks to a hair, hidden by the water.
const SUNK = 0.001;
// A flower's height in cells, and how much of it each stage shows.
const FLOWER_HEIGHT = 0.8;
const STAGE_SIZE = [0.6, 0.75, 1] as const;
// Each stage's tint over the flower's own colours: a seedling in the kit's soft grass (palette.json's kit-grass), a bud
// in its own petal-pink, a white and golden daisy in bloom.
const STAGE_TINT = [new Color("#7a9c68"), new Color("#f4a3b8"), new Color("#ffffff")] as const;
// Each harm's colour, by the meadow's harm (HEALTHY, DROWNING, WILTING): nothing else in the meadow wears either.
export const HARM_TINT = [undefined, new Color("#7d6fa8"), new Color("#a0402a")] as const;
// A plant in trouble leans this far at once, and up to DROOP_MOST as its health runs out; it wears its harm's colour
// fully by FADED health lost.
const DROOP_FIRST = 0.25;
const DROOP_MOST = 1.2;
const FADED = 0.25;
// A plant she taps wiggles: a quick sway from its root that dies away, in seconds, and how far it leans at first.
const WIGGLE_SECONDS = 0.8;
const WIGGLE_LEAN = 0.35;
const WIGGLE_SPEED = 18;

export interface MeadowPlants {
  readonly group: Group;
  readonly tufts: InstancedMesh;
  readonly flowers: InstancedMesh;
  readonly mounds: InstancedMesh;
  readonly cracks: InstancedMesh;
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
  const cracks = new InstancedMesh(crackGeometry(), material, cells);
  cracks.count = 0;
  const group = new Group();
  group.add(tufts, mounds, flowers, cracks);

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
  // Grass grows only on the land, short of its sandy rim, and off its worn path, and only where the ground is green
  // (ADR-0032): where its cell's ground has browned as far as the tuft's spot, it stands at no height at all.
  const ashore = Array.from({ length: cells }, (_, cell) => islandEdge(tuftX[cell]!, tuftZ[cell]!) < -0.9 && wornAt(tuftX[cell]!, tuftZ[cell]!) < 0.4);
  const tuftDirt = Float32Array.from({ length: cells }, (_, cell) => dirtAt(tuftX[cell]!, tuftZ[cell]!));
  const tuftDrift = Float32Array.from({ length: cells }, (_, cell) => groundDrift(tuftX[cell]!, tuftZ[cell]!));
  const still = new Quaternion();
  const lean = new Quaternion();
  const sideways = new Vector3(1, 0, -1).normalize();
  const wiggledAt = new Float32Array(meadow.flowerX.length).fill(-Infinity);
  let lastWiggle = -Infinity;
  const matrix = new Matrix4();
  const at = new Vector3();
  const scale = new Vector3();
  const droop = new Quaternion();
  const tint = new Color();

  // Which tufts stand in the water she made, worked out again only when it changes.
  const drowned = new Uint8Array(cells);
  let watered: WaterBody | undefined;
  let waterCount = 0;

  function update(state: Meadow, seconds = 0): void {
    if (state.waters.length !== waterCount || state.waters.at(-1) !== watered) {
      [waterCount, watered] = [state.waters.length, state.waters.at(-1)];
      for (let cell = 0; cell < cells; cell += 1) drowned[cell] = waterCount > 0 && waterDistance(state.waters, tuftX[cell]! + size / 2, tuftZ[cell]! + size / 2) < 0.05 ? 1 : 0;
    }
    let cracked = 0;
    for (let cell = 0; cell < cells; cell += 1) {
      const grows = ashore[cell] && drowned[cell] === 0 && brownness(state.ground[cell]!, tuftDirt[cell]!, tuftDrift[cell]!) < 0.5;
      const height = state.puddle[cell] === 1 ? SUNK : TUFT_LOW + (TUFT_HIGH - TUFT_LOW) * state.grass[cell]!;
      tufts.setMatrixAt(cell, matrix.compose(at.set(tuftX[cell]!, 0, tuftZ[cell]!), tuftTurn[cell]!, grows ? scale.set(1, height, 1) : scale.setScalar(0)));
      if (state.cracked[cell] !== 1) continue;
      cracks.setMatrixAt(cracked, matrix.compose(at.set((cell % size) + 0.5 - size / 2, 0, Math.floor(cell / size) + 0.5 - size / 2), tuftTurn[cell]!, scale.set(1, 1, 1)));
      cracked += 1;
    }
    tufts.count = cells;
    tufts.instanceMatrix.needsUpdate = true;
    cracks.count = cracked;
    cracks.instanceMatrix.needsUpdate = true;

    let sown = 0;
    for (let flower = 0; flower < state.flowerCount; flower += 1) {
      const stage = state.stage(flower);
      const grown = FLOWER_HEIGHT * STAGE_SIZE[stage];
      at.set(state.flowerX[flower]! - size / 2, 0, state.flowerY[flower]! - size / 2);
      const since = seconds - wiggledAt[flower]!;
      const turn = since >= 0 && since < WIGGLE_SECONDS ? lean.setFromAxisAngle(sideways, WIGGLE_LEAN * (1 - since / WIGGLE_SECONDS) * Math.sin(since * WIGGLE_SPEED)) : still;
      const harm = state.harm(flower);
      const lost = 1 - state.flowerHealth[flower]!;
      tint.copy(STAGE_TINT[stage]);
      if (harm !== HEALTHY) {
        droop.setFromAxisAngle(sideways, DROOP_FIRST * Math.min(1, lost * 20) + (DROOP_MOST - DROOP_FIRST) * lost).multiply(turn);
        tint.lerp(HARM_TINT[harm]!, Math.min(1, lost / FADED));
      }
      flowers.setMatrixAt(flower, matrix.compose(at, harm === HEALTHY ? turn : droop, scale.set(grown, grown, grown)));
      flowers.setColorAt(flower, tint);
      if (state.flowerSown[flower] !== 1) continue;
      mounds.setMatrixAt(sown, matrix.compose(at, still, scale.set(1, 1, 1)));
      sown += 1;
    }
    flowers.count = state.flowerCount;
    mounds.count = sown;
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
    cracks,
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
  // The painted grass's own greens, a shade deeper and brighter, so tufts read as its blades rather than apart from it.
  const greens = [new Color("#5a8a3f"), new Color("#7ba658")];
  for (let blade = 0; blade < 3; blade += 1) {
    const turn = (blade * Math.PI * 2) / 3;
    const [dx, dz] = [Math.cos(turn), Math.sin(turn)];
    const [sx, sz] = [-dz * 0.06, dx * 0.06];
    shape.triangle([-sx, 0, -sz], [sx, 0, sz], [dx * 0.12, 1, dz * 0.12], greens[blade % 2]!);
  }
  return shape.geometry();
}

// A daisy one unit tall: a thin stem in the kit's deeper grass, a ring of white petals and a golden middle, the
// palette's kit-grass-deep, petal-white and bloom-centre (the art asset's own petals and centre).
function flowerGeometry(): BufferGeometry {
  const shape = new Shape();
  const stem = new Color("#5a7f4c");
  const petal = new Color("#fbf5ea");
  const middle = new Color("#f2b33d");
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

// A low mound of dug soil, about a fifth of a cell across, a darker ring round a lighter crown: the kit's red-brown
// (kit-bark) round its soft dirt (ground-dirt).
function moundGeometry(): BufferGeometry {
  const shape = new Shape();
  const rim = new Color("#7b4a37");
  const crown = new Color("#a89683");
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

// Dry cracks across a cell of baked ground: a few dark, zigzagging lines lying just on top of it.
function crackGeometry(): BufferGeometry {
  const shape = new Shape();
  const dark = new Color("#8a6a3e");
  const lines = [
    [[-0.42, -0.1], [-0.15, 0.05], [0.05, -0.12], [0.3, 0.08], [0.45, 0.02]],
    [[-0.15, 0.05], [-0.1, 0.3], [0.02, 0.45]],
    [[0.05, -0.12], [0.12, -0.32], [0.05, -0.45]],
  ];
  for (const line of lines) {
    for (let k = 1; k < line.length; k += 1) {
      const [ax, az] = line[k - 1]!;
      const [bx, bz] = line[k]!;
      const length = Math.hypot(bx! - ax!, bz! - az!);
      const [nx, nz] = [(-(bz! - az!) / length) * 0.025, ((bx! - ax!) / length) * 0.025];
      shape.triangle([ax! - nx, 0.1, az! - nz], [ax! + nx, 0.1, az! + nz], [bx! + nx, 0.1, bz! + nz], dark);
      shape.triangle([ax! - nx, 0.1, az! - nz], [bx! + nx, 0.1, bz! + nz], [bx! - nx, 0.1, bz! - nz], dark);
    }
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
