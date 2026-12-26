// The cracks in dried ground (ADR-0045 D1): one net of them, drawn once in code and read by the ground's own shader, so they
// run on from cell to cell between smooth plates of earth no two alike, and lie on the land under its own light and
// shadow. Each crack opens in its own time, first as a hairline, then wide.

// The net repeats every this many cells, drawn at this many texels a side.
export const NET_CELLS = 12;
export const NET_TEXELS = 384;
// Plates a side of the net, and the smaller ones whose edges make the fine cracks within them.
const PLATES = 13;
const SMALL_PLATES = 27;
// How far from a crack the net holds, in cells.
const NET_REACH = 0.25;
// How round the plates' corners are, and how far their edges waver, in cells.
const ROUND = 0.12;
const WAVER = 0.07;
// What share of the fine plates' edges are cracked at all.
const FINE_SHARE = 0.4;
// How far from a crack its lit or shaded lip reaches, in cells.
const LIP = 0.11;

// Half the widest crack's width once it is wide open, in cells: the later one opens the narrower it stays, the last a
// hairline, and all are narrower or wider by the land's own slow drift. And how soft its edge is.
const HALF_WIDTH = 0.045;
const NARROWER = 0.62;
const SOFT = 0.017;
// How much later than the first cracks the last begin to open, as a share of the whole.
const LATER = 0.55;

// Which way the sun lies along the ground, as the lips are lit.
type Toward = readonly [number, number];

// The net, four bytes a texel: how far the nearest crack is (0 on it, 1 at NET_REACH or more), how light its plate is
// drawn there (a half as the earth is; a crack's lip facing the sun lighter, the one turned from it darker), when that crack opens (0
// first, 1 last), and how far the nearest fine crack is.
export function crackNet([sunX, sunZ]: Toward = [-0.92, 0.39]): Uint8Array {
  const net = new Uint8Array(NET_TEXELS * NET_TEXELS * 4);
  const plates = platesOf(PLATES, 0.42, 11);
  const small = platesOf(SMALL_PLATES, 0.42, 29);
  const turn = (2 * Math.PI) / NET_CELLS;
  const byte = (value: number): number => Math.round(Math.min(1, Math.max(0, value)) * 255);
  for (let row = 0; row < NET_TEXELS; row += 1) {
    for (let column = 0; column < NET_TEXELS; column += 1) {
      const u = ((column + 0.5) / NET_TEXELS) * NET_CELLS;
      const v = ((row + 0.5) / NET_TEXELS) * NET_CELLS;
      const x = u + WAVER * (Math.sin(turn * (5 * v + 2 * u)) + 0.5 * Math.sin(turn * (11 * v - 3 * u) + 1.3));
      const z = v + WAVER * (Math.sin(turn * (6 * u - v) + 2.1) + 0.5 * Math.sin(turn * (10 * u + 4 * v) + 0.6));
      const at = (row * NET_TEXELS + column) * 4;
      plates(x, z);
      const lip = Math.max(0, 1 - near.away / LIP);
      net[at] = byte(near.away / NET_REACH);
      net[at + 1] = byte(0.5 + 0.14 * (near.own - 0.5) + 0.4 * lip * (near.outX * sunX + near.outZ * sunZ));
      net[at + 2] = byte(near.edge);
      small(x, z);
      net[at + 3] = near.edge < FINE_SHARE ? byte(near.away / NET_REACH) : 255;
    }
  }
  return net;
}

// The nearest edge to the point last asked of: how far, which way out over it, and its own and its plate's own number, 0 to 1.
const near = { away: 0, outX: 0, outZ: 0, edge: 0, own: 0 };

