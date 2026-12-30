import { test } from "node:test";
import assert from "node:assert/strict";

import { DROWNING, FLOWER, GREEN_GROUND, RIVER_WOKEN } from "./meadow.ts";
import { bareForest, forest, living, near, run, stream, worn } from "./river-walks.ts";

// How soon a flood comes on, and how soon the river is seen to take its bare banks (Mick, voice.note_c07908278bfa: "I didn't
// notice it wash anything away as it happens quite slowly, could be sped up a little but overall the pace is fine"): a small
// step sooner, with the same warning.

test("3.1, 3.2 rain floods a twentieth of the low land well within its first minute, and each plant there still droops for as long before it goes", () => {
  for (const seed of [2, 3, 7]) {
    const meadow = forest(seed);
    const land = living(meadow).filter((cell) => !meadow.river!.within((cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5));
    for (const cell of land) {
      const [x, y] = [cell % meadow.size, Math.floor(cell / meadow.size)];
      if (x % 3 === 0 && y % 3 === 0) meadow.crowdIn(x + 0.5, y + 0.5, FLOWER);
    }
    const before = meadow.flowerCount;
    const already = land.filter((cell) => meadow.open[cell] === 1).length;
    meadow.switchTo("rain");
    let [flooded, droops, gone] = [0, 0, 0];
    for (let second = 1; second <= 90 && (flooded === 0 || gone === 0); second += 1) {
      run(meadow, 1);
      if (flooded === 0 && land.filter((cell) => meadow.open[cell] === 1).length - already > 0.05 * land.length) flooded = second;
      for (let plant = 0; droops === 0 && plant < meadow.flowerCount; plant += 1) if (meadow.harm(plant) === DROWNING) droops = second;
      if (gone === 0 && meadow.flowerCount < before) gone = second;
    }
    assert.ok(flooded > 20 && flooded < 44, `seed ${seed}: a twentieth under water after ${flooded} s`);
    assert.ok(droops > 0 && gone - droops >= 28, `seed ${seed}: the first droops at ${droops} s and goes at ${gone} s`);
  }
});

test("3.7 the river, high as her opening leaves it, is seen to take its bare banks within twenty seconds, and passing rain on a low river takes none", () => {
  for (const [seed, passing] of [[1, true], [1, false], [7, false]] as const) {
    const meadow = bareForest(seed);
    const banks = living(meadow).filter((cell) => {
      const { away, half } = near(meadow, cell);
      return meadow.ground[cell]! < GREEN_GROUND && away > half && away < half + 3 && (stream(meadow, cell)?.away ?? 9) > 4;
    });
    const taken = (): number => banks.filter((cell) => worn(meadow, cell)).length;
    if (passing) {
      // The longest rain that comes by itself (weather-cycle.ts).
      meadow.switchTo("rain");
      run(meadow, 90);
      assert.equal(taken(), 0, `seed ${seed}: none in passing rain`);
      continue;
    }
    meadow.riseTo(RIVER_WOKEN);
    run(meadow, 12);
    assert.equal(taken(), 0, `seed ${seed}: slowly`);
    run(meadow, 8);
    assert.ok(taken() > 0, `seed ${seed}: then plainly`);
  }
});
