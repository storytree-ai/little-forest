import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import { BLOOM, createMeadow, DRY_AFTER, FLOWER, FOREST_SIZE, HEALTHY, SHRUB, WILTING, type Meadow } from "./meadow.ts";

// Flowers are few, and die as their ground dries (ADR-0043 D5; Mick, voice.note_6bff9137f4b4: "The flowers are too
// frequent and annoying ... they also don't die easily so you sometimes get a flower in the middle of a dessert").

function run(meadow: Meadow, seconds: number, watch: () => void = () => {}): void {
  for (let t = 0; t < seconds * TICK_HZ; t += 1) {
    meadow.tick();
    watch();
  }
}

// A lush meadow, its every cell resting at this water in good sun, with no water of its own.
function lush(options: Parameters<typeof createMeadow>[0] = {}, water = 0.6): Meadow {
  const meadow = createMeadow({ seed: 5, size: 24, landWater: false, growing: false, ...options });
  meadow.switchTo("clear");
  meadow.water.fill(water);
  meadow.restWater.fill(water);
  meadow.sun.fill(0.6);
  meadow.ground.fill(1);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  return meadow;
}
const cellOf = (meadow: Meadow, flower: number): number => Math.floor(meadow.flowerY[flower]!) * meadow.size + Math.floor(meadow.flowerX[flower]!);

test("2.2 flowers are few in lush grass, and no patch fills with them, however long and however busy the bees", () => {
  const meadow = lush({ drying: false }, 0.65);
  run(meadow, 60);
  // Before ADR-0043 D5, 54 had opened in the first minute, and 160 stood after ten more.
  assert.ok(meadow.flowerCount >= 6 && meadow.flowerCount <= 35, `a minute on, some have opened (${meadow.flowerCount})`);
  for (let second = 0; second < 600; second += 1) {
    for (let flower = 0; flower < meadow.flowerCount; flower += 1) if (meadow.stage(flower) === BLOOM) meadow.pollinate(flower);
    run(meadow, 1);
  }
  assert.ok(meadow.flowerCount <= 110, `ten minutes on, they are still few (${meadow.flowerCount} in ${24 * 24} cells)`);
  for (let flower = 0; flower < meadow.flowerCount; flower += 1) {
    let near = 0;
    meadow.flowersNear(meadow.flowerX[flower]!, meadow.flowerY[flower]!, 1.35, () => (near += 1));
    assert.equal(near, 1, "none has another close by");
  }
});

test("3.3 as its ground dries a flower droops, then dies if no rain comes, well before that ground is desert or even cracks", () => {
  for (const water of [0.3, 0.5, 0.7]) {
    const meadow = lush({ flowering: false }, water);
    const flower = meadow.plant(8.5, 8.5, FLOWER);
    const shrub = meadow.plant(16.5, 16.5, SHRUB);
    meadow.flowerGrowth[flower] = 1;
    const cell = cellOf(meadow, flower);
    let [drooped, died, desert] = [0, 0, 0];
    let second = 0;
    while (desert === 0 && second < 1200) {
      run(meadow, 1);
      second += 1;
      if (drooped === 0 && meadow.harm(0) === WILTING) drooped = second;
      if (died === 0 && meadow.flowerCount === 1) {
        died = second;
        assert.equal(meadow.cracked[cell], 0, "the ground has not cracked yet");
        assert.equal(meadow.flowerKind[0], SHRUB, "and its bush, hardier, still stands");
      }
      if (meadow.desert[cell]! > 0) desert = second;
    }
    const said = `drooping ${drooped}, dead ${died}, desert ${desert} s, at water ${water}`;
    assert.ok(drooped > 180, `nothing withers for minutes (${said})`);
    assert.ok(died - drooped >= 45, `it droops for long enough to be seen and rained on (${said})`);
    assert.ok(desert - died > 90, `and is gone well before any sand (${said})`);
    assert.ok(shrub >= 0);
  }
});

