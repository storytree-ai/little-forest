import { TICK_SECONDS } from "./clock.ts";

// The water lilies (ADR-0040 D7; Mick, voice.note_acc693593853: "if you leave a lot of water in a space, you get ... lilies and a bit
// of a swamp"): nobody plants them. They come up one by one on water that has stood long enough for its ground to be turning to
// swamp (meadow.ts), and flower once it is well on. They are water plants, with a clearing of their own (ADR-0046 D5): a flood does
// them no harm, but once the water under one has gone it droops, and then is gone, unless water comes back in time.

// How far to swamp its cell is before a lily comes up on it, and before it flowers; how often one does on such a cell, a second; how
// far apart they keep, in cells; and the most there are near her, and in the whole forest.
export const LILY_FROM = 0.2;
export const LILY_FLOWERS_FROM = 0.55;
export const LILY_RATE = 1 / 300;
export const LILY_SPACING = 0.72;
export const LILIES_MOST = 90;
const FOREST_LILIES_MOST = 600;
// How long one takes to grow, its flower to open, and, with no water under it, to die, and to get well again, in seconds. Two in five flower.
export const LILY_GROWS = 50;
const FLOWER_OPENS = 25;
export const LILY_DRIES = 110;
const LILY_MENDS = 30;

export interface Lily {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  // How grown it is, how far its flower has opened (0 for one with none), and how well it is, each 0 to 1.
  readonly growth: number;
  readonly flower: number;
  readonly health: number;
}
type Grown = { -readonly [key in keyof Lily]: Lily[key] } & { lived: number };

// What the lilies read of the meadow: the cells living near her, those with water a lily can grow on, and how far each is to swamp.
export interface Waters {
  readonly size: number;
  cells(): Iterable<number>;
  lives(x: number, y: number): boolean;
  wet(cell: number): boolean;
  still(cell: number): boolean;
  readonly swamp: ArrayLike<number>;
}

export interface Lilies {
  readonly all: readonly Lily[];
  // On to this tick, over the seconds since each last lived.
  grow(tick: number): void;
  // For the performance harness only: one in flower at (x, y).
  crowdIn(x: number, y: number, tick: number): void;
  reset(random: () => number): void;
}

export function createLilies(waters: Waters, draw: () => number): Lilies {
  let random = draw;
  let all: Grown[] = [];
  let nextId = 1;
  let last = 0;

  return {
    get all() {
      return all;
    },
    grow(tick) {
      const seconds = (tick - last) * TICK_SECONDS;
      last = tick;
      let near = 0;
      let died = false;
      for (const lily of all) {
        if (!waters.lives(lily.x, lily.y)) continue;
        near += 1;
        const cell = Math.floor(lily.y) * waters.size + Math.floor(lily.x);
        const since = (tick - lily.lived) * TICK_SECONDS;
        lily.lived = tick;
        if (!waters.wet(cell)) {
          lily.health = Math.max(0, lily.health - since / LILY_DRIES);
          died ||= lily.health === 0;
          continue;
        }
        lily.health = Math.min(1, lily.health + since / LILY_MENDS);
        lily.growth = Math.min(1, lily.growth + since / LILY_GROWS);
        if (lily.id % 5 < 2 && lily.growth === 1 && (lily.flower > 0 || waters.swamp[cell]! >= LILY_FLOWERS_FROM)) lily.flower = Math.min(1, lily.flower + since / FLOWER_OPENS);
      }
      if (died) all = all.filter(({ health }) => health > 0);
      for (const cell of waters.cells()) {
        if (waters.swamp[cell]! < LILY_FROM || !waters.still(cell) || random() >= LILY_RATE * seconds) continue;
        const [x, y] = [(cell % waters.size) + 0.2 + random() * 0.6, Math.floor(cell / waters.size) + 0.2 + random() * 0.6];
        if (near >= LILIES_MOST || all.length >= FOREST_LILIES_MOST || all.some((lily) => Math.hypot(lily.x - x, lily.y - y) < LILY_SPACING)) continue;
        all.push({ id: nextId, x, y, growth: 0, flower: 0, health: 1, lived: tick });
        nextId += 1;
        near += 1;
      }
    },
    crowdIn(x, y, tick) {
      all.push({ id: nextId, x, y, growth: 1, flower: 1, health: 1, lived: tick });
      nextId += 1;
    },
    reset(fresh) {
      random = fresh;
      all = [];
      nextId = 1;
      last = 0;
    },
  };
}
