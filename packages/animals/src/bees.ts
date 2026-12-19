import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { BLOOM, FLOWER, HEALTHY, type Meadow } from "@little-forest/meadow/meadow";

import { forestGap } from "./gap.ts";

// The bees: the meadow's first positive loop. Never placed by her, they come through the gap once enough flowers
// bloom, work from bloom to bloom (each visit helps the flower set seed, so the meadow spreads faster where they are),
// and when blooms grow too few for them they show it, flying slow, low and drooping round an empty spot, and then
// leave by the gap. They never die. Structure of arrays, packed (the last bee takes a leaver's place), ticked with the
// meadow at its fixed rate, seeded.

// The first bee comes once ARRIVE_BLOOMS healthy blooms have held for ARRIVE_AFTER seconds. Another comes each time the
// blooms hold at BLOOMS_PER_BEE for every bee and one more, up to BEES_MOST: a soft cap tied to blooms.
export const ARRIVE_BLOOMS = 6;
export const ARRIVE_AFTER = 3;
export const BLOOMS_PER_BEE = 4;
export const BEES_MOST = 8;
// Bees go hungry when blooms fall below LEAVE_BLOOMS_PER_BEE for each, held for HUNGRY_AFTER seconds: then one bee shows
// its hunger for HUNGRY_SECONDS and leaves. The arriving and leaving lines differ, so bees never flicker in and out; a
// hungry bee whose blooms come back over the arriving line eats again.
export const LEAVE_BLOOMS_PER_BEE = 2;
export const HUNGRY_AFTER = 5;
export const HUNGRY_SECONDS = 6;
// Flying speeds, in cells a second: brisk while foraging, slow and drooping when hungry, a tired pace on the way out.
export const FLY_SPEED = 1.6;
export const HUNGRY_SPEED = 0.5;
export const LEAVE_SPEED = 0.9;
// A bee hovers this long at a bloom before the visit counts and it moves on.
export const VISIT_SECONDS = 1;
// How many cells further off a bloom seems for each recent visit (the meadow's fading count of them).
const VISITED_FURTHER = 2;
// A hungry bee circles this far round the empty spot it is drawn to.
const CIRCLE = 0.45;

export const ARRIVING = 0;
export const FORAGING = 1;
export const HUNGRY = 2;
export const LEAVING = 3;
export type BeeState = typeof ARRIVING | typeof FORAGING | typeof HUNGRY | typeof LEAVING;

export interface BeesOptions {
  seed?: number;
  // The most bees the pool holds: BEES_MOST in the game, more for the performance harness's crowd.
  most?: number;
}

export interface Bees {
  readonly count: number;
  // Per bee, the first count of each: a lasting id, where it is (in meadow cells) and was a tick ago, which way it flies
  // (radians in the meadow's plane, from +x toward +y), its state and the flower it makes for (-1 for none).
  readonly id: Int32Array;
  readonly x: Float32Array;
  readonly y: Float32Array;
  readonly lastX: Float32Array;
  readonly lastY: Float32Array;
  readonly heading: Float32Array;
  readonly state: Uint8Array;
  readonly target: Int32Array;
  // The healthy blooms in the glade, as last counted.
  readonly blooms: number;
  // How many are hungry or on their way out, for the forest's health.
  readonly hungry: number;
  // The most bees the pool holds.
  readonly most: number;
  tick(): void;
  // Starts over for a fresh meadow: every bee gone at once, and the count toward the next drawn afresh from the seed.
  reset(seed: number): void;
  // For the performance harness only, never her play: a bee already in the glade at (x, y), foraging. Its index, or -1
  // if the pool is full.
  crowdIn(x: number, y: number): number;
}

