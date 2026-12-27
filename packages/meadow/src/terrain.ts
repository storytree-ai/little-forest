import { SimplexNoise } from "three/examples/jsm/math/SimplexNoise.js";

import { type River, valleyAt } from "./river.ts";

// The land with real height (ADR-0039; research_d7bf9e6fe83a (a) and (b), what standard games do): a height for every
// cell of the meadow, in world cells up, that the ground is drawn at and everything stands on.
//
// Each new forest opens on its own gentle natural heights: fractal simplex noise (three.js's SimplexNoise, MIT, seeded
// from the meadow's seed), a few octaves pushed down into wider lowland and smoothed once (Red Blob Games, "Making maps
// with noise"), its glade held nearly even where she starts. On the bigger map they lie on one long slope down from the
// mountains, with the river's valley cut through them (river.ts).
//
// No control of hers shapes it (ADR-0043 D1). One wide, soft brush still can, for tests and picture checks to make a
// hollow or a hill, the same shape up and down (Unreal's and Unity's raise and lower, with a smoothstep falloff). Each use
// moves a cell a step and the cells round it less, to nothing by BRUSH_REACH. After each the land round it settles
// (thermal erosion with a talus limit): no cell stands more than TALUS above the next, half the excess moving down each
// pass, so its sides are natural slopes.

// How high the natural land runs, lowest hollow to highest hill, in cells.
export const RELIEF = 0.9;
// One lower or raise at her cell; lowered no deeper than DEEPEST below the natural land, raised no higher than HIGHEST.
export const LAND_STEP = 0.25;
export const DEEPEST = 3 * LAND_STEP;
export const HIGHEST = 4 * LAND_STEP;
// How far round her cell a lower or a raise reaches, in cells (Mick, voice.note_731993c932ec: "a relatively wide brush
// ... maybe just a slightly wider brush").
export const BRUSH_REACH = 3;
// The steepest the land settles to, a cell to the next; the most passes it settles in, and how far round her tap.
export const TALUS = 1.6 * LAND_STEP;
const SETTLE_MOST = 40;
const SETTLE_REACH = 5;

// The noise: its longest wave in cells (about two across the land in sight), its octaves' strengths, and the power the
// heights are raised to, widening the lowland.
const WAVELENGTH = 12;
const OCTAVES = [1, 0.5, 0.25] as const;
const LOWLAND = 1.3;
// The glade, GLADE_FLAT cells either way of the middle, is drawn halfway to MIDDLING, blending back to the noise over
// GLADE_BLEND cells, so the forest opens on nearly even ground: within GLADE_EVEN, top to bottom.
const GLADE_FLAT = 4;
const GLADE_BLEND = 4;
const GLADE_HOLD = 0.75;
const MIDDLING = RELIEF * 0.45;
export const GLADE_EVEN = 0.2;
// And on the glade's far side, away from her (the camera looks from its high x and y), a gentle natural rise for the
// rabbits' burrows (Mick, voice.note_31b90dc02517: "they naturally pick higher topology places to put their burrow"):
// a round knoll RISE_AWAY cells from the middle in a direction drawn from the seed, its top drawn up to RISE_TOP and
// falling away over RISE_REACH cells, gently enough that it settles as it stands.
const RISE_AWAY = 4.2;
const RISE_REACH = 2.6;
const RISE_TOP = RELIEF * 0.95;
// A stream of its own for the land, so the land never shifts where the meadow's own draws fall.
const LAND_SEED = 0x5bd1e995;
const RISE_SEED = 0x27d4eb2f;

// The land she starts on, in cells a side: a bigger map (ADR-0040 D5) runs on from it over the same waves.
const FIRST_LAND = 48;

// The natural land of a forest from this seed, a meadow this many cells a side, all of it at once.
export function naturalLand(seed: number, size: number): Float32Array {
  const height = naturalHeights(seed, size);
  return Float32Array.from({ length: size * size }, (_, cell) => height(cell));
}

// The same land a cell at a time, as she comes to it: whichever cells are asked for, and in whatever order, each is the
// same; on the river's slope and in its valley, given one. Its relief is set by the land she starts on; what the waves raise or sink past that further off is held to it.
export function naturalHeights(seed: number, size: number, river?: River): (cell: number) => number {
  const noise = new SimplexNoise({ random: mulberry32(seed ^ LAND_SEED) });
  const total = OCTAVES.reduce((sum, strength) => sum + strength, 0);
  const raws = new Float32Array(size * size).fill(NaN);
  const raw = (x: number, y: number): number => {
    const cell = y * size + x;
    if (Number.isNaN(raws[cell]!)) {
      const [u, v] = [x + 0.5 - size / 2, y + 0.5 - size / 2];
      let sum = 0;
      OCTAVES.forEach((strength, octave) => {
        const scale = 2 ** octave / WAVELENGTH;
        sum += strength * (0.5 + 0.5 * noise.noise(u * scale + octave * 17.3, v * scale - octave * 9.1));
      });
      raws[cell] = (sum / total) ** LOWLAND;
    }
    return raws[cell]!;
  };
  // Smoothed once over each cell and the eight round it, then set to the land's relief.
  const smoothed = (cell: number, least = 0, most = size - 1): number => {
    const [x, y] = [cell % size, Math.floor(cell / size)];
    let [sum, count] = [0, 0];
    for (let b = Math.max(least, y - 1); b <= Math.min(most, y + 1); b += 1) {
      for (let a = Math.max(least, x - 1); a <= Math.min(most, x + 1); a += 1) [sum, count] = [sum + raw(a, b), count + 1];
    }
    return Math.fround(sum / count);
  };
  const first = Math.min(size, FIRST_LAND);
  const from = Math.floor((size - first) / 2);
  let [low, high] = [Infinity, -Infinity];
  for (let y = from; y < from + first; y += 1) {
    for (let x = from; x < from + first; x += 1) {
      const value = smoothed(y * size + x, from, from + first - 1);
      [low, high] = [Math.min(low, value), Math.max(high, value)];
    }
  }
  const turn = Math.PI * (1.05 + 0.4 * mulberry32(seed ^ RISE_SEED)());
  const [riseU, riseV] = [Math.cos(turn) * RISE_AWAY, Math.sin(turn) * RISE_AWAY];
  return (cell) => {
    const [u, v] = [(cell % size) + 0.5 - size / 2, Math.floor(cell / size) + 0.5 - size / 2];
    let h = RELIEF * Math.min(1, Math.max(0, (smoothed(cell) - low) / (high - low || 1)));
    const held = GLADE_HOLD * (1 - smooth((Math.max(Math.abs(u), Math.abs(v)) - GLADE_FLAT) / GLADE_BLEND));
    h += (MIDDLING - h) * held;
    h += (RISE_TOP - h) * (1 - smooth(Math.hypot(u - riseU, v - riseV) / RISE_REACH));
    return river === undefined ? h : valleyAt(river, size, u + size / 2, v + size / 2, h);
  };
}

