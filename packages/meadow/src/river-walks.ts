import { TICK_HZ } from "./clock.ts";
import { createMeadow, FOREST_SIZE, GRASS_FLOOR, GREEN_GROUND, type Meadow } from "./meadow.ts";
import type { BrookNear, Near } from "./river.ts";

// What the river's tests share (river.test.ts, river-weather.test.ts, river-flood.test.ts), and the washing's (washing.test.ts, washing-path.test.ts, washing-long.test.ts, streams.test.ts).

export const MINUTE = 60;
export const MIDDLE = FOREST_SIZE / 2;

export function run(meadow: Meadow, seconds: number): void {
  for (let t = 0; t < seconds * TICK_HZ; t += 1) meadow.tick();
}
export const forest = (seed: number): Meadow => createMeadow({ seed, size: FOREST_SIZE, growing: false, flowering: false });

// She walks straight to (x, y), a cell at a time.
export function walk(meadow: Meadow, x: number, y: number): void {
  const { x: fromX, y: fromY } = meadow.focus;
  const steps = Math.ceil(Math.hypot(x - fromX, y - fromY));
  for (let step = 1; step <= steps; step += 1) meadow.follow(fromX + ((x - fromX) * step) / steps, fromY + ((y - fromY) * step) / steps);
}

// The cells living now.
export function living({ live, size }: Meadow): number[] {
  const cells: number[] = [];
  for (let y = live.minY; y < live.maxY; y += 1) for (let x = live.minX; x < live.maxX; x += 1) cells.push(y * size + x);
  return cells;
}

// The river's cells living now, by how far down the map they lie: those in its channel.
export const channel = (meadow: Meadow): number[] => living(meadow).filter((cell) => meadow.river!.within((cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5));
export const riverOpen = (meadow: Meadow): number => channel(meadow).filter((cell) => meadow.open[cell] === 1).length;

// Whether open water runs unbroken, cell to next cell, from the uphill side of what lives to its downhill side.
export function unbroken(meadow: Meadow): boolean {
  const { live, size } = meadow;
  const reached = new Set<number>();
  const next: number[] = [];
  const reach = (x: number, y: number): void => {
    const cell = y * size + x;
    if (x < live.minX || x >= live.maxX || y < live.minY || y >= live.maxY || meadow.open[cell] !== 1 || reached.has(cell)) return;
    reached.add(cell);
    next.push(cell);
  };
  for (let x = live.minX; x < live.maxX; x += 1) if (meadow.river!.within(x + 0.5, live.minY + 0.5)) reach(x, live.minY);
  while (next.length > 0) {
    const cell = next.pop()!;
    const [x, y] = [cell % size, Math.floor(cell / size)];
    if (y === live.maxY - 1) return true;
    for (let j = -1; j <= 1; j += 1) for (let i = -1; i <= 1; i += 1) reach(x + i, y + j);
  }
  return false;
}

// She walks down the whole river from as near the mountains as she can come to its low end, `each` told every few cells.
export function alongTheRiver(meadow: Meadow, each: () => void): void {
  const { min, max } = meadow.reach;
  walk(meadow, meadow.river!.courseAt(min), min);
  for (let y = min; y <= max; y += 12) {
    walk(meadow, meadow.river!.courseAt(y), y);
    each();
  }
}

// What the washing's tests share. Land with nothing growing on it, as every forest opens, and its river near where she stands.
export const SEEDS = [1, 3, 7];
export function bareForest(seed: number): Meadow {
  const meadow = createMeadow({ seed, size: FOREST_SIZE, growing: false, flowering: false, desert: true });
  walk(meadow, meadow.river!.courseAt(MIDDLE), MIDDLE);
  return meadow;
}

// These checks are about water wearing bare ground, not about desert recovery. Hold the cells that started bare to that
// state while any cells the test planted stay planted; rain would otherwise green the desert banks and stop the wearing.
export function runBare(meadow: Meadow, seconds: number): void {
  const bare = living(meadow).filter((cell) => meadow.ground[cell]! < GREEN_GROUND);
  for (let elapsed = 0; elapsed < seconds; elapsed += 15) {
    for (const cell of bare) [meadow.ground[cell], meadow.grass[cell], meadow.grassHealth[cell]] = [0, GRASS_FLOOR, 0];
    run(meadow, Math.min(15, seconds - elapsed));
  }
}
// Where the river, and the stream nearest it if any is near, lie from this cell.
export const near = (meadow: Meadow, cell: number): Near => meadow.river!.near((cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5);
export const stream = (meadow: Meadow, cell: number): BrookNear | undefined => meadow.river!.brookNear((cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5);
// Whether the water has plainly worn it away.
export const worn = (meadow: Meadow, cell: number): boolean => meadow.height[cell]! < meadow.natural[cell]! - 0.15;
