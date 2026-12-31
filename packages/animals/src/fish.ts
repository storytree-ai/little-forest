import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { LASTS_AFTER, type Meadow } from "@little-forest/meadow/meadow";

import { forestEdge } from "./edges.ts";
import { createRegard, type Her } from "./fondness.ts";

// The fish (ADR-0040 D7; Mick, voice.note_ecb5b1e58824: "Fish is also a nice touch for the water biome"): they live only in water
// that lasts, a pond or the river (the meadow's `lasted`), deep enough to swim in, and never in a flood that runs off again. Never
// placed by her, they come one by one as fry and grow, up to what their water has room for; swim about it, and now and then leap out of it.
// When it goes from under them they show it, dull at the top of what is left, and then are gone down out of sight unless it
// comes back. Herons take one now and then (herons.ts). All this is round where she is, as with the frogs (frogs.ts).

// Water this deep will do for them, and one already in it stays till it is this shallow. A water of FISH_ROOM cells has one, with
// another for each ROOM_EACH more; and the most there are near her.
export const FISH_DEEP = 0.14;
const FISH_STAYS = 0.09;
export const FISH_ROOM = 5;
const ROOM_EACH = 6;
export const FISH_MOST = 8;
// One comes this often, in seconds, while there is room for it, and takes this long to grow.
export const HATCHES_EVERY = 40;
export const GROWS = 60;
// Without water to live in for SAD_AFTER seconds one is sad for SAD_SECONDS, and then sinks away in SINKS seconds.
const SAD_AFTER = 3;
const SAD_SECONDS = 9;
export const SINKS = 2.5;
// It swims at this many cells a second, more slowly as it comes to where it is going, and hangs there a while.
const SWIMS = 0.7;
const [HANGS_LEAST, HANGS_MOST] = [0.6, 4];
const SWIMS_WITHIN = 5;
// A leap: how often one is made of its swims, how far it goes in cells, and how long it takes.
const LEAPS = 0.16;
const LEAP_FAR = 0.8;
export const LEAP_SECONDS = 0.8;
// How often, in ticks, it is worked out which water is theirs.
const LOOK = TICK_HZ;

export const SWIMMING = 0;
export const SAD = 1;
export const SINKING = 2;
export type FishState = typeof SWIMMING | typeof SAD | typeof SINKING;

// How they are with her as they grow fond of her (contract 5.1; ADR-0052 D1 to D3, D5; Mick, voice.note_9806dcd2cfdc: "I think we do
// this mechanic with all the animals"): one fondness for them all, the seconds she has idled with one within FOND_WITHIN cells of
// her (fondness.ts). Told only by where they swim: they dart off from her, then swim on as she comes, then gather in the water by
// her where she sits on its bank. All there is to tune:
//   from     the fondness it begins at, in seconds
//   keeps    how far off her they keep, in cells, darting off if she comes nearer (0: they mind her no more)
//   gathers  the share of their swims that bring them to the water by her while she is still (0: none)
export interface FishFondStep {
  readonly from: number;
  readonly keeps: number;
  readonly gathers: number;
}
export const FISH_FOND_STEPS: readonly FishFondStep[] = [
  { from: 0, keeps: 2.8, gathers: 0 },
  { from: 180, keeps: 0, gathers: 0 },
  { from: 420, keeps: 0, gathers: 0.75 },
];
const FOND_WITHIN = 9;
// Darting off, it goes this many cells a second. They gather from this far off, once she has been still this long, in seconds, if
// water of theirs is this near her; to within GATHERS_ROUND cells of the place in it nearest to her.
const DARTS = 2.4;
const GATHERS_FROM = 9;
const CALM_AFTER = 4;
const BY_WATER = 3.5;
const GATHERS_ROUND = 1.6;

export interface Fish {
  readonly id: number;
  readonly state: FishState;
  // Where it is, in meadow cells, and was a tick ago; and which way it faces (radians, from +x toward +y).
  readonly x: number;
  readonly y: number;
  readonly lastX: number;
  readonly lastY: number;
  readonly heading: number;
  // How grown it is, 0 to 1.
  readonly growth: number;
  // How far through a leap out of the water it is, 0 to 1, and was; 0 while it swims. And how far it has sunk away, 0 to 1.
  readonly leap: number;
  readonly lastLeap: number;
  readonly sunk: number;
}
type Living = { -readonly [key in keyof Fish]: Fish[key] } & { goal: { x: number; y: number } | undefined; wait: number; dry: number; sad: number; held: boolean; darts: boolean };

