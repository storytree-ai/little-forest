import { test } from "node:test";
import assert from "node:assert/strict";

import { createMeadow, DESERT_SECONDS, FOREST_SIZE } from "./meadow.ts";
import { alongTheRiver, channel, forest, living, MIDDLE, MINUTE, run, unbroken, walk } from "./river-walks.ts";
import { RELIEF } from "./terrain.ts";

// The river (ADR-0046 D1; Mick, voice.note_41f38e7b9473: "water should flow from uphill mountains naturally right ? ... Should
// we have pre-existing river biomes that source from off the map uphill? ... When she casts rain down it can naturally pool
// into these rivers then"): one side of the forest is uphill, toward mountains, and a river that is there from the start comes
// in from off the map on that side and runs down across it, rising with her rain and falling back in the sun.

const SEEDS = [1, 2, 3, 5, 7, 11];

test("ADR-0046 D1 the land falls from its uphill side, toward mountains, to its low side, with its gentle hills and hollows still on it", () => {
  for (const seed of SEEDS) {
    const meadow = forest(seed);
    const rows: number[] = [];
    alongTheRiver(meadow, () => {
      const { live, size } = meadow;
      let sum = 0;
      const y = Math.floor(meadow.focus.y);
      for (let x = live.minX; x < live.maxX; x += 1) sum += meadow.height[y * size + x]!;
      rows.push(sum / (live.maxX - live.minX));
    });
    for (let k = 2; k < rows.length; k += 1) assert.ok(rows[k]! < rows[k - 2]!, `seed ${seed}: it falls all the way down (${rows.map((row) => row.toFixed(1)).join(" ")})`);
    assert.ok(rows[0]! - rows[1]! > 2 * (rows.at(-3)! - rows.at(-2)!), `seed ${seed}: steepest by the mountains`);
    walk(meadow, MIDDLE, MIDDLE);
    let relief = 0;
    for (let x = meadow.live.minX; x < meadow.live.maxX; x += 1) relief = Math.max(relief, Math.abs(meadow.height[(MIDDLE + 10) * meadow.size + x]! - meadow.height[(MIDDLE + 10) * meadow.size + meadow.live.minX]!));
    assert.ok(relief > 0.3 * RELIEF, `seed ${seed}: hills and hollows across it (${relief.toFixed(2)})`);
  }
});

test("ADR-0046 D1 the river is there from the start, near where she starts and clear of her glade", () => {
  const sides = new Set<number>();
  for (const seed of SEEDS) {
    const meadow = forest(seed);
    assert.ok(unbroken(meadow), `seed ${seed}: running as the forest opens`);
    const shore = meadow.nearestWater(MIDDLE, MIDDLE)!;
    assert.ok(shore.distance > 7.1 && shore.distance < 13, `seed ${seed}: ${shore.distance.toFixed(1)} cells from her`);
    sides.add(Math.sign(shore.x - MIDDLE));
    const { min, max } = meadow.glade;
    for (let y = min; y < max; y += 1) for (let x = min; x < max; x += 1) assert.equal(meadow.open[y * meadow.size + x], 0, "her glade is dry");
  }
  assert.equal(sides.size, 2, "on one side of her in one forest, on the other in another");
});

test("ADR-0046 D1 it comes in over the uphill edge and runs downhill unbroken to the low edge, off the map: no spring, no end", () => {
  for (const seed of SEEDS) {
    const meadow = forest(seed);
    const { size } = meadow;
    const river = meadow.river!;
    let [top, bottom] = [false, false];
    alongTheRiver(meadow, () => {
      assert.ok(unbroken(meadow), `seed ${seed}: unbroken at ${meadow.focus.y}`);
      for (const cell of channel(meadow)) if (meadow.open[cell] === 1) [top, bottom] = [top || cell < size, bottom || cell >= size * (size - 1)];
    });
    assert.ok(top && bottom, `seed ${seed}: from the map's one edge to the other`);
    let last = Infinity;
    for (let y = 0; y <= size; y += 1) {
      const surface = river.surface(y, 0.5);
      assert.ok(surface < last, `seed ${seed}: down all the way (${y})`);
      last = surface;
    }
    // It winds: never long straight, never the same way for long.
    let turns = 0;
    for (let y = 3; y < size - 3; y += 1) if ((river.courseAt(y) - river.courseAt(y - 3)) * (river.courseAt(y + 3) - river.courseAt(y)) < 0) turns += 1;
    assert.ok(turns > 6, `seed ${seed}: it winds`);
  }
});

test("ADR-0046 D1 rain runs downhill into it: the land by the river sheds its rain, and pours out over its low end", () => {
  const meadow = forest(3);
  const { river, size } = meadow;
  meadow.switchTo("rain");
  run(meadow, 2 * MINUTE);
  // On the land that falls to it, a cell off its banks to four, hardly any stands.
  const beside = living(meadow).filter((cell) => {
    const { away, half } = river!.near((cell % size) + 0.5, Math.floor(cell / size) + 0.5);
    return away > half + 2 && away < half + 4;
  });
  const wet = beside.filter((cell) => meadow.open[cell] === 1).length;
  assert.ok(wet < 0.2 * beside.length, `${wet} of ${beside.length} cells beside it stand in water`);
});

test("ADR-0046 D1 the river is the same whichever way she comes to it, and as high as the weather has left it", () => {
  const [stayed, came] = [forest(5), forest(5)];
  const at = [stayed.river!.courseAt(MIDDLE + 60), MIDDLE + 60] as const;
  walk(stayed, ...at);
  for (const meadow of [stayed, came]) {
    meadow.switchTo("rain");
    run(meadow, 4 * MINUTE);
  }
  walk(came, ...at);
  const cells = channel(stayed);
  assert.deepEqual(channel(came), cells);
  for (const cell of cells) {
    assert.ok(Math.abs(came.depth[cell]! - stayed.depth[cell]!) < 1e-6);
    assert.equal(came.open[cell], stayed.open[cell]);
  }
});

test("ADR-0046 D1 its banks are green as the forest opens, and nothing grows or is dug in its bed, not even when it is nearly dry", () => {
  const meadow = createMeadow({ seed: 7, size: FOREST_SIZE });
  const { river, size } = meadow;
  const banks = living(meadow).filter((cell) => {
    const { away, half } = river!.near((cell % size) + 0.5, Math.floor(cell / size) + 0.5);
    return away > half + 0.5 && away < half + 2;
  });
  const mean = banks.reduce((sum, cell) => sum + meadow.ground[cell]!, 0) / banks.length;
  assert.ok(mean > 0.6, `green beside it (${mean.toFixed(2)})`);
  run(meadow, DESERT_SECONDS + 3 * MINUTE);
  for (let y = MIDDLE - 15; y < MIDDLE + 15; y += 1) {
    assert.equal(meadow.fits(river!.courseAt(y), y, 0.2), false);
    assert.equal(meadow.dig(river!.courseAt(y), y), false);
  }
});

test("a meadow of one screen, for the checks of what is on it, has no slope and no river", () => {
  assert.equal(createMeadow({ seed: 7 }).river, undefined);
});
