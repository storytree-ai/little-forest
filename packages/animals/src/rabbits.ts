import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { GRASS_FLOOR, type Meadow } from "@little-forest/meadow/meadow";

import { forestGap } from "./gap.ts";
import { createWays } from "./ways.ts";

// The rabbits: the meadow's grazing loop. Never placed by her, they hop in through the gap once the glade's grass has
// been lush for a while, hop to the best grass near them and munch it down (it regrows from its floor, so the roots
// survive), and more come while there is grass for each. Too many for the grass eat it past what it can regrow (Noy-Meir
// 1975's tipping point): patches go pale and bare, and when the glade stays bare a rabbit shows its hunger, thin and
// slow, sniffing at bare ground, then hops out by the gap; one by one they go until the grass comes back. They eat
// grass, never her flowers, and they never die. Wherever they hop they go round the solid things in the way (ways.ts),
// never through one. Structure of arrays, packed (the last rabbit takes a leaver's place), ticked with the meadow at
// its fixed rate, seeded.

// The first rabbit comes once the glade's lushness (its mean grass) has held at ARRIVE_LUSHNESS for ARRIVE_AFTER
// seconds; another each time it holds that long while there is GRASS_PER_RABBIT of the glade's grass for every rabbit and
// one more, up to RABBITS_MOST.
export const ARRIVE_LUSHNESS = 0.6;
export const ARRIVE_AFTER = 4;
export const GRASS_PER_RABBIT = 7;
export const RABBITS_MOST = 10;
// Rabbits go hungry when lushness falls below LEAVE_LUSHNESS, held for HUNGRY_AFTER seconds: then one rabbit shows its
// hunger for HUNGRY_SECONDS and leaves, and the count starts again. The leaving line is well under the arriving line, so
// rabbits never flicker in and out; a hungry rabbit whose meadow comes back over the arriving line grazes again.
export const LEAVE_LUSHNESS = 0.3;
export const HUNGRY_AFTER = 5;
export const HUNGRY_SECONDS = 6;
// How far a rabbit looks for grass, in cells, and how much less a cell's grass seems for each cell further off.
export const GRAZE_REACH = 3;
// It grazes no closer than this to the glade's near sides (its high x and y, nearest her), whose bushes would hide it.
export const NEAR_SIDE = 1;
const FURTHER_COSTS = 0.05;
// A rabbit munches a cell for up to MUNCH_SECONDS, eating EAT_RATE of its grass a second, and moves on sooner once it
// has eaten it down to EATEN_DOWN.
export const MUNCH_SECONDS = 3;
export const EAT_RATE = 0.3;
const EATEN_DOWN = 0.12;
// Hopping speeds, in cells a second: brisk while grazing, slow and short when hungry, a tired pace on the way out. Each
// hop takes HOP_SECONDS.
export const HOP_SPEED = 1.5;
export const HUNGRY_SPEED = 0.35;
export const LEAVE_SPEED = 0.9;
export const HOP_SECONDS = 0.4;

export const ARRIVING = 0;
export const GRAZING = 1;
export const HUNGRY = 2;
export const LEAVING = 3;
export type RabbitState = typeof ARRIVING | typeof GRAZING | typeof HUNGRY | typeof LEAVING;

// How far beyond the glade's sides the rabbits' ways run, in cells: out past where they wait beyond the gap.
const WAYS_BEYOND = 4;
// How a rabbit's going along its way stands.
const ARRIVED = 0;
const MOVING = 1;
const STUCK = 2;

export interface RabbitsOptions {
  seed?: number;
  // The most rabbits the pool holds: RABBITS_MOST in the game, more for the performance harness's crowd.
  most?: number;
}

export interface Rabbits {
  readonly count: number;
  // Per rabbit, the first count of each: a lasting id, where it is (in meadow cells) and was a tick ago, which way it
  // faces (radians in the meadow's plane, from +x toward +y) and its state.
  readonly id: Int32Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly lastX: Float32Array;
  readonly lastY: Float32Array;
  readonly heading: Float32Array;
  readonly state: Uint8Array;
  // The cell a grazing rabbit makes for or munches, or the bare cell a hungry one sniffs at (-1 for none); 1 while it
  // munches; 1 on the tick it chose its grass; how far through a hop it is (0 standing, rising to 1 as it lands).
  readonly target: Int32Array;
  readonly munching: Uint8Array;
  readonly picked: Uint8Array;
  readonly hop: Float32Array;
  // The glade's lushness, as last measured.
  readonly lushness: number;
  // How many are hungry or on their way out, for the forest's health.
  readonly hungry: number;
  // The most rabbits the pool holds.
  readonly most: number;
  tick(): void;
  // Starts over for a fresh meadow: every rabbit gone at once, and the count toward the next drawn afresh from the seed.
  reset(seed: number): void;
  // For the performance harness only, never her play: a rabbit already in the glade at (x, y), grazing. Its index, or
  // -1 if the pool is full.
  crowdIn(x: number, y: number): number;
}