export interface Fishes {
  readonly fish: readonly Fish[];
  // How fond of her they have grown, in seconds (FISH_FOND_STEPS).
  readonly fondness: number;
  tick(): void;
  // A heron has it: it is gone from the water.
  take(id: number): void;
  reset(seed: number): void;
  // For tests and the performance harness only, never her play: a grown one at (x, y); `held`, it stays there, water or none.
  crowdIn(x: number, y: number, held?: boolean): void;
  // For tests and picture checks only, never her play: they are this fond of her, as if she had idled near them so long.
  growFond(seconds: number): void;
}

// her: where she is now, in meadow cells, asked each tick; undefined while an event has her. Given none, they take no notice of her.
export function createFish(meadow: Meadow, { seed = 1, her = () => undefined }: { seed?: number; her?: () => Her | undefined } = {}): Fishes {
  const { size } = meadow;
  const edge = forestEdge(size);
  let random = mulberry32(seed);
  let fish: Living[] = [];
  let nextId = 1;
  let ticks = 0;
  let hatching = 0;
  // Which water each cell is of, counting from 1, 0 for none; those of them she can see; and each water's cells.
  const water = new Int32Array(size * size);
  let waters: number[][] = [];
  const regard = createRegard(FISH_FOND_STEPS, her);

  const cellAt = (x: number, y: number): number => Math.floor(y) * size + Math.floor(x);
  const spot = (cell: number): { x: number; y: number } => ({ x: (cell % size) + 0.5, y: Math.floor(cell / size) + 0.5 });

  // The waters that last round her, each a patch of cells side by side, deep enough.
  function look(): void {
    for (const cells of waters) for (const cell of cells) water[cell] = 0;
    waters = [];
    const { live } = meadow;
    const good = (cell: number): boolean => meadow.lasted[cell]! >= LASTS_AFTER && meadow.depth[cell]! >= FISH_DEEP && water[cell] === 0;
    for (let y = live.minY; y < live.maxY; y += 1) {
      for (let x = live.minX; x < live.maxX; x += 1) {
        if (!good(y * size + x)) continue;
        const cells = [y * size + x];
        const mark = waters.length + 1;
        water[cells[0]!] = mark;
        for (let k = 0; k < cells.length; k += 1) {
          const [cx, cy] = [cells[k]! % size, Math.floor(cells[k]! / size)];
          for (const [nx, ny] of [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]] as const) {
            if (nx < live.minX || ny < live.minY || nx >= live.maxX || ny >= live.maxY || !good(ny * size + nx)) continue;
            water[ny * size + nx] = mark;
            cells.push(ny * size + nx);
          }
        }
        waters.push(cells);
      }
    }
  }

  const room = (cells: number): number => (cells < FISH_ROOM ? 0 : 1 + Math.floor((cells - FISH_ROOM) / ROOM_EACH));
  // Which water one is of, even with its edge drawn in a little from it; 0 for none.
  function waterOf(one: Living): number {
    const [cx, cy] = [Math.floor(one.x), Math.floor(one.y)];
    if (water[cy * size + cx]! > 0) return water[cy * size + cx]!;
    for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) if (water[(cy + j) * size + cx + i]! > 0) return water[(cy + j) * size + cx + i]!;
    return 0;
  }

  // The middle of the nearest cell of its water right by it.
  function nearestIn(one: Living): { x: number; y: number } | undefined {
    let found: { x: number; y: number } | undefined;
    let best = Infinity;
    for (let j = -1; j <= 1; j += 1) {
      for (let i = -1; i <= 1; i += 1) {
        const at = { x: Math.floor(one.x) + i + 0.5, y: Math.floor(one.y) + j + 0.5 };
        const away = Math.hypot(at.x - one.x, at.y - one.y);
        if (water[cellAt(at.x, at.y)]! > 0 && away < best) [found, best] = [at, away];
      }
    }
    return found;
  }

  // Another comes into a water in her sight with room for it, any of them.
  function hatch(): void {
    if (fish.length >= FISH_MOST) return;
    const many = new Map<number, number>();
    for (const one of fish) many.set(waterOf(one), (many.get(waterOf(one)) ?? 0) + 1);
    const places: number[] = [];
    waters.forEach((cells, k) => {
      const seen = cells.filter((cell) => !edge.beyond(spot(cell).x, spot(cell).y));
      if ((many.get(k + 1) ?? 0) < room(seen.length)) places.push(...seen);
    });
    if (places.length === 0) return;
    hatching += 1;
    if (hatching * LOOK < HATCHES_EVERY * TICK_HZ) return;
    hatching = 0;
    const at = spot(places[Math.floor(random() * places.length)]!);
    enter(at.x, at.y, 0);
  }

  function enter(x: number, y: number, growth: number, held = false): void {
    fish.push({ id: nextId, state: SWIMMING, x, y, lastX: x, lastY: y, heading: random() * Math.PI * 2, growth, leap: 0, lastLeap: 0, sunk: 0, goal: undefined, wait: 1 + random(), dry: 0, sad: 0, held, darts: false });
    nextId += 1;
  }

  // Whether it can swim straight from where it is to (x, y), in its own water all the way.
  function open(one: Living, x: number, y: number): boolean {
    const steps = Math.ceil(Math.hypot(x - one.x, y - one.y) / 0.3);
    for (let k = 1; k <= steps; k += 1) if (water[cellAt(one.x + ((x - one.x) * k) / steps, one.y + ((y - one.y) * k) / steps)] === 0) return false;
    return true;
  }

  // Off from her, quickly: to the furthest from her of a few places it can swim straight to.
  function dart(one: Living): void {
    let best = regard.off(one.x, one.y) + 0.3;
    for (let k = 0; k < 16; k += 1) {
      const [turn, far] = [random() * Math.PI * 2, 1 + 2.5 * random()];
      const [x, y] = [one.x + Math.cos(turn) * far, one.y + Math.sin(turn) * far];
      if (regard.off(x, y) <= best || !open(one, x, y)) continue;
      best = regard.off(x, y);
      [one.goal, one.darts, one.heading] = [{ x, y }, true, Math.atan2(y - one.y, x - one.x)];
    }
  }

  // Somewhere in its own water by her, as she sits near it; none if she is not still, or not by it, or it is far off or cannot swim straight there.
  function byHer(one: Living): { x: number; y: number } | undefined {
    if (regard.step.gathers === 0 || regard.calm < CALM_AFTER || regard.off(one.x, one.y) > GATHERS_FROM) return undefined;
    const cells = waters[waterOf(one) - 1] ?? [];
    let [nearest, best] = [-1, BY_WATER];
    for (const cell of cells) {
      const away = regard.off(spot(cell).x, spot(cell).y);
      if (away < best) [nearest, best] = [cell, away];
    }
    if (nearest < 0) return undefined;
    const { x, y } = spot(nearest);
    for (let k = 0; k < 8; k += 1) {
      const [turn, far] = [random() * Math.PI * 2, GATHERS_ROUND * Math.sqrt(random())];
      const at = { x: x + Math.cos(turn) * far, y: y + Math.sin(turn) * far };
      if (Math.hypot(at.x - one.x, at.y - one.y) > 0.3 && open(one, at.x, at.y)) return at;
    }
    return undefined;
  }

  // Its rest done, where it swims next, or a leap.
  function decide(one: Living): void {
    one.wait = HANGS_LEAST + (HANGS_MOST - HANGS_LEAST) * random() ** 2;
    if (one.growth === 1 && random() < LEAPS) {
      const [x, y] = [one.x + Math.cos(one.heading) * LEAP_FAR, one.y + Math.sin(one.heading) * LEAP_FAR];
      if (open(one, x, y)) {
        [one.leap, one.goal] = [1e-6, { x, y }];
        return;
      }
    }
    const at = regard.step.gathers > 0 && random() < regard.step.gathers ? byHer(one) : undefined;
    if (at !== undefined) {
      [one.goal, one.heading] = [at, Math.atan2(at.y - one.y, at.x - one.x)];
      return;
    }
    for (let k = 0; k < 8; k += 1) {
      const x = Math.floor(one.x + (random() * 2 - 1) * SWIMS_WITHIN) + 0.2 + 0.6 * random();
      const y = Math.floor(one.y + (random() * 2 - 1) * SWIMS_WITHIN) + 0.2 + 0.6 * random();
      if (Math.hypot(x - one.x, y - one.y) < 0.7 || regard.off(x, y) < regard.step.keeps || !open(one, x, y)) continue;
      one.goal = { x, y };
      one.heading = Math.atan2(y - one.y, x - one.x);
      return;
    }
  }

  function swim(one: Living): void {
    // Its water has drawn in a little from it: back into it.
    if (one.leap === 0 && water[cellAt(one.x, one.y)] === 0) {
      const back = waterOf(one) > 0 ? nearestIn(one) : undefined;
      if (back === undefined) return;
      const [dx, dy] = [back.x - one.x, back.y - one.y];
      const long = Math.hypot(dx, dy);
      const [x, y] = [one.x + (dx / long) * SWIMS * TICK_SECONDS, one.y + (dy / long) * SWIMS * TICK_SECONDS];
      if (meadow.open[cellAt(x, y)] === 1) [one.x, one.y, one.heading, one.goal] = [x, y, Math.atan2(dy, dx), undefined];
      one.darts = false;
      return;
    }
    if (one.leap === 0 && !one.darts && regard.off(one.x, one.y) < regard.step.keeps) dart(one);
    const { goal } = one;
    if (goal === undefined) {
      one.wait -= TICK_SECONDS;
      if (one.wait <= 0) decide(one);
      return;
    }
    const away = Math.hypot(goal.x - one.x, goal.y - one.y);
    const far = one.leap > 0 ? (LEAP_FAR * TICK_SECONDS) / LEAP_SECONDS : (one.darts ? DARTS : SWIMS) * TICK_SECONDS * Math.min(1, 0.25 + away);
    if (one.leap > 0) one.leap = Math.min(1, one.leap + TICK_SECONDS / LEAP_SECONDS);
    const share = away <= far ? 1 : far / away;
    const [x, y] = [one.x + (goal.x - one.x) * share, one.y + (goal.y - one.y) * share];
    // Its water has drawn in across its way.
    if (water[cellAt(x, y)] === 0) {
      if (one.leap === 0 || meadow.open[cellAt(x, y)] !== 1) one.goal = undefined;
      if (one.goal === undefined) {
        one.darts = false;
        return;
      }
    }
    [one.x, one.y] = [x, y];
    if (share === 1 && (one.leap === 0 || one.leap === 1)) [one.goal, one.darts] = [undefined, false];
  }

  function tick(): void {
    edge.centreOn(meadow.focus.x, meadow.focus.y);
    const { live } = meadow;
    if (fish.length > 0) fish = fish.filter(({ x, y, sunk }) => sunk < 1 && x > live.minX + 1 && y > live.minY + 1 && x < live.maxX - 1 && y < live.maxY - 1);
    regard.tick(() => fish.some(({ x, y, state }) => state === SWIMMING && regard.off(x, y) <= FOND_WITHIN));
    if (ticks % LOOK === 0) {
      look();
      hatch();
    }
    ticks += 1;
    for (const one of fish) {
      if (one.held) continue;
      [one.lastX, one.lastY, one.lastLeap] = [one.x, one.y, one.leap >= 1 ? 0 : one.leap];
      if (one.leap >= 1) one.leap = 0;
      if (one.state === SINKING) {
        one.sunk = Math.min(1, one.sunk + TICK_SECONDS / SINKS);
        continue;
      }
      const cell = cellAt(one.x, one.y);
      const wet = meadow.open[cell] === 1;
      const well = wet && meadow.depth[cell]! >= FISH_STAYS && waterOf(one) > 0;
      one.dry = well ? 0 : one.dry + TICK_SECONDS;
      if (!wet && one.leap === 0) one.state = SINKING;
      else if (one.state === SAD) {
        one.sad -= TICK_SECONDS;
        if (well) one.state = SWIMMING;
        else if (one.sad <= 0) one.state = SINKING;
      } else {
        if (one.dry >= SAD_AFTER && one.leap === 0) [one.state, one.sad, one.goal] = [SAD, SAD_SECONDS, undefined];
        else {
          one.growth = Math.min(1, one.growth + TICK_SECONDS / GROWS);
          swim(one);
        }
      }
    }
  }

  return {
    get fish() {
      return fish;
    },
    get fondness() {
      return regard.seconds;
    },
    tick,
    take(id) {
      fish = fish.filter((one) => one.id !== id);
    },
    reset(fresh) {
      random = mulberry32(fresh);
      fish = [];
      water.fill(0);
      waters = [];
      nextId = 1;
      ticks = hatching = 0;
      regard.startOver();
    },
    growFond: (seconds) => regard.startOver(seconds),
    crowdIn(x, y, held = false) {
      enter(x, y, 1, held);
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