// A net of plates, `many` a side, each round its own middle; asked of a point, it leaves what is there in `near`.
function platesOf(many: number, strays: number, seed: number): (x: number, z: number) => void {
  const wide = NET_CELLS / many;
  const middles = new Float64Array(many * many * 2);
  for (let k = 0; k < many * many; k += 1) {
    middles[k * 2] = 0.5 + strays * (2 * chance(k, seed) - 1);
    middles[k * 2 + 1] = 0.5 + strays * (2 * chance(k, seed + 1) - 1);
  }
  // Each square of the net: its own middle, and those of the 24 round it, nearest first, with their plates, laid out once.
  const ring = Array.from({ length: 25 }, (_, k) => [(k % 5) - 2, Math.floor(k / 5) - 2] as const).sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
  const roundX = new Float64Array(many * many * 25);
  const roundZ = new Float64Array(many * many * 25);
  const roundPlate = new Int32Array(many * many * 25);
  const owns = Float64Array.from({ length: many * many }, (_, plate) => chance(plate, seed + 2));
  const wrap = (i: number): number => (i + many) % many;
  for (let square = 0; square < many * many; square += 1) {
    for (let k = 0; k < 25; k += 1) {
      const [i, j] = ring[k]!;
      const plate = wrap(Math.floor(square / many) + j) * many + wrap((square % many) + i);
      roundX[square * 25 + k] = i + middles[plate * 2]!;
      roundZ[square * 25 + k] = j + middles[plate * 2 + 1]!;
      roundPlate[square * 25 + k] = plate;
    }
  }
  return (x, z) => {
    let px = x / wide;
    let pz = z / wide;
    let column = Math.floor(px);
    let row = Math.floor(pz);
    px -= column;
    pz -= row;
    column = ((column % many) + many) % many;
    row = ((row % many) + many) % many;
    // The plate it is on: the one whose middle is nearest, of the nine round it.
    const square = (row * many + column) * 25;
    let least = Infinity;
    let on = 0;
    for (let k = 0; k < 9; k += 1) {
      const dx = roundX[square + k]! - px;
      const dz = roundZ[square + k]! - pz;
      const away = dx * dx + dz * dz;
      if (away < least) {
        least = away;
        on = k;
      }
    }
    const own = roundPlate[square + on]!;
    const ox = roundX[square + on]! - px;
    const oz = roundZ[square + on]! - pz;
    // To the edge halfway to each plate round it, their corners rounded.
    let nearest = Infinity;
    let smoothed = Infinity;
    let other = own;
    for (let k = 0; k < 25; k += 1) {
      if (k === on) continue;
      const dx = roundX[square + k]! - px;
      const dz = roundZ[square + k]! - pz;
      const ex = dx - ox;
      const ez = dz - oz;
      const twice = dx * dx + dz * dz - least;
      const squared = ex * ex + ez * ez;
      // Further than any that could touch the nearest so far.
      const reach = 2 * (nearest + ROUND);
      if (twice * twice > reach * reach * squared) continue;
      const length = Math.sqrt(squared);
      const away = twice / (2 * length);
      if (away < nearest) {
        nearest = away;
        other = roundPlate[square + k]!;
        near.outX = ex / length;
        near.outZ = ez / length;
      }
      const blend = Math.max(0, 1 - Math.abs(smoothed - away) / ROUND);
      smoothed = Math.min(smoothed, away) - (blend * blend * ROUND) / 4;
    }
    near.away = Math.max(0, smoothed) * wide;
    near.own = owns[own]!;
    near.edge = chance(Math.min(own, other) * many * many + Math.max(own, other), seed + 3);
  };
}

function chance(k: number, seed: number): number {
  let mixed = Math.imul(k + 1, 0x9e3779b1) ^ Math.imul(seed, 0x85ebca6b);
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x2c1b3c6d);
  mixed = Math.imul(mixed ^ (mixed >>> 12), 0x297a2d39);
  return ((mixed ^ (mixed >>> 15)) >>> 0) / 2 ** 32;
}

// How much a point is drawn as crack, 0 to 1, where the ground has cracked this far (0 to 1), by the net there and the
// land's drift (0 to 1). The shader's own sum (CRACKS_GLSL), in JS.
export function crackAt(opened: number, away: number, later: number, drift: number): number {
  const wide = Math.min(1, Math.max(0, opened * (1 + LATER) - later * LATER));
  const half = HALF_WIDTH * (1 - NARROWER * later) * (0.7 + 0.6 * drift) * wide;
  const t = Math.min(1, Math.max(0, (half + SOFT - away * NET_REACH) / (2 * SOFT)));
  return t * t * (3 - 2 * t) * Math.min(1, wide * 5);
}

// The same, for the ground's shader: crackAt, and fineCrackAt, the hairlines within the plates, which come last.
export const CRACKS_GLSL = /* glsl */ `
float crackAt(float opened, float away, float later, float drift) {
  float wide = clamp(opened * ${(1 + LATER).toFixed(2)} - later * ${LATER.toFixed(2)}, 0.0, 1.0);
  float half_ = ${HALF_WIDTH.toFixed(4)} * (1.0 - ${NARROWER.toFixed(2)} * later) * (0.7 + 0.6 * drift) * wide;
  float t = clamp((half_ + ${SOFT.toFixed(4)} - away * ${NET_REACH.toFixed(2)}) / ${(2 * SOFT).toFixed(4)}, 0.0, 1.0);
  return t * t * (3.0 - 2.0 * t) * min(1.0, wide * 5.0);
}
float fineCrackAt(float opened, float away) {
  return (1.0 - smoothstep(0.0, ${(2 * SOFT).toFixed(4)}, away * ${NET_REACH.toFixed(2)})) * smoothstep(0.5, 1.0, opened);
}
`;
