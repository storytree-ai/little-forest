import { test } from "node:test";
import assert from "node:assert/strict";

import { type Meadow, TREE } from "./meadow.ts";
import { bareForest, living, MIDDLE, MINUTE, near, run, runBare, SEEDS, stream, worn } from "./river-walks.ts";

// Bare land in the water's path washes away and planted land holds (ADR-0046 D2; Mick, voice.note_1a98e1d4b8f7: "if she greens a
// space enough, then the bare land around it washes away and turns into the river where there are no plants?").

// Greens the bank on this side of the river, all along what is `within` this far of her, up or down the map.
function greenBank(meadow: Meadow, side: number, within: number): void {
  for (let y = MIDDLE - within; y <= MIDDLE + within; y += 1) for (const off of [3, 5]) meadow.green(meadow.river!.courseAt(y) + side * off, y);
}

test("ADR-0046 D2 her rain wears bare banks away and the river takes them, while the planted bank across from them holds", () => {
  for (const seed of SEEDS) {
    const meadow = bareForest(seed);
    greenBank(meadow, 1, 12);
    meadow.switchTo("rain");
    runBare(meadow, 6 * MINUTE);
    const beside = living(meadow).filter((cell) => {
      const { away, half, at } = near(meadow, cell);
      return away > half && away < half + 1.2 && Math.abs(at - MIDDLE) < 9 && !meadow.river!.crossing((cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5) && (stream(meadow, cell)?.away ?? 9) > 4;
    });
    const [planted, bare] = [1, -1].map((side) => beside.filter((cell) => near(meadow, cell).side === side)) as [number[], number[]];
    assert.ok(planted.length > 5 && bare.length > 5, `seed ${seed}: banks to look at (${planted.length}, ${bare.length})`);
    const taken = bare.filter((cell) => worn(meadow, cell) && meadow.open[cell] === 1);
    assert.ok(taken.length > 0.7 * bare.length, `seed ${seed}: the river takes the bare bank (${taken.length} of ${bare.length} cells)`);
    assert.equal(planted.filter((cell) => meadow.height[cell] !== meadow.natural[cell]).length, 0, `seed ${seed}: and none of the planted one`);
    assert.ok(taken.some((cell) => meadow.mud[cell]! > 0), `seed ${seed}: muddy where it wears`);
    meadow.switchTo("clear");
    run(meadow, 4 * MINUTE);
    assert.equal(planted.filter((cell) => meadow.height[cell] !== meadow.natural[cell]).length, 0, `seed ${seed}: nor while the river falls after it`);
  }
});

test("ADR-0046 D2 a tree holds its bank for good, though a flood has cleared all else", () => {
  const meadow = bareForest(3);
  const { river, size } = meadow;
  const y = MIDDLE + 1;
  const { away, half } = river!.near(river!.courseAt(y) + 3.2, y);
  const x = river!.courseAt(y) + 3.2 - (away - half - 0.8);
  meadow.plant(x, y, TREE);
  const [cell, before] = [Math.floor(meadow.flowerY[0]!) * size + Math.floor(meadow.flowerX[0]!), Float32Array.from(meadow.height)];
  meadow.switchTo("rain");
  runBare(meadow, 15 * MINUTE);
  assert.equal(meadow.flowerCount, 1);
  assert.equal(meadow.height[cell], before[cell], "the ground it stands in is there");
});

test("ADR-0046 D2 a forest started over has its land whole again", () => {
  const meadow = bareForest(1);
  meadow.switchTo("rain");
  runBare(meadow, 5 * MINUTE);
  assert.notDeepEqual(meadow.height, meadow.natural);
  meadow.reset(1);
  assert.deepEqual(meadow.height, meadow.natural);
  assert.ok(meadow.mud.every((mud) => mud === 0));
});
