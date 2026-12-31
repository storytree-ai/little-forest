import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, LASTS_AFTER, type Meadow } from "@little-forest/meadow/meadow";

import { createFish, FISH_FOND_STEPS, type Fishes } from "./fish.ts";
import type { Her } from "./fondness.ts";
import { createFrogs, FROG_FOND_STEPS, type Frogs } from "./frogs.ts";
import { createHerons, HERON_FOND_STEPS, type Herons, KEEPS } from "./herons.ts";

// What the tests of the pond's animals share (fish.test.ts, herons.test.ts, herons-long.test.ts and the water-fond tests): a meadow of one screen with a round pond
// in its middle, deep there and shelving to its shore.
export const [POND_X, POND_Y] = [24, 24];
export const ROUND = 4.5;
const DEEP = 0.45;

export interface PondLife {
  readonly meadow: Meadow;
  readonly frogs: Frogs;
  readonly fish: Fishes;
  readonly herons: Herons;
  // How deep the pond's middle is kept from now on; its bed is filled in so no part of it is deeper than `most`.
  keep(deep: number, most?: number): void;
  run(seconds: number, each?: () => void): void;
}

// `old`: it has lasted already, with lilies and frogs on it. `herons`: whether they come. `her`: where she is, if she is there.
export function pondLife({ seed = 3, old = false, herons: come = true, her }: { seed?: number; old?: boolean; herons?: boolean; her?: () => Her | undefined } = {}): PondLife {
  const meadow = createMeadow({ seed: 7, landWater: false, growing: false, flowering: false, drying: false });
  const cells: number[] = [];
  for (let y = 0; y < meadow.size; y += 1) {
    for (let x = 0; x < meadow.size; x += 1) {
      const away = Math.hypot(x + 0.5 - POND_X, y + 0.5 - POND_Y) / ROUND;
      // Level land, so its water lies still.
      meadow.height[y * meadow.size + x] = away < 1 ? 1 - DEEP * (1 - away ** 2) : 1.1;
      if (away < 1) cells.push(y * meadow.size + x);
    }
  }
  const beds = cells.map((cell) => meadow.height[cell]!);
  let [level, cap] = [DEEP, Infinity];
  const fill = (): void => {
    cells.forEach((cell, k) => {
      meadow.height[cell] = Math.max(beds[k]!, 1 - DEEP + level - cap);
      meadow.depth[cell] = Math.max(0, 1 - DEEP + level - meadow.height[cell]!);
    });
  };
  fill();
  const frogs = createFrogs(meadow, { seed, her });
  const fish = createFish(meadow, { seed, her });
  const herons = createHerons(meadow, frogs, fish, { seed, her });
  let ticks = 0;
  const run = (seconds: number, each?: () => void): void => {
    for (let gone = 0; gone < Math.round(seconds * TICK_HZ); gone += 1, ticks += 1) {
      if (ticks % 50 === 0) fill();
      meadow.tick();
      frogs.tick();
      fish.tick();
      if (come) herons.tick();
      each?.();
    }
  };
  if (old) {
    run(2);
    for (const cell of cells) meadow.lasted[cell] = LASTS_AFTER;
    for (let k = 0; k < 16; k += 1) meadow.floatIn(POND_X + 3.2 * Math.sqrt(k / 16) * Math.cos(k * 2.4), POND_Y + 3.2 * Math.sqrt(k / 16) * Math.sin(k * 2.4));
    for (let k = 0; k < 4; k += 1) frogs.crowdIn(POND_X - 1.5 + k, POND_Y + 1);
    for (let k = 0; k < 5; k += 1) fish.crowdIn(POND_X - 2 + k, POND_Y - 1);
  }
  return {
    meadow,
    frogs,
    fish,
    herons,
    keep(deep, most = Infinity) {
      [level, cap] = [deep, most];
      fill();
    },
    run,
  };
}

// The old pond with its frogs and fish, and her: far off from it, or on its bank, east of it.
export const FAR = { x: POND_X + 14, y: POND_Y };
export const BANK = { x: POND_X + ROUND + 0.4, y: POND_Y };
export function byThePond({ herons = false, at = FAR }: { herons?: boolean; at?: { x: number; y: number } } = {}): PondLife & { her: { x: number; y: number }; off: (one: { x: number; y: number }) => number; walk: (x: number, y: number, each?: () => void) => void } {
  const her = { ...at };
  let there = false;
  const life = pondLife({ old: true, herons, her: (): Her | undefined => (there ? her : undefined) });
  // Its lilies are grown, for its frogs to sit on.
  for (const lily of life.meadow.lilies) Object.assign(lily, { growth: 1, flower: 0 });
  life.run(12);
  there = true;
  const off = (one: { x: number; y: number }): number => Math.hypot(one.x - her.x, one.y - her.y);
  // Walks her to (x, y), as a tap would.
  const walk = (x: number, y: number, each?: () => void): void => {
    for (let left = Math.hypot(x - her.x, y - her.y); left > 0.01; left = Math.hypot(x - her.x, y - her.y)) {
      const share = Math.min(1, (2 * (1 / TICK_HZ)) / left);
      [her.x, her.y] = [her.x + (x - her.x) * share, her.y + (y - her.y) * share];
      life.run((1 / TICK_HZ), each);
    }
  };
  return { ...life, her, off, walk };
}

// Half an hour of the pond with her on its bank, its animals at this step of their fondness to begin with: none is wiped out, and
// herons catch about as many as without her, 6 in it (12 in an hour, measured on seeds 3, 4 and 5).
const CAUGHT = [5, 7] as const;
export function longByHer(step: number): void {
  const { herons, frogs, fish, run } = byThePond({ herons: true, at: BANK });
  herons.growFond(HERON_FOND_STEPS[step]!.from);
  frogs.growFond(FROG_FOND_STEPS[step]!.from);
  fish.growFond(FISH_FOND_STEPS[step]!.from);
  let [many, held, fewest] = [0, false, Infinity];
  run(30 * 60, () => {
    const holds = herons.heron?.prey !== undefined;
    if (holds && !held) many += 1;
    held = holds;
    fewest = Math.min(fewest, frogs.frogs.length, fish.fish.length);
  });
  assert.ok(fewest >= KEEPS, `never fewer than ${fewest}`);
  assert.ok(many >= CAUGHT[0] && many <= CAUGHT[1], `${many} caught in half an hour`);
}
