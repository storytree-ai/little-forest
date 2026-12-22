import { SimplexNoise } from "three/examples/jsm/math/SimplexNoise.js";

import { nearestOnCourse, type WaterBody } from "./water.ts";

// The land with real height (ADR-0039; research_d7bf9e6fe83a (a) and (b), what standard games do): a height for every
// cell of the meadow, in world cells up, that the ground is drawn at and everything stands on.
//
// Each new forest opens on its own gentle natural heights: fractal simplex noise (three.js's SimplexNoise, MIT, seeded
// from the meadow's seed), a few octaves pushed down into wider lowland and smoothed once (Red Blob Games, "Making maps
// with noise"), its glade held nearly even where she starts and the stream's valley carved along its course.
//
// She lowers and raises it with a small soft brush (Unreal's and Unity's raise and lower, with a smoothstep falloff):
// a tap moves her cell a step and the cells round it less, to nothing by BRUSH_REACH; a dig puts a little of the dug
// soil back as a rim round the hole. After each tap the land round it settles (thermal erosion with a talus limit): no
// cell stands more than TALUS above the next, half the excess moving down each pass, so a hole is a bowl, not a well.

// How high the natural land runs, lowest hollow to highest hill, in cells.
export const RELIEF = 0.9;
// One dig or raise at her cell; dug no deeper than DEEPEST below the natural land, raised no higher than HIGHEST.
export const LAND_STEP = 0.25;
export const DEEPEST = 3 * LAND_STEP;
export const HIGHEST = 4 * LAND_STEP;
// How far round her cell a dig reaches, small as Mick asked for holes (voice.note_bdc3cb7e8dc9: "make it a small
// radius"), and a raise, wider so taps build a round hill; and where a dig's rim stands, taking RIM_SHARE of the soil.
export const BRUSH_REACH = 1.2;
export const RAISE_REACH = 2;
const RIM_FROM = 1.2;
const RIM_TO = 1.8;
const RIM_SHARE = 0.25;
// The steepest the land settles to, a cell to the next; the most passes it settles in, and how far round her tap.
export const TALUS = 1.6 * LAND_STEP;
const SETTLE_MOST = 40;
const SETTLE_REACH = 4;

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
// The stream (water.ts) runs level, its water at STREAM_SURFACE, below all the natural land, STREAM_DEPTH deep over its
// bed: the cells whose middles lie within BED_REACH of its course, a run of cells joined across or down. Its valley
// rises from just over its water to the land round it over VALLEY cells.
export const STREAM_SURFACE = -0.1;
export const STREAM_DEPTH = 0.12;
const BED_REACH = 0.72;
const VALLEY = 4;
const VALLEY_FLOOR = 0.04;
// A stream of its own for the land, so the land never shifts where the meadow's own draws fall.
const LAND_SEED = 0x5bd1e995;
const RISE_SEED = 0x27d4eb2f;

// The stream's bed: 1 for each cell of a meadow this many cells a side whose middle lies within BED_REACH of its course.
export function streamBed(size: number, stream: WaterBody | undefined): Uint8Array {
  const bed = new Uint8Array(size * size);
  if (stream === undefined) return bed;
  for (let cell = 0; cell < bed.length; cell += 1) {
    if (nearestOnCourse(stream, (cell % size) + 0.5, Math.floor(cell / size) + 0.5).distance <= BED_REACH) bed[cell] = 1;
  }
  return bed;
}