// The glade's lushness: the mean grass over its cells.
export function lushness(meadow: Meadow): number {
  return gladeGrass(meadow) / (meadow.glade.max - meadow.glade.min) ** 2;
}

function gladeGrass(meadow: Meadow): number {
  const { min, max } = meadow.glade;
  let sum = 0;
  for (let y = min; y < max; y += 1) for (let x = min; x < max; x += 1) sum += meadow.grass[y * meadow.size + x]!;
  return sum;
}

export function createRabbits(meadow: Meadow, { seed = 1, most = RABBITS_MOST }: RabbitsOptions = {}): Rabbits {
  const id = new Int32Array(most);
  const x = new Float32Array(most);
  const y = new Float32Array(most);
  const lastX = new Float32Array(most);
  const lastY = new Float32Array(most);
  const heading = new Float32Array(most);
  const state = new Uint8Array(most);
  const target = new Int32Array(most);
  const munching = new Uint8Array(most);
  const picked = new Uint8Array(most);
  const hop = new Float32Array(most);
  // A munching rabbit's time at its cell, or a hungry rabbit's time left; the leg of its way out (0 to the gap, 1
  // beyond it); where in its cell it sits to munch.
  const timer = new Float32Array(most);
  const leg = new Uint8Array(most);
  const spotX = new Float32Array(most);
  const spotY = new Float32Array(most);
  // The way each is following round things: the place it leads to, the meadow's changes it was worked out for, its
  // points (x and y in turn) and how far along them the rabbit is; and a grass cell it found no way to, passed over.
  const wayToX = new Float64Array(most);
  const wayToY = new Float64Array(most);
  const wayFor = new Int32Array(most).fill(-1);
  const along = new Int32Array(most);
  const avoid = new Int32Array(most).fill(-1);
  const route: number[][] = Array.from({ length: most }, () => []);
  const columns = [id, x, y, lastX, lastY, heading, state, target, munching, picked, hop, timer, leg, spotX, spotY, wayToX, wayToY, wayFor, along, avoid];
  const ways = createWays(meadow, { min: meadow.glade.min - WAYS_BEYOND, max: meadow.glade.max + 1 });
  const gap = forestGap(meadow.size);
  const { size } = meadow;
  const { min, max } = meadow.glade;
  let random = mulberry32(seed);
  let count = 0;
  let nextId = 1;
  let lush = 0;
  // Ticks the glade has held over the arriving line, and under the leaving line.
  let fedTicks = 0;
  let hungryTicks = 0;

  // Hops rabbit toward (tx, ty) at speed, a hop at a time; whether it is there (and has landed).
  function hopTo(rabbit: number, tx: number, ty: number, speed: number): boolean {
    const dx = tx - x[rabbit]!;
    const dy = ty - y[rabbit]!;
    const distance = Math.hypot(dx, dy);
    if (distance <= 1e-4) {
      hop[rabbit] = 0;
      return true;
    }
    heading[rabbit] = Math.atan2(dy, dx);
    hop[rabbit] = (hop[rabbit]! + TICK_SECONDS / HOP_SECONDS) % 1;
    const step = speed * TICK_SECONDS;
    if (distance <= step) {
      x[rabbit] = tx;
      y[rabbit] = ty;
      hop[rabbit] = 0;
      return true;
    }
    x[rabbit] = x[rabbit]! + (dx / distance) * step;
    y[rabbit] = y[rabbit]! + (dy / distance) * step;
    return false;
  }

  function stillClear(rabbit: number): boolean {
    const points = route[rabbit]!;
    let [ax, ay] = [x[rabbit]!, y[rabbit]!];
    for (let k = along[rabbit]!; k + 1 < points.length; k += 2) {
      if (!ways.clear(ax, ay, points[k]!, points[k + 1]!)) return false;
      [ax, ay] = [points[k]!, points[k + 1]!];
    }
    return true;
  }

  // Hops rabbit along its way round things to (tx, ty) at speed: ARRIVED once there, STUCK with no way there.
  function go(rabbit: number, tx: number, ty: number, speed: number): typeof ARRIVED | typeof MOVING | typeof STUCK {
    // Where things stand has changed: its way holds while what is left of it is still clear.
    if (wayFor[rabbit]! >= 0 && wayFor[rabbit] !== meadow.changes && wayToX[rabbit] === tx && wayToY[rabbit] === ty && stillClear(rabbit)) wayFor[rabbit] = meadow.changes;
    if (wayFor[rabbit] !== meadow.changes || wayToX[rabbit] !== tx || wayToY[rabbit] !== ty) {
      const found = ways.way(x[rabbit]!, y[rabbit]!, tx, ty);
      if (found === undefined) {
        wayFor[rabbit] = -1;
        hop[rabbit] = 0;
        return STUCK;
      }
      route[rabbit] = found;
      along[rabbit] = 0;
      [wayToX[rabbit], wayToY[rabbit], wayFor[rabbit]] = [tx, ty, meadow.changes];
    }
    const points = route[rabbit]!;
    if (along[rabbit]! + 1 >= points.length) return ARRIVED;
    const hopping = hop[rabbit]!;
    if (!hopTo(rabbit, points[along[rabbit]!]!, points[along[rabbit]! + 1]!, speed)) return MOVING;
    along[rabbit] = along[rabbit]! + 2;
    if (along[rabbit]! + 1 >= points.length) return ARRIVED;
    // At a bend in its way, its hop carries on.
    hop[rabbit] = (hopping + TICK_SECONDS / HOP_SECONDS) % 1;
    return MOVING;
  }

  // The best grass in reach of the rabbit that no other rabbit is at or making for, a little less for being further
  // off; -1 if there is none.
  function bestGrass(rabbit: number, worth: (cell: number) => number): number {
    const cx = Math.floor(x[rabbit]!);
    const cy = Math.floor(y[rabbit]!);
    const last = max - 1 - NEAR_SIDE;
    // Only grass it can get to, round whatever is in the way.
    const reached = ways.regionOf(x[rabbit]!, y[rabbit]!);
    let best = -1;
    let bestScore = -Infinity;
    for (let j = Math.max(min, cy - GRAZE_REACH); j <= Math.min(last, cy + GRAZE_REACH); j += 1) {
      for (let i = Math.max(min, cx - GRAZE_REACH); i <= Math.min(last, cx + GRAZE_REACH); i += 1) {
        const cell = j * size + i;
        if (cell === avoid[rabbit] || taken(rabbit, cell) || !ways.open(i + 0.5, j + 0.5) || ways.regionOf(i + 0.5, j + 0.5) !== reached) continue;
        const score = worth(cell) - FURTHER_COSTS * Math.hypot(i + 0.5 - x[rabbit]!, j + 0.5 - y[rabbit]!) + random() * 0.01;
        if (score > bestScore) {
          bestScore = score;
          best = cell;
        }
      }
    }
    return best;
  }

  function taken(rabbit: number, cell: number): boolean {
    for (let other = 0; other < count; other += 1) if (other !== rabbit && target[other] === cell) return true;
    return false;
  }

  function aimAt(rabbit: number, cell: number): void {
    target[rabbit] = cell;
    // Somewhere in the middle of the cell, never quite the same spot twice.
    spotX[rabbit] = (cell % size) + 0.3 + random() * 0.4;
    spotY[rabbit] = Math.floor(cell / size) + 0.3 + random() * 0.4;
    // Never in among a solid thing: then the cell's middle, which is clear.
    if (cell >= 0 && !ways.open(spotX[rabbit]!, spotY[rabbit]!)) [spotX[rabbit], spotY[rabbit]] = [(cell % size) + 0.5, Math.floor(cell / size) + 0.5];
  }

  function arrive(): void {
    enter(gap.outsideX, gap.outsideY, ARRIVING);
  }

  function enter(at: number, on: number, as: RabbitState): number {
    const rabbit = count;
    count += 1;
    id[rabbit] = nextId;
    nextId += 1;
    x[rabbit] = lastX[rabbit] = at;
    y[rabbit] = lastY[rabbit] = on;
    heading[rabbit] = 0;
    state[rabbit] = as;
    target[rabbit] = -1;
    munching[rabbit] = 0;
    picked[rabbit] = 0;
    hop[rabbit] = 0;
    timer[rabbit] = 0;
    leg[rabbit] = 0;
    wayFor[rabbit] = -1;
    avoid[rabbit] = -1;
    return rabbit;
  }

  function goHungry(rabbit: number): void {
    state[rabbit] = HUNGRY;
    timer[rabbit] = HUNGRY_SECONDS;
    munching[rabbit] = 0;
    // It hops slowly to the barest ground near it and sniffs there.
    aimAt(rabbit, bestGrass(rabbit, (cell) => -meadow.grass[cell]!));
  }

  function remove(rabbit: number): void {
    count -= 1;
    for (const column of columns) column[rabbit] = column[count]!;
    route[rabbit] = route[count]!;
  }

  function tick(): void {
    const grass = gladeGrass(meadow);
    lush = grass / (max - min) ** 2;
    let staying = 0;
    for (let rabbit = 0; rabbit < count; rabbit += 1) if (state[rabbit] !== LEAVING) staying += 1;

    fedTicks = lush >= ARRIVE_LUSHNESS && grass >= GRASS_PER_RABBIT * (staying + 1) && count < most ? fedTicks + 1 : 0;
    if (fedTicks >= ARRIVE_AFTER * TICK_HZ) {
      fedTicks = 0;
      arrive();
    }
    hungryTicks = staying > 0 && lush < LEAVE_LUSHNESS ? hungryTicks + 1 : 0;
    if (hungryTicks >= HUNGRY_AFTER * TICK_HZ) {
      hungryTicks = 0;
      for (let rabbit = 0; rabbit < count; rabbit += 1) {
        if (state[rabbit] !== GRAZING) continue;
        goHungry(rabbit);
        break;
      }
    }
    const wellFed = lush >= ARRIVE_LUSHNESS;

    for (let rabbit = count - 1; rabbit >= 0; rabbit -= 1) {
      lastX[rabbit] = x[rabbit]!;
      lastY[rabbit] = y[rabbit]!;
      picked[rabbit] = 0;
      switch (state[rabbit]) {
        case ARRIVING:
          if (go(rabbit, gap.x + 0.5, gap.y, HOP_SPEED) !== MOVING) state[rabbit] = GRAZING;
          break;
        case GRAZING: {
          if (target[rabbit]! < 0) {
            aimAt(rabbit, bestGrass(rabbit, (cell) => meadow.grass[cell]!));
            picked[rabbit] = 1;
            munching[rabbit] = 0;
            timer[rabbit] = 0;
          }
          const cell = target[rabbit]!;
          if (cell < 0) break;
          if (munching[rabbit] === 0) {
            const went = go(rabbit, spotX[rabbit]!, spotY[rabbit]!, HOP_SPEED);
            if (went === STUCK) {
              // No way there, shut in by water or things: it passes that grass over and looks again.
              avoid[rabbit] = cell;
              target[rabbit] = -1;
            }
            if (went !== ARRIVED) break;
            avoid[rabbit] = -1;
            munching[rabbit] = 1;
          }
          meadow.graze(spotX[rabbit]!, spotY[rabbit]!, EAT_RATE * TICK_SECONDS);
          timer[rabbit] = timer[rabbit]! + TICK_SECONDS;
          if (timer[rabbit]! + 1e-6 >= MUNCH_SECONDS || meadow.grass[cell]! <= Math.max(EATEN_DOWN, GRASS_FLOOR)) {
            munching[rabbit] = 0;
            target[rabbit] = -1;
          }
          break;
        }
        case HUNGRY: {
          if (wellFed) {
            state[rabbit] = GRAZING;
            target[rabbit] = -1;
            hop[rabbit] = 0;
            break;
          }
          timer[rabbit] = timer[rabbit]! - TICK_SECONDS;
          if (timer[rabbit]! <= 0) {
            state[rabbit] = LEAVING;
            target[rabbit] = -1;
            leg[rabbit] = 0;
            break;
          }
          if (target[rabbit]! >= 0) go(rabbit, spotX[rabbit]!, spotY[rabbit]!, HUNGRY_SPEED);
          break;
        }
        case LEAVING:
          // Back to the middle of the gap's mouth inside the edge, through it, and on beyond the forest.
          if (leg[rabbit] === 0) {
            if (go(rabbit, gap.x + 0.5, gap.y, LEAVE_SPEED) !== MOVING) leg[rabbit] = 1;
          } else if (go(rabbit, gap.outsideX, gap.outsideY, LEAVE_SPEED) !== MOVING) {
            remove(rabbit);
          }
          break;
      }
    }
  }

  return {
    get count() {
      return count;
    },
    id,
    x,
    y,
    lastX,
    lastY,
    heading,
    state,
    target,
    munching,
    picked,
    hop,
    get lushness() {
      return lush;
    },
    get hungry() {
      let hungry = 0;
      for (let rabbit = 0; rabbit < count; rabbit += 1) if (state[rabbit] === HUNGRY || state[rabbit] === LEAVING) hungry += 1;
      return hungry;
    },
    most,
    tick,
    crowdIn: (at, on) => (count < most ? enter(at, on, GRAZING) : -1),
    reset(fresh) {
      random = mulberry32(fresh);
      count = 0;
      lush = 0;
      fedTicks = 0;
      hungryTicks = 0;
    },
  };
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