test("3.3 rain while it droops brings a flower back, and holds it for a minute after", () => {
  const meadow = lush({ flowering: false });
  const flower = meadow.plant(8.5, 8.5, FLOWER);
  meadow.flowerGrowth[flower] = 1;
  while (meadow.flowerHealth[flower]! > 0.4) run(meadow, 1);
  assert.equal(meadow.harm(flower), WILTING);
  meadow.switchTo("rain");
  run(meadow, 12);
  assert.equal(meadow.harm(flower), HEALTHY, "it stands up again within seconds");
  meadow.switchTo("clear");
  run(meadow, 59, () => assert.equal(meadow.flowerHealth[flower], 1, "nothing dries in the first minute after rain"));
});

test("3.3 the land drying round her takes its flowers cell by cell: none ever stands in desert, nor dies of drought without drooping first", () => {
  for (const seed of [1, 7]) {
    const meadow = createMeadow({ seed });
    for (let y = 10; y < 40; y += 3) for (let x = 10; x < 40; x += 3) meadow.green(x, y);
    // Rained on well at first, then a little at a time, too little to save it, then not at all.
    let drooping = new Map<string, number>();
    let [most, deaths] = [0, 0];
    const watch = (): void => {
      const now = new Map<string, number>();
      for (let flower = 0; flower < meadow.flowerCount; flower += 1) {
        if (meadow.flowerKind[flower] !== FLOWER) continue;
        assert.equal(meadow.desert[cellOf(meadow, flower)], 0, "no flower on desert ground");
        const key = `${meadow.flowerX[flower]},${meadow.flowerY[flower]}`;
        now.set(key, meadow.harm(flower) === HEALTHY ? 0 : (drooping.get(key) ?? 0) + 1);
      }
      for (const [key, seconds] of drooping) {
        if (now.has(key)) continue;
        deaths += 1;
        assert.ok(seconds >= 20, `it had drooped (${seconds} s)`);
      }
      drooping = now;
      most = Math.max(most, now.size);
    };
    for (const [sun, rain] of [[120, 60], [150, 1], [150, 1], [150, 1], [150, 1], [150, 1], [400, 0]] as const) {
      const each = (seconds: number): void => {
        for (let second = 0; second < seconds; second += 1) {
          run(meadow, 1);
          watch();
        }
      };
      each(sun);
      if (rain > 0) meadow.switchTo("rain");
      each(rain);
      meadow.switchTo("clear");
    }
    assert.ok(most > 20 && deaths > 10, `seed ${seed}: they came, up to ${most}, and died (${deaths})`);
    for (let flower = 0; flower < meadow.flowerCount; flower += 1) if (meadow.flowerKind[flower] === FLOWER) assert.ok(meadow.dry[cellOf(meadow, flower)]! < 1 || meadow.fed[cellOf(meadow, flower)]! > 0 || meadow.harm(flower) === WILTING, "all that still stand well are where the ground is not dry, by the rain's pools");
  }
});

test("3.3 a flower by a standing pool of rain never droops for want of water", () => {
  const meadow = createMeadow({ seed: 7, flowering: false, growing: false });
  for (let tap = 0; tap < 3; tap += 1) meadow.lower(30.5, 18.5);
  for (let shower = 0; shower < 3; shower += 1) meadow.rain(30.5, 18.5);
  run(meadow, 5);
  const flowers = [2, 3, 4].map((away) => meadow.plant(30.5 + away, 18.5, FLOWER));
  const fed = flowers.filter((flower) => meadow.fed[cellOf(meadow, flower)]! > 0);
  assert.ok(fed.length >= 2, "some stand where the water feeds");
  run(meadow, 2 * DRY_AFTER, () => {
    for (const flower of fed) assert.equal(meadow.flowerHealth[flower], 1);
  });
});

test("3.3 flowers on land she walked away from have died as it dried, when she comes back to it", () => {
  const meadow = createMeadow({ seed: 5, size: FOREST_SIZE });
  const middle = FOREST_SIZE / 2;
  for (let y = -6; y <= 6; y += 3) for (let x = -6; x <= 6; x += 3) meadow.green(middle + x, middle + y);
  run(meadow, 100);
  assert.ok(meadow.flowerCount > 5);
  meadow.follow(middle + 60, middle);
  run(meadow, 700);
  meadow.follow(middle, middle);
  run(meadow, 10);
  for (let flower = 0; flower < meadow.flowerCount; flower += 1) if (meadow.flowerKind[flower] === FLOWER) assert.equal(meadow.desert[cellOf(meadow, flower)], 0, "no flower on desert ground");
});
