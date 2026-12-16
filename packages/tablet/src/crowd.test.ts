import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { BLOOM } from "@little-forest/meadow/meadow";

import { crowdForest, HEADROOM, readCrowd, TARGET } from "./crowd.ts";

test("4.2 ?crowd asks for the research pass's target, or a count of animals and plants", () => {
  assert.equal(readCrowd(new URLSearchParams("")), undefined, "no crowd unless asked for");
  assert.deepEqual(readCrowd(new URLSearchParams("crowd")), TARGET);
  assert.deepEqual(TARGET, { animals: 50, plants: 300 });
  assert.deepEqual(HEADROOM, { animals: 100, plants: 600 });
  assert.deepEqual(readCrowd(new URLSearchParams("crowd=100:600")), HEADROOM);
  assert.deepEqual(readCrowd(new URLSearchParams("crowd=nonsense")), TARGET);
});

for (const crowd of [TARGET, HEADROOM]) {
  test(`4.2 a crowded forest holds ${crowd.animals} animals and ${crowd.plants} blooming plants in the glade, and keeps them for the measuring`, () => {
    const forest = crowdForest(7, crowd);
    const { meadow, bees, rabbits } = forest;
    const { min, max } = meadow.glade;
    const middle = (min + max) / 2;
    assert.equal(bees.count + rabbits.count, crowd.animals);
    assert.equal(bees.count, crowd.animals / 2);
    assert.equal(meadow.flowerCount, crowd.plants);
    for (let flower = 0; flower < meadow.flowerCount; flower += 1) {
      assert.equal(meadow.stage(flower), BLOOM);
      assert.equal(meadow.flowerSown[flower], 0, "a wild flower, not one she planted");
      assert.ok(Math.hypot(meadow.flowerX[flower]! - middle, meadow.flowerY[flower]! - middle) < (max - min) / 2, "every plant is in the glade's round middle, so on screen");
    }
    // A warm-up and a measuring run of the harness: ten seconds of ticks.
    for (let tick = 0; tick < 10 * TICK_HZ; tick += 1) forest.tick();
    assert.equal(bees.count + rabbits.count, crowd.animals, "no animal has left yet");
    assert.equal(meadow.flowerCount, crowd.plants, "no plant has died or spread past the count");
    for (const animals of [bees, rabbits]) {
      for (let k = 0; k < animals.count; k += 1) {
        assert.ok(animals.x[k]! >= min && animals.x[k]! <= max && animals.y[k]! >= min && animals.y[k]! <= max, "every animal is in the glade");
      }
    }
  });
}