// The natural land of a forest from this seed, a meadow this many cells a side, with the stream's valley carved if it has
// one.
export function naturalLand(seed: number, size: number, stream?: WaterBody): Float32Array {
  const noise = new SimplexNoise({ random: mulberry32(seed ^ LAND_SEED) });
  const cells = size * size;
  const raw = new Float32Array(cells);
  const total = OCTAVES.reduce((sum, strength) => sum + strength, 0);
  for (let cell = 0; cell < cells; cell += 1) {
    const [u, v] = [(cell % size) + 0.5 - size / 2, Math.floor(cell / size) + 0.5 - size / 2];
    let sum = 0;
    OCTAVES.forEach((strength, octave) => {
      const scale = 2 ** octave / WAVELENGTH;
      sum += strength * (0.5 + 0.5 * noise.noise(u * scale + octave * 17.3, v * scale - octave * 9.1));
    });
    raw[cell] = (sum / total) ** LOWLAND;
  }
  // Smoothed once, then set to the land's relief.
  const smoothed = average(raw, size);
  let [low, high] = [Infinity, -Infinity];
  for (const value of smoothed) [low, high] = [Math.min(low, value), Math.max(high, value)];
  const height = new Float32Array(cells);
  const bed = streamBed(size, stream);
  const turn = Math.PI * (1.05 + 0.4 * mulberry32(seed ^ RISE_SEED)());
  const [riseU, riseV] = [Math.cos(turn) * RISE_AWAY, Math.sin(turn) * RISE_AWAY];
  for (let cell = 0; cell < cells; cell += 1) {
    const [u, v] = [(cell % size) + 0.5 - size / 2, Math.floor(cell / size) + 0.5 - size / 2];
    let h = (RELIEF * (smoothed[cell]! - low)) / (high - low || 1);
    const held = GLADE_HOLD * (1 - smooth((Math.max(Math.abs(u), Math.abs(v)) - GLADE_FLAT) / GLADE_BLEND));
    h += (MIDDLING - h) * held;
    h += (RISE_TOP - h) * (1 - smooth(Math.hypot(u - riseU, v - riseV) / RISE_REACH));
    if (stream !== undefined) {
      const away = nearestOnCourse(stream, u + size / 2, v + size / 2).distance;
      const floor = STREAM_SURFACE + VALLEY_FLOOR;
      h = bed[cell] === 1 ? STREAM_SURFACE - STREAM_DEPTH : floor + (h - floor) * smooth((away - BED_REACH) / VALLEY);
      if (bed[cell] === 0) h = Math.max(h, floor);
    }
    height[cell] = h;
  }
  return height;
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

// Her dig at (x, y): her cell a step lower and the cells round it less, a quarter of the dug soil put back as a rim, then
// the land round it settles. Never in the stream's bed; whether it dug.
export function lower(height: Float32Array, natural: ArrayLike<number>, size: number, x: number, y: number, bed?: ArrayLike<number>): boolean {
  return sculpt(height, natural, size, x, y, -1, bed);
}

// Her raise at (x, y): her cell a step higher and the cells round it less, then the land round it settles.
export function raise(height: Float32Array, natural: ArrayLike<number>, size: number, x: number, y: number, bed?: ArrayLike<number>): boolean {
  return sculpt(height, natural, size, x, y, 1, bed);
}

function sculpt(height: Float32Array, natural: ArrayLike<number>, size: number, x: number, y: number, way: 1 | -1, bed?: ArrayLike<number>): boolean {
  const [i, j] = [Math.floor(x), Math.floor(y)];
  if (i < 0 || j < 0 || i >= size || j >= size || bed?.[j * size + i] === 1) return false;
  const [cx, cy] = [i + 0.5, j + 0.5];
  let dug = 0;
  const brush = way < 0 ? BRUSH_REACH : RAISE_REACH;
  const reach = Math.ceil(Math.max(RIM_TO, brush));
  for (let b = Math.max(0, j - reach); b <= Math.min(size - 1, j + reach); b += 1) {
    for (let a = Math.max(0, i - reach); a <= Math.min(size - 1, i + reach); a += 1) {
      const cell = b * size + a;
      const away = Math.hypot(a + 0.5 - cx, b + 0.5 - cy);
      if (away >= brush || bed?.[cell] === 1) continue;
      const moved = keep(height[cell]! + way * LAND_STEP * (1 - smooth(away / brush)), natural[cell]!) - height[cell]!;
      height[cell] = height[cell]! + moved;
      dug -= moved;
    }
  }
  if (way < 0 && dug > 0) {
    const ring: number[] = [];
    for (let b = Math.max(0, j - reach); b <= Math.min(size - 1, j + reach); b += 1) {
      for (let a = Math.max(0, i - reach); a <= Math.min(size - 1, i + reach); a += 1) {
        const away = Math.hypot(a + 0.5 - cx, b + 0.5 - cy);
        if (away >= RIM_FROM && away <= RIM_TO && bed?.[b * size + a] !== 1) ring.push(b * size + a);
      }
    }
    for (const cell of ring) height[cell] = keep(height[cell]! + (RIM_SHARE * dug) / ring.length, natural[cell]!);
  }
  settle(height, size, i, j, bed);
  for (let b = Math.max(0, j - SETTLE_REACH - 1); b <= Math.min(size - 1, j + SETTLE_REACH + 1); b += 1) {
    for (let a = Math.max(0, i - SETTLE_REACH - 1); a <= Math.min(size - 1, i + SETTLE_REACH + 1); a += 1) height[b * size + a] = keep(height[b * size + a]!, natural[b * size + a]!);
  }
  return true;
}

// The land round (i, j) settles: wherever a cell stands more than TALUS above the next across or down, half the excess
// moves down to it, pass after pass. The stream's bed neither gives nor takes.
function settle(height: Float32Array, size: number, i: number, j: number, bed?: ArrayLike<number>): void {
  for (let pass = 0; pass < SETTLE_MOST; pass += 1) {
    let moved = false;
    for (let b = Math.max(0, j - SETTLE_REACH); b <= Math.min(size - 1, j + SETTLE_REACH); b += 1) {
      for (let a = Math.max(0, i - SETTLE_REACH); a <= Math.min(size - 1, i + SETTLE_REACH); a += 1) {
        const cell = b * size + a;
        if (bed?.[cell] === 1) continue;
        for (const next of [a + 1 < size ? cell + 1 : -1, b + 1 < size ? cell + size : -1]) {
          if (next < 0 || bed?.[next] === 1) continue;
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

// A height kept between the deepest she can dig and the highest she can raise, from the natural land's.
function keep(height: number, natural: number): number {
  return Math.min(natural + HIGHEST, Math.max(natural - DEEPEST, height));
}

// The land averaged over each cell and the eight round it.
function average(height: Float32Array, size: number): Float32Array {
  const out = new Float32Array(height.length);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let [sum, count] = [0, 0];
      for (let b = Math.max(0, y - 1); b <= Math.min(size - 1, y + 1); b += 1) {
        for (let a = Math.max(0, x - 1); a <= Math.min(size - 1, x + 1); a += 1) [sum, count] = [sum + height[b * size + a]!, count + 1];
      }
      out[y * size + x] = sum / count;
    }
  }
  return out;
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
