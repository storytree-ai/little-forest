import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { createMeadow, DESERT_SECONDS, FOREST_SIZE, type Meadow } from "./meadow.ts";
import { createYardstick, processorMs } from "./yardstick.ts";

// Only the land near her lives (ADR-0040 D5), but the weather is the whole map's (ADR-0043 D3), so what she walks to is brought on
// to what the weather has made of it meanwhile, before she sees it.

const MINUTE = 60;
const MIDDLE = FOREST_SIZE / 2;

function run(meadow: Meadow, seconds: number): void {
  for (let t = 0; t < seconds * TICK_HZ; t += 1) meadow.tick();
}
// She walks straight to (x, y), half a cell at a time.
function walk(meadow: Meadow, x: number, y: number): void {
  const { x: fromX, y: fromY } = meadow.focus;
  const steps = Math.ceil(Math.hypot(x - fromX, y - fromY) * 2);
  for (let step = 1; step <= steps; step += 1) meadow.follow(fromX + ((x - fromX) * step) / steps, fromY + ((y - fromY) * step) / steps);
}

const patch = (meadow: Meadow, name: "water" | "dry" | "desert" | "ground" | "grass" | "depth", x: number, y: number): number => {
  let sum = 0;
  for (let j = y; j < y + 4; j += 1) for (let i = x; i < x + 4; i += 1) sum += meadow[name][j * meadow.size + i]!;
  return sum / 16;
};

test("ADR-0043 D3 land she walks to looks as the whole map's weather has left it: as if she had been there all the while", () => {
  for (const [first, second] of [[["rain", 4], ["clear", 0]], [["clear", 7], ["rain", 1]], [["rain", 3], ["clear", 5]], [["clear", 19], ["clear", 0]]] as const) {
    const [there, came] = [0, 1].map(() => createMeadow({ seed: 5, size: FOREST_SIZE, growing: false, flowering: false })) as [Meadow, Meadow];
    // Land she has seen before, a little way in from land she never has.
    const [x, y] = [MIDDLE + 60, MIDDLE + 10];
    walk(there, x, y);
    walk(came, x - 20, y);
    walk(came, MIDDLE, MIDDLE);
    for (const meadow of [there, came]) {
      for (const [weather, minutes] of [first, second]) {
        meadow.switchTo(weather);
        run(meadow, minutes * MINUTE);
      }
    }
    walk(came, x, y);
    // What the pools feed is the loosest: on the river's slope (ADR-0046 D1) rain runs off as it falls, so its pools are smaller
    // and each lies less surely where it is brought on.
    for (const [name, off] of [["water", 0.06], ["dry", 0.18], ["desert", 0.05], ["ground", 0.17], ["grass", 0.13], ["depth", 0.02]] as const) {
      // Patch by patch, four cells square: a pool's edge may fall a cell off.
      let [sum, n] = [0, 0];
      for (let j = y - 20; j < y + 20; j += 4) for (let i = x - 20; i < x + 20; i += 4) [sum, n] = [sum + Math.abs(patch(there, name, i, j) - patch(came, name, i, j)), n + 1];
      assert.ok(sum / n < off, `${first.join(" ")} then ${second.join(" ")} min: ${name} is ${(sum / n).toFixed(3)} off, patch by patch`);
    }
  }
});

test("ADR-0043 D3 the pools rain left on land she walks to lie in its hollows, and hardly move as she comes", () => {
  const meadow = createMeadow({ seed: 5, size: FOREST_SIZE });
  meadow.switchTo("rain");
  run(meadow, 5 * MINUTE);
  walk(meadow, MIDDLE + 60, MIDDLE);
  const [x, y] = [MIDDLE + 60, MIDDLE];
  const cells: number[] = [];
  for (let j = y - 20; j < y + 20; j += 1) for (let i = x - 20; i < x + 20; i += 1) cells.push(j * meadow.size + i);
  const open = cells.filter((cell) => meadow.open[cell] === 1);
  assert.ok(open.length > 30, `pools (${open.length} cells)`);
  // Low for where it is on the long slope down the map.
  const over = (cell: number): number => meadow.height[cell]! - meadow.slopeAt(Math.floor(cell / meadow.size) + 0.5);
  const middling = cells.map(over).sort((a, b) => a - b)[cells.length / 2]!;
  assert.ok(open.filter((cell) => over(cell) <= middling).length > 0.9 * open.length, "in the low ground");
  run(meadow, 20);
  const stayed = open.filter((cell) => meadow.open[cell] === 1).length;
  assert.ok(stayed > 0.7 * open.length, `the most of them there still as the water settles (${stayed} of ${open.length})`);
});

test("ADR-0043 D3 the plants far off live by the same weather: a drought kills them while she is away", () => {
  const meadow = createMeadow({ seed: 5, size: FOREST_SIZE, growing: false, flowering: false });
  meadow.plant(MIDDLE, MIDDLE);
  walk(meadow, MIDDLE + 70, MIDDLE);
  run(meadow, 1.6 * DESERT_SECONDS);
  assert.equal(meadow.flowerCount, 1, "far off, nothing is worked out");
  walk(meadow, MIDDLE, MIDDLE);
  run(meadow, 1);
  assert.equal(meadow.flowerCount, 0, "but she comes back to desert, and nothing stands in it");
});

test("ADR-0043 D3 bringing the land on as she walks fits in a frame", () => {
  const meadow = createMeadow({ seed: 5, size: FOREST_SIZE });
  meadow.switchTo("rain");
  run(meadow, 3 * MINUTE);
  meadow.switchTo("clear");
  run(meadow, 17 * MINUTE);
  walk(meadow, MIDDLE + 20, MIDDLE);
  const yardstick = createYardstick();
  const took: number[] = [];
  for (let step = 1; step <= 160; step += 1) {
    if (step % 40 === 1) yardstick.measure();
    took.push(processorMs(() => meadow.follow(MIDDLE + 20 + step / 4, MIDDLE + step / 4)));
  }
  const slowness = yardstick.slowness();
  took.sort((a, b) => a - b);
  // A quarter of a 33 ms frame at a tablet four times slower, and more on a machine that is slow itself (yardstick.ts).
  assert.ok(took[Math.floor(took.length * 0.97)]! < 8 * slowness, `the slowest few steps took ${took.slice(-5).map((ms) => ms.toFixed(1)).join(", ")} ms, on a machine ${slowness.toFixed(1)} times slower`);
});