export function createBees(meadow: Meadow, { seed = 1, most = BEES_MOST }: BeesOptions = {}): Bees {
  const id = new Int32Array(most);
  const x = new Float32Array(most);
  const y = new Float32Array(most);
  const lastX = new Float32Array(most);
  const lastY = new Float32Array(most);
  const heading = new Float32Array(most);
  const state = new Uint8Array(most);
  const target = new Int32Array(most);
  // A foraging bee's time hovering at its bloom, or a hungry bee's time left; the flower it last visited; the leg of
  // its way out (0 to the gap, 1 beyond it); the spot a hungry bee circles and how far round it is.
  const timer = new Float32Array(most);
  const visited = new Int32Array(most);
  const leg = new Uint8Array(most);
  const circleX = new Float32Array(most);
  const circleY = new Float32Array(most);
  const circleTurn = new Float32Array(most);
  const columns = [id, x, y, lastX, lastY, heading, state, target, timer, visited, leg, circleX, circleY, circleTurn];
  const gap = forestGap(meadow.size);
  const { min, max } = meadow.glade;
  let random = mulberry32(seed);
  let count = 0;
  let nextId = 1;
  let blooms = 0;
  // Ticks the blooms have held over the arriving line, and under the leaving line.
  let fedTicks = 0;
  let hungryTicks = 0;

  const inGlade = (fx: number, fy: number): boolean => fx >= min && fy >= min && fx < max && fy < max;
  // A bee's food is a healthy flower in bloom in the glade; her shrubs and trees are not flowers.
  const food = (flower: number): boolean =>
    flower >= 0 && flower < meadow.flowerCount && meadow.flowerKind[flower] === FLOWER && meadow.stage(flower) === BLOOM && meadow.harm(flower) === HEALTHY && inGlade(meadow.flowerX[flower]!, meadow.flowerY[flower]!);

  function countBlooms(): number {
    let found = 0;
    for (let flower = 0; flower < meadow.flowerCount; flower += 1) if (food(flower)) found += 1;
    return found;
  }

  // Flies bee toward (tx, ty) at speed; whether it is there.
  function fly(bee: number, tx: number, ty: number, speed: number): boolean {
    const dx = tx - x[bee]!;
    const dy = ty - y[bee]!;
    const distance = Math.hypot(dx, dy);
    const step = speed * TICK_SECONDS;
    if (distance > 1e-4) heading[bee] = Math.atan2(dy, dx);
    if (distance <= step) {
      x[bee] = tx;
      y[bee] = ty;
      return true;
    }
    x[bee] = x[bee]! + (dx / distance) * step;
    y[bee] = y[bee]! + (dy / distance) * step;
    return false;
  }

  // The nearest bloom to the bee that no other bee makes for, other than the one it just left; failing that, any. A
  // bloom visited lately counts as further off, so a bee works round the meadow rather than between two flowers.
  function nearestBloom(bee: number): number {
    for (const fussy of [true, false]) {
      for (const reach of [3, 6, 12, meadow.size]) {
        let best = -1;
        let bestScore = Infinity;
        meadow.flowersNear(x[bee]!, y[bee]!, reach, (flower) => {
          if (!food(flower)) return;
          if (fussy && (flower === visited[bee] || taken(bee, flower))) return;
          const score = Math.hypot(meadow.flowerX[flower]! - x[bee]!, meadow.flowerY[flower]! - y[bee]!) + VISITED_FURTHER * meadow.flowerPollen[flower]!;
          if (score < bestScore) {
            bestScore = score;
            best = flower;
          }
        });
        if (best >= 0) return best;
      }
    }
    return -1;
  }

  function taken(bee: number, flower: number): boolean {
    for (let other = 0; other < count; other += 1) if (other !== bee && target[other] === flower) return true;
    return false;
  }

  function arrive(): void {
    enter(gap.outsideX, gap.outsideY, ARRIVING);
  }

  function enter(at: number, on: number, as: BeeState): number {
    const bee = count;
    count += 1;
    id[bee] = nextId;
    nextId += 1;
    x[bee] = lastX[bee] = at;
    y[bee] = lastY[bee] = on;
    heading[bee] = 0;
    state[bee] = as;
    target[bee] = -1;
    timer[bee] = 0;
    visited[bee] = -1;
    leg[bee] = 0;
    return bee;
  }

  function goHungry(bee: number): void {
    state[bee] = HUNGRY;
    timer[bee] = HUNGRY_SECONDS;
    target[bee] = -1;
    // It is drawn to the nearest flower that is no use to it, or else to where it is, and circles there.
    let spotX = x[bee]!;
    let spotY = y[bee]!;
    let nearest = Infinity;
    meadow.flowersNear(x[bee]!, y[bee]!, 3, (flower) => {
      const distance = Math.hypot(meadow.flowerX[flower]! - x[bee]!, meadow.flowerY[flower]! - y[bee]!);
      if (!food(flower) && distance < nearest) {
        nearest = distance;
        spotX = meadow.flowerX[flower]!;
        spotY = meadow.flowerY[flower]!;
      }
    });
    circleX[bee] = Math.min(max - CIRCLE, Math.max(min + CIRCLE, spotX));
    circleY[bee] = Math.min(max - CIRCLE, Math.max(min + CIRCLE, spotY));
    circleTurn[bee] = Math.atan2(y[bee]! - circleY[bee]!, x[bee]! - circleX[bee]!);
  }

  function remove(bee: number): void {
    count -= 1;
    for (const column of columns) column[bee] = column[count]!;
  }

  function tick(): void {
    blooms = countBlooms();
    let staying = 0;
    for (let bee = 0; bee < count; bee += 1) if (state[bee] !== LEAVING) staying += 1;

    fedTicks = blooms >= ARRIVE_BLOOMS && blooms >= BLOOMS_PER_BEE * (staying + 1) && count < most ? fedTicks + 1 : 0;
    if (fedTicks >= ARRIVE_AFTER * TICK_HZ) {
      fedTicks = 0;
      arrive();
    }
    hungryTicks = staying > 0 && blooms < LEAVE_BLOOMS_PER_BEE * staying ? hungryTicks + 1 : 0;
    if (hungryTicks >= HUNGRY_AFTER * TICK_HZ) {
      hungryTicks = 0;
      for (let bee = 0; bee < count; bee += 1) {
        if (state[bee] !== FORAGING) continue;
        goHungry(bee);
        break;
      }
    }
    const wellFed = blooms >= BLOOMS_PER_BEE * staying;

    for (let bee = count - 1; bee >= 0; bee -= 1) {
      lastX[bee] = x[bee]!;
      lastY[bee] = y[bee]!;
      switch (state[bee]) {
        case ARRIVING:
          if (fly(bee, gap.x, gap.y, FLY_SPEED)) state[bee] = FORAGING;
          break;
        case FORAGING: {
          if (!food(target[bee]!)) {
            target[bee] = nearestBloom(bee);
            // Never quite the same hover twice.
            timer[bee] = -random() * 0.5;
          }
          const flower = target[bee]!;
          if (flower < 0) break;
          if (!fly(bee, meadow.flowerX[flower]!, meadow.flowerY[flower]!, FLY_SPEED)) break;
          timer[bee] = timer[bee]! + TICK_SECONDS;
          if (timer[bee]! + 1e-6 < VISIT_SECONDS) break;
          meadow.pollinate(flower);
          visited[bee] = flower;
          target[bee] = -1;
          break;
        }
        case HUNGRY: {
          if (wellFed) {
            state[bee] = FORAGING;
            target[bee] = -1;
            timer[bee] = 0;
            break;
          }
          timer[bee] = timer[bee]! - TICK_SECONDS;
          if (timer[bee]! <= 0) {
            state[bee] = LEAVING;
            leg[bee] = 0;
            break;
          }
          circleTurn[bee] = circleTurn[bee]! + (HUNGRY_SPEED / CIRCLE) * TICK_SECONDS;
          fly(bee, circleX[bee]! + Math.cos(circleTurn[bee]!) * CIRCLE, circleY[bee]! + Math.sin(circleTurn[bee]!) * CIRCLE, HUNGRY_SPEED);
          break;
        }
        case LEAVING:
          if (leg[bee] === 0) {
            if (fly(bee, gap.x, gap.y, LEAVE_SPEED)) leg[bee] = 1;
          } else if (fly(bee, gap.outsideX, gap.outsideY, LEAVE_SPEED)) {
            remove(bee);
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
    get blooms() {
      return blooms;
    },
    get hungry() {
      let hungry = 0;
      for (let bee = 0; bee < count; bee += 1) if (state[bee] === HUNGRY || state[bee] === LEAVING) hungry += 1;
      return hungry;
    },
    most,
    tick,
    crowdIn: (at, on) => (count < most ? enter(at, on, FORAGING) : -1),
    reset(fresh) {
      random = mulberry32(fresh);
      count = 0;
      blooms = 0;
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
