import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, LASTS_AFTER, type Meadow } from "@little-forest/meadow/meadow";

import { createFish, type Fishes } from "./fish.ts";
import { createFrogs, type Frogs } from "./frogs.ts";
import { createHerons, type Herons } from "./herons.ts";

// What the tests of the pond's animals share (fish.test.ts, herons.test.ts, herons-long.test.ts): a meadow of one screen with a round pond
// in its middle, deep there and shelving to its shore.
export const [POND_X, POND_Y] = [24, 24];
const ROUND = 4.5;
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

// `old`: it has lasted already, with lilies and frogs on it. `herons`: whether they come.
export function pondLife({ seed = 3, old = false, herons: come = true }: { seed?: number; old?: boolean; herons?: boolean } = {}): PondLife {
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
  const frogs = createFrogs(meadow, { seed });
  const fish = createFish(meadow, { seed });
  const herons = createHerons(meadow, frogs, fish, { seed });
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
