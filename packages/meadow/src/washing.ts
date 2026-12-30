import { BROOK_DEEP, type BrookNear, type Near, type River, upMountains } from "./river.ts";

// How water shapes the land (ADR-0046 D2; Mick, voice.note_1a98e1d4b8f7: "if she greens a space enough, then the bare land around
// it washes away and turns into the river where there are no plants?"): running water wears away the bare ground in its path, and
// what is planted holds. There is no digging in it, and no fluid physics: only how high the water runs, whether anything's roots
// hold a cell, and a slow wear of the cells beside the water, one after another outward from it.
//
// The river, running high with her rain, takes its bare banks a cell at a time, out to WASH_REACH at most, further in one place than
// the next. A cell goes only once the one between it and the water has gone, so what is planted shelters all behind it, and no
// piece of land is ever cut off as an island. The stones across the river hold the banks they reach, so there is always a way over;
// so do rocks, trees and burrows the ground they stand in, and the mountains' rock. It never comes back: that is the river's now.
//
// A stream her rain makes (river.ts's brooks) keeps its own narrow channel. While it runs over bare ground it wears a wide bed
// round that, which wanders slowly from side to side, wearing one bank and silting up the other, and runs muddy. Where a bank is
// planted, roots reach a cell further out over the bed: nothing wears there, and what was worn silts up again, till it runs clear in
// the one channel. (Water greens the ground by it in time, so rain kept on for some six minutes settles a stream by itself.)

// How often the land wears, in ticks (a step of it is too small to see); and how fast, in cells of height a second, on average.
export const WASH_LOOK = 20;
export const WASH_RATE = 0.0065;
// A stream wears its bed sooner than the river its banks, and silts it up again more slowly.
const BROOK_RATE = 0.015;
const SILT_RATE = 0.01;
// How high the river must run to wear its banks: a little over how it opens, so only with her rain or for a while after it.
export const WASHES_FROM = 0.55;
// How far past its banks it takes the ground, at the least and the most; how deep under them; and from how deep it is river.
const WASH_LEAST = 0.9;
export const WASH_REACH = 2.4;
const WASH_DEEP = 0.36;
const WASHED_FROM = 0.25;
// The same of a stream, whose bed is this wide (half) over bare ground, and wanders this far either way, once round in this many
// seconds of its running.
const BED_WIDE = 2.3;
const WANDERS = 1.4;
const WANDERS_IN = 270;
export const BROOK_REACH = BED_WIDE + WANDERS;
const BROOK_WASH_DEEP = 0.22;
const BROOK_WASHED_FROM = 0.12;
const BROOK_SILTED = 0.06;
// The streams fill in this many seconds of rain, and run dry in this many of sun, once the sun has been out a while; how deep one stands, full; and from what level it wears.
export const BROOK_FILLS = 45;
export const BROOK_EMPTIES = 120;
const BROOK_FULL = 0.26;
const BROOK_WASHES = 0.5;
// Green ground (the meadow's GREEN_GROUND) is planted: its roots hold it. Once it is green no more, drowned, grazed or dried, they hold for this many seconds
// yet, so a bank under water for a spell of rain, and till the river falls after it, still holds; under a flood that lasts, only its trees do.
export const ROOTS_LAST = 600;
// How far past its own footprint a tree, a rock or a burrow holds the ground, in cells.
export const HOLDS_ROUND = 0.8;
// The mountains, from this far up them, are rock.
const ROCK_FROM = 0.2;
// How much of its mud water keeps each look, and how much of that it shares evenly with the water beside it, so it drifts out into a soft
// stain and settles; and how muddy the river runs where it wears, for it is deeper than a stream.
const MUD_KEEPS = 0.94;
const MUD_SPREADS = 0.6;
const RIVER_MUD = 0.75;

// What of the land lies in the water's path: the river's, a stream's own channel, or the ground either side of one.
const RIVERSIDE = 1;
const CHANNEL = 2;
const STREAMSIDE = 3;

