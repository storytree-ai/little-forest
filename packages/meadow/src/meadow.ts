import { TICK_SECONDS } from "./clock.ts";
import { createSpatialGrid } from "./spatial-grid.ts";

// The living meadow, headless: a square of cells, each with its grass, soil water and sunlight, and a pool of the
// flowers she plants. Structure of arrays in typed arrays, so a minute of forest runs in milliseconds and a test can
// read every cell. It advances only by tick(), one fixed step of the clock, and draws on nothing but its seed.

// How many cells a side of the meadow has: one per ground cell of the stage.
export const MEADOW_SIZE = 48;

// Grass never falls below its floor (roots survive), so bare ground always regrows: no permanent dead ground. Rounded
// to what a Float32Array holds, so a cell at the floor is exactly the floor.
export const GRASS_FLOOR = Math.fround(0.08);
// The most grass the best-watered, sunniest cell holds.
export const GRASS_MOST = 0.95;
// Logistic growth rate per second: a bare cell is meadow again in about half a minute.
export const GRASS_GROWTH = 0.15;
// How fast grass above what its ground can hold dies back, per second: slower than it grows, so trouble shows for a
// minute or so and can be undone.
export const GRASS_DIEBACK = 0.04;

// What water and sun suit grass best, and how far either way they still help.
const WATER_IDEAL = 0.55;
const WATER_SPAN = 0.55;
const SUN_IDEAL = 0.6;
const SUN_SPAN = 0.6;

// A flower grows only while water and sun are both in its comfortable band.
export const FLOWER_WATER_BAND = [0.3, 0.8] as const;
export const FLOWER_SUN_BAND = [0.3, 0.85] as const;
// Growth per second, from just planted (0) to full bloom (1): about 25 seconds in comfortable ground.
export const FLOWER_GROWTH = 1 / 25;

export const SEEDLING = 0;
export const BUD = 1;
export const BLOOM = 2;
export type FlowerStage = typeof SEEDLING | typeof BUD | typeof BLOOM;
const BUD_AT = 0.5;

export interface MeadowOptions {
  seed?: number;
  size?: number;
  maxFlowers?: number;
}

export interface Meadow {
  readonly size: number;
  // Per cell, row by row (cell = y * size + x), each 0..1.
  readonly grass: Float32Array;
  readonly water: Float32Array;
  readonly sun: Float32Array;
  // Per flower, the first flowerCount of each.
  readonly flowerX: Float32Array;
  readonly flowerY: Float32Array;
  readonly flowerGrowth: Float32Array;
  readonly flowerCount: number;
  readonly ticks: number;
  tick(): void;
  // What a cell's water and sun let its grass grow to.
  capacity(cell: number): number;
  // Eats grass from the cell at (x, y), never below the floor.
  graze(x: number, y: number, amount: number): void;
  // Plants a seedling at (x, y) in cell units; its index, or -1 if off the meadow or the pool is full.
  plant(x: number, y: number): number;
  stage(flower: number): FlowerStage;
  flowersNear(x: number, y: number, radius: number, found: (flower: number) => void): void;
}

export function createMeadow({ seed = 1, size = MEADOW_SIZE, maxFlowers = 256 }: MeadowOptions = {}): Meadow {
  const cells = size * size;
  const grass = new Float32Array(cells);
  const water = new Float32Array(cells);
  const sun = new Float32Array(cells);
  const flowerX = new Float32Array(maxFlowers);
  const flowerY = new Float32Array(maxFlowers);
  const flowerGrowth = new Float32Array(maxFlowers);
  const flowers = createSpatialGrid(size, maxFlowers);
  let flowerCount = 0;
  let ticks = 0;

  // A fresh meadow is patchy: soft waves of wetter and drier, sunnier and shadier ground, the grass part-grown in
  // each, all drawn from the seed.
  const random = mulberry32(seed);
  const waves = Array.from({ length: 9 }, () => random() * Math.PI * 2);
  const wave = (x: number, y: number, a: number, b: number, c: number): number =>
    (Math.sin(x * 0.31 + waves[a]!) + Math.sin(y * 0.27 + waves[b]!) + Math.sin((x - y) * 0.19 + waves[c]!)) / 3;
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const cell = y * size + x;
      water[cell] = 0.5 + 0.25 * wave(x, y, 0, 1, 2) + (random() - 0.5) * 0.04;
      sun[cell] = 0.6 + 0.2 * wave(x, y, 3, 4, 5) + (random() - 0.5) * 0.04;
      const grown = 0.55 + 0.4 * wave(x, y, 6, 7, 8) + (random() - 0.5) * 0.1;
      grass[cell] = Math.max(GRASS_FLOOR, capacity(cell) * Math.min(1, grown));
    }
  }

  function capacity(cell: number): number {
    return GRASS_FLOOR + (GRASS_MOST - GRASS_FLOOR) * suits(water[cell]!, WATER_IDEAL, WATER_SPAN) * suits(sun[cell]!, SUN_IDEAL, SUN_SPAN);
  }

  function cellAt(x: number, y: number): number {
    return Math.floor(y) * size + Math.floor(x);
  }

  function tick(): void {
    for (let cell = 0; cell < cells; cell += 1) {
      const held = capacity(cell);
      const now = grass[cell]!;
      const next = now < held ? now + GRASS_GROWTH * TICK_SECONDS * now * (1 - now / held) : now - GRASS_DIEBACK * TICK_SECONDS * (now - held);
      grass[cell] = Math.max(GRASS_FLOOR, next);
    }
    for (let flower = 0; flower < flowerCount; flower += 1) {
      const cell = cellAt(flowerX[flower]!, flowerY[flower]!);
      if (within(water[cell]!, FLOWER_WATER_BAND) && within(sun[cell]!, FLOWER_SUN_BAND)) {
        flowerGrowth[flower] = Math.min(1, flowerGrowth[flower]! + FLOWER_GROWTH * TICK_SECONDS);
      }
    }
    ticks += 1;
  }

  return {
    size,
    grass,
    water,
    sun,
    flowerX,
    flowerY,
    flowerGrowth,
    get flowerCount() {
      return flowerCount;
    },
    get ticks() {
      return ticks;
    },
    tick,
    capacity,
    graze(x, y, amount) {
      if (!onMeadow(x, y)) return;
      const cell = cellAt(x, y);
      grass[cell] = Math.max(GRASS_FLOOR, grass[cell]! - amount);
    },
    plant(x, y) {
      if (!onMeadow(x, y) || flowerCount === maxFlowers) return -1;
      const flower = flowerCount;
      flowerX[flower] = x;
      flowerY[flower] = y;
      flowerGrowth[flower] = 0;
      flowerCount += 1;
      flowers.rebuild(flowerCount, flowerX, flowerY);
      return flower;
    },
    stage(flower) {
      const growth = flowerGrowth[flower]!;
      return growth >= 1 ? BLOOM : growth >= BUD_AT ? BUD : SEEDLING;
    },
    flowersNear(x, y, radius, found) {
      flowers.query(x, y, radius, found);
    },
  };

  function onMeadow(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < size && y < size;
  }
}

// How well a level suits growth: 1 at the ideal, falling away to 0 a span either side.
function suits(level: number, ideal: number, span: number): number {
  return Math.max(0, 1 - ((level - ideal) / span) ** 2);
}

function within(level: number, [low, high]: readonly [number, number]): boolean {
  return level >= low && level <= high;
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