// How high the land stands at (x, y) in meadow cells: smoothly between the cells' middles (a Catmull-Rom spline each
// way), at each middle its cell's own height.
export function landAt(height: ArrayLike<number>, size: number, x: number, y: number): number {
  const [fx, fy] = [x - 0.5, y - 0.5];
  const [i, j] = [Math.floor(fx), Math.floor(fy)];
  const [tx, ty] = [fx - i, fy - j];
  const at = (a: number, b: number): number => height[Math.min(size - 1, Math.max(0, b)) * size + Math.min(size - 1, Math.max(0, a))]!;
  const row = (b: number): number => spline(at(i - 1, b), at(i, b), at(i + 1, b), at(i + 2, b), tx);
  return spline(row(j - 1), row(j), row(j + 1), row(j + 2), ty);
}

// Lowers the land at (x, y): the cell there a step and the cells round it less, then the land round it settles; whether it moved.
export function lower(height: Float32Array, natural: ArrayLike<number>, size: number, x: number, y: number): boolean {
  return sculpt(height, natural, size, x, y, -1);
}

// Raises it at (x, y): the same, higher.
export function raise(height: Float32Array, natural: ArrayLike<number>, size: number, x: number, y: number): boolean {
  return sculpt(height, natural, size, x, y, 1);
}

function sculpt(height: Float32Array, natural: ArrayLike<number>, size: number, x: number, y: number, way: number): boolean {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  if (i < 0 || j < 0 || i >= size || j >= size) return false;
  const [cx, cy] = [i + 0.5, j + 0.5];
  const reach = Math.ceil(BRUSH_REACH);
  for (let b = Math.max(0, j - reach); b <= Math.min(size - 1, j + reach); b += 1) {
    for (let a = Math.max(0, i - reach); a <= Math.min(size - 1, i + reach); a += 1) {
      const cell = b * size + a;
      const away = Math.hypot(a + 0.5 - cx, b + 0.5 - cy);
      if (away >= BRUSH_REACH) continue;
      height[cell] = keep(height[cell]! + way * LAND_STEP * (1 - smooth(away / BRUSH_REACH)), natural[cell]!);
    }
  }
  settle(height, size, i, j);
  for (let b = Math.max(0, j - SETTLE_REACH - 1); b <= Math.min(size - 1, j + SETTLE_REACH + 1); b += 1) {
    for (let a = Math.max(0, i - SETTLE_REACH - 1); a <= Math.min(size - 1, i + SETTLE_REACH + 1); a += 1) {
      const cell = b * size + a;
      height[cell] = keep(height[cell]!, natural[cell]!);
    }
  }
  return true;
}

// The land round (i, j) settles: wherever a cell stands more than TALUS above the next across or down, half the excess
// moves down to it, pass after pass.
function settle(height: Float32Array, size: number, i: number, j: number): void {
  for (let pass = 0; pass < SETTLE_MOST; pass += 1) {
    let moved = false;
    for (let b = Math.max(0, j - SETTLE_REACH); b <= Math.min(size - 1, j + SETTLE_REACH); b += 1) {
      for (let a = Math.max(0, i - SETTLE_REACH); a <= Math.min(size - 1, i + SETTLE_REACH); a += 1) {
        const cell = b * size + a;
        for (const next of [a + 1 < size ? cell + 1 : -1, b + 1 < size ? cell + size : -1]) {
          if (next < 0) continue;
          const step = height[cell]! - height[next]!;
          if (Math.abs(step) <= TALUS) continue;
          const shift = (Math.sign(step) * (Math.abs(step) - TALUS)) / 2;
          height[cell] = height[cell]! - shift;
          height[next] = height[next]! + shift;
          moved = true;
        }
      }
    }
    if (!moved) return;
  }
}

// A height kept between the deepest she can lower and the highest she can raise, from the natural land's.
function keep(height: number, natural: number): number {
  return Math.min(natural + HIGHEST, Math.max(natural - DEEPEST, height));
}

// Catmull-Rom through four evenly spaced values, at t between the middle two.
function spline(p0: number, p1: number, p2: number, p3: number, t: number): number {
  return p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));
}

function smooth(t: number): number {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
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