export interface Land {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export interface Washing {
  // How muddy the water on each cell runs, 0 to 1.
  readonly mud: Float32Array;
  // 1 on a stream's bed as it lies now.
  readonly bed: Uint8Array;
  // How high the streams run now, 0 dry to 1 full.
  readonly level: number;
  reset(river: River | undefined): void;
  // The cell at (x, y) of a forest newly made; `near` where the river lies from it.
  make(x: number, y: number, near: Near): void;
  // The cell's ground stands green, or not, for this many seconds.
  rooted(cell: number, green: boolean, seconds: number): void;
  // The streams fill or run dry over this many seconds.
  run(seconds: number, raining: boolean, dries: boolean): void;
  // How high a stream's water stands on this cell of its bed.
  surface(cell: number, riverLevel: number): number;
  // Wears the land for this many seconds; whether its heights changed, and whether the water has other cells to run in.
  wear(land: Land, seconds: number, riverLevel: number, holds: ArrayLike<number>): { worn: boolean; moved: boolean };
}

// `height` is worn, never above `natural`; `channel` holds 2 on each of the river's cells, and so on each it takes.
export function createWashing(size: number, height: Float32Array, natural: ArrayLike<number>, channel: Uint8Array, open: ArrayLike<number>): Washing {
  const cells = size * size;
  const mud = new Float32Array(cells);
  const muddied = new Float32Array(cells);
  const bed = new Uint8Array(cells);
  const roots = new Float32Array(cells);
  const path = new Uint8Array(cells);
  // For a cell in the path: the cell next to it toward the water's line, and the one away from it; how high the bank there stands; how
  // readily it wears; and, by a stream, how far off its line it lies, one side of it below 0, how far up it, and its winding's phase.
  const inward = new Int32Array(cells);
  const outward = new Int32Array(cells);
  const bank = new Float32Array(cells);
  const wears = new Float32Array(cells);
  const off = new Float32Array(cells);
  const up = new Float32Array(cells);
  const phase = new Float32Array(cells);
  // The river beside a stream's bed near its mouth, where it backs up into it.
  const mouth = new Float32Array(cells);
  let river: River | undefined;
  let level = 0;
  // How long the streams have run, in seconds: what their beds wander by.
  let ran = 0;

  const cellAt = (x: number, y: number): number => Math.min(size - 1, Math.max(0, Math.floor(y))) * size + Math.min(size - 1, Math.max(0, Math.floor(x)));

  // Which way the water's line, at (lx, ly), lies from the cell, and what is behind it.
  function facing(cell: number, x: number, y: number, lx: number, ly: number): void {
    const [dx, dy] = [lx - x, ly - y];
    // The next cell the way it mostly lies, corners too.
    const most = Math.max(Math.abs(dx), Math.abs(dy)) || 1;
    const [sx, sy] = [Math.round(dx / most), Math.round(dy / most)];
    inward[cell] = cellAt(x + sx, y + sy);
    outward[cell] = cellAt(x - sx, y - sy);
  }

  function make(i: number, j: number, near: Near): void {
    if (river === undefined) return;
    const [cell, x, y] = [j * size + i, i + 0.5, j + 0.5];
    const { away, half, at, along, side } = near;
    if (away < half) return;
    const brook: BrookNear | undefined = river.brookNear(x, y);
    wears[cell] = 0.65 + 0.7 * unevenness(i, j);
    if (brook !== undefined && brook.away < brook.half && brook.along < brook.brook.long - 1) {
      path[cell] = CHANNEL;
      bed[cell] = 1;
    } else if (upMountains(at) < ROCK_FROM && !river.crossing(x, y) && away < half + reachOf(along, side)) {
      path[cell] = RIVERSIDE;
      bank[cell] = river.bank(at);
      facing(cell, x, y, river.courseAt(at), at);
      return;
    } else if (brook !== undefined && brook.away < BROOK_REACH && brook.along < brook.brook.long - 2 && !river.crossing(x, y)) {
      path[cell] = STREAMSIDE;
      facing(cell, x, y, brook.x, brook.y);
    } else return;
    bank[cell] = brook.bank;
    off[cell] = brook.side * brook.away;
    up[cell] = brook.along;
    phase[cell] = brook.brook.phase;
    // Where the river runs higher than the stream, it stands in its mouth, less with each cell up it.
    mouth[cell] = river.surface(at, 0) - 0.1 * Math.max(0, away - half);
  }

  // How far over from its line a stream's bed lies at this cell now, and to which side.
  const wander = (cell: number): number => WANDERS * Math.sin(up[cell]! * 0.6 + phase[cell]! + (ran / WANDERS_IN) * Math.PI * 2);

  function wear({ minX, minY, maxX, maxY }: Land, seconds: number, riverLevel: number, holds: ArrayLike<number>): { worn: boolean; moved: boolean } {
    let [worn, moved] = [false, false];
    if (river === undefined) return { worn, moved };
    const [high, running] = [riverLevel >= WASHES_FROM, level >= BROOK_WASHES];
    if (running) ran += seconds;
    muddied.fill(0);
    for (let y = minY; y < maxY; y += 1) {
      for (let x = minX; x < maxX; x += 1) {
        const cell = y * size + x;
        const kind = path[cell]!;
        if (kind === 0 || kind === CHANNEL) continue;
        const [to, from] = [inward[cell]!, outward[cell]!];
        const held = holds[cell] === 1 || roots[cell]! > 0;
        const step = seconds * wears[cell]!;
        const now = height[cell]!;
        if (kind === RIVERSIDE) {
          if (!high || held || channel[to] !== 2) continue;
          const deep = Math.min(natural[cell]!, bank[cell]! - WASH_DEEP);
          if (now <= deep) continue;
          height[cell] = Math.max(deep, now - WASH_RATE * step);
          worn = true;
          muddied[cell] = RIVER_MUD;
          if (channel[cell] !== 2 && height[cell]! < bank[cell]! - WASHED_FROM) [channel[cell], moved] = [2, true];
          continue;
        }
        if (!running) continue;
        // Its bed over bare ground, where it lies now; and none where the bank is planted.
        const planted = held || holds[from] === 1 || roots[from]! > 0;
        const across = Math.abs(off[cell]! - wander(cell));
        if (planted || across > BED_WIDE + 0.3) {
          // Silted up from its outer side in.
          if (now >= natural[cell]! || (bed[from] === 1 && path[from] === STREAMSIDE)) continue;
          height[cell] = Math.min(natural[cell]!, now + SILT_RATE * step);
          worn = true;
          if (bed[cell] === 1) {
            muddied[cell] = Math.max(muddied[cell]!, planted ? 0.2 : 0.8);
            if (height[cell]! >= Math.min(natural[cell]!, bank[cell]! - BROOK_SILTED)) [bed[cell], moved] = [0, true];
          }
        } else if (across < BED_WIDE && (bed[to] === 1 || channel[to] === 2)) {
          muddied[to] = Math.max(muddied[to]!, 0.8);
          const deep = Math.min(natural[cell]!, bank[cell]! - BROOK_WASH_DEEP);
          if (now <= deep) {
            if (bed[cell] === 1) muddied[cell] = 0.8;
            continue;
          }
          height[cell] = Math.max(deep, now - BROOK_RATE * step);
          worn = true;
          muddied[cell] = 1;
          if (bed[cell] === 0 && height[cell]! < bank[cell]! - BROOK_WASHED_FROM) [bed[cell], moved] = [1, true];
        }
      }
    }
    // The mud drifts through the water round where it is stirred up, and settles.
    for (let y = minY; y < maxY; y += 1) {
      for (let x = minX; x < maxX; x += 1) {
        const cell = y * size + x;
        if (open[cell] !== 1) continue;
        let [sum, many] = [0, 0];
        for (const next of [x > minX ? cell - 1 : cell, x < maxX - 1 ? cell + 1 : cell, y > minY ? cell - size : cell, y < maxY - 1 ? cell + size : cell]) if (open[next] === 1) [sum, many] = [sum + mud[next]!, many + 1];
        const drifted = Math.max(muddied[cell]!, MUD_KEEPS * (mud[cell]! + ((many === 0 ? mud[cell]! : sum / many) - mud[cell]!) * MUD_SPREADS));
        muddied[cell] = drifted < 0.02 ? 0 : drifted;
      }
    }
    for (let y = minY; y < maxY; y += 1) for (let cell = y * size + minX; cell < y * size + maxX; cell += 1) mud[cell] = open[cell] === 1 ? muddied[cell]! : 0;
    return { worn, moved };
  }

  return {
    mud,
    bed,
    get level() {
      return level;
    },
    reset(fresh) {
      river = fresh;
      [level, ran] = [0, 0];
      for (const column of [mud, bed, roots, path]) column.fill(0);
    },
    make,
    rooted(cell, green, seconds) {
      if (green) roots[cell] = ROOTS_LAST;
      else if (roots[cell]! > 0) roots[cell] = Math.max(0, roots[cell]! - seconds);
    },
    run(seconds, raining, dries) {
      if (raining) level = Math.min(1, level + seconds / BROOK_FILLS);
      else if (dries) level = Math.max(0, level - seconds / BROOK_EMPTIES);
    },
    surface(cell, riverLevel) {
      const own = bank[cell]! - BROOK_DEEP + BROOK_FULL * level;
      const backed = mouth[cell]! + (river === undefined ? 0 : river.surface(0, riverLevel) - river.surface(0, 0));
      // Dry, nothing stands in it but what the river sends up it.
      return level === 0 ? backed : Math.max(own, backed);
    },
    wear,
  };
}

// How far past its banks the river can take the ground, this far along it on this side: more in one place than the next.
function reachOf(along: number, side: number): number {
  return WASH_LEAST + (WASH_REACH - WASH_LEAST) * (0.5 + 0.5 * Math.sin(along * 0.55 + side * 1.7 + 0.8 * Math.sin(along * 0.23)));
}

// A cell's own number, 0 to 1, always the same: some ground is softer than the next.
function unevenness(x: number, y: number): number {
  let t = Math.imul(x + 1, 0x1f123bb5) ^ Math.imul(y + 1, 0x05491333);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
