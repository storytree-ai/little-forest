import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, FOREST_SIZE, GRASS_FLOOR, GRASS_MOST, type Meadow } from "@little-forest/meadow/meadow";

import { BREED_AFTER, BREED_GRASS, createRabbits, GRAZING, GROW_SECONDS, LITTER, NEAR_SIDE, RABBITS_MOST, type Rabbits, RESTING, SLEEPING } from "./rabbits.ts";

const SECOND = TICK_HZ;
const MINUTE = 60 * SECOND;

// A glade all green, a burrow dug in it with this many grown rabbits living there, and a pond beside it. She
// has never greened it, so no rabbit walks in: any more are born there.
function housed(many: number): { meadow: Meadow; rabbits: Rabbits } {
  const meadow = createMeadow({ seed: 7, growing: false, flowering: false, landWater: false });
  meadow.ground.fill(1);
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  const { min } = meadow.glade;
  assert.ok(meadow.lower(min + 2, min + 2) && meadow.lower(min + 2, min + 2), "dug");
  meadow.rain(min + 2, min + 2);
  for (let tick = 0; tick < 30 * SECOND; tick += 1) meadow.tick();
  assert.ok(meadow.pools.length > 0, "a pond");
  assert.ok(meadow.dig(min + 6.5, min + 6.5), "a burrow");
  const rabbits = createRabbits(meadow, { seed: 3 });
  for (let k = 0; k < many; k += 1) rabbits.home[rabbits.crowdIn(min + 5 + k * 0.7, min + 5)] = 0;
  return { meadow, rabbits };
}

// Ticks both, the glade's green held at `green` lush cells' worth, a shower over its pond every two minutes.
function run(meadow: Meadow, rabbits: Rabbits, ticks: number, green: number, watch: () => void = () => {}): void {
  const { min, max } = meadow.glade;
  const level = GRASS_FLOOR + ((GRASS_MOST - GRASS_FLOOR) * green) / (max - min - NEAR_SIDE) ** 2;
  for (let tick = 0; tick < ticks; tick += 1) {
    if (tick % (2 * MINUTE) === MINUTE) meadow.rain(min + 2, min + 2);
    meadow.tick();
    for (let y = min; y < max; y += 1) for (let x = min; x < max; x += 1) meadow.grass[y * meadow.size + x] = level;
    rabbits.tick();
    watch();
  }
}

test("ADR-0040 D8 two happy, housed rabbits have babies, once they have drunk and rested at home; they come up out of the burrow small, and grow", () => {
  const { meadow, rabbits } = housed(2);
  const rested = new Set<number>();
  const under = new Map<number, number>();
  const born = new Map<number, number>();
  let [bornAt, tick, cameUp] = [-1, 0, 0];
  run(meadow, rabbits, 5 * MINUTE, 80, () => {
    tick += 1;
    for (let k = 0; k < rabbits.count; k += 1) {
      const id = rabbits.id[k]!;
      if (id <= 2) {
        assert.equal(rabbits.grown[k], 1, "one that came in from the forest is grown");
        if (rabbits.state[k] === RESTING && rabbits.under[k] === 1) rested.add(id);
        continue;
      }
      if (!born.has(id)) {
        if (bornAt < 0) bornAt = tick;
        assert.equal(rested.size, 2, "only once both have rested");
        const burrow = meadow.burrows[rabbits.home[k]!]!;
        assert.ok(Math.hypot(rabbits.x[k]! - burrow.x, rabbits.y[k]! - burrow.y) < 0.01, "in the burrow, its home");
        assert.equal(rabbits.under[k], 1, "down in it, out of sight");
        assert.ok(rabbits.grown[k]! < 0.05, "newborn");
      } else {
        assert.ok(rabbits.grown[k]! >= born.get(id)!, "it only grows");
        if (under.get(id)! > 0 && rabbits.under[k] === 0 && rabbits.state[k] === GRAZING) cameUp += 1;
      }
      under.set(id, rabbits.under[k]!);
      born.set(id, rabbits.grown[k]!);
    }
  });
  assert.ok(born.size >= 2, `babies came (${born.size})`);
  assert.ok(cameUp >= 2, "and up out of the burrow");
  run(meadow, rabbits, GROW_SECONDS * SECOND, 80);
  const first = rabbits.id.indexOf(3);
  assert.equal(rabbits.grown[first], 1, "and grew up");
});

test("ADR-0040 D8 one rabbit alone has no babies, however happy; nor do two with no burrow yet", () => {
  const { meadow, rabbits } = housed(1);
  let slept = false;
  run(meadow, rabbits, 10.5 * MINUTE, 80, () => {
    assert.equal(rabbits.count, 1);
    slept ||= rabbits.state[0] === SLEEPING && rabbits.under[0] === 1;
  });
  assert.ok(slept, "it slept");
  const two = housed(2);
  run(two.meadow, two.rabbits, 6 * MINUTE, 80, () => {
    two.rabbits.home[0] = two.rabbits.home[1] = -1;
    assert.equal(two.rabbits.count, 2);
  });
});

test("ADR-0040 D8 they breed only as far as the grass feeds them, and stop when it runs short", () => {
  for (const feeds of [3, 6]) {
    const { meadow, rabbits } = housed(2);
    run(meadow, rabbits, 10 * MINUTE, BREED_GRASS * feeds + 1, () => assert.ok(rabbits.count <= feeds));
    assert.equal(rabbits.count, feeds, `grass for ${feeds} rabbits raises ${feeds}`);
  }
  const { meadow, rabbits } = housed(2);
  run(meadow, rabbits, 6 * MINUTE, BREED_GRASS * 3 - 1, () => assert.equal(rabbits.count, 2, "too little for a third: none"));
});

test("ADR-0040 D8 with no water near, none are born", () => {
  const { meadow, rabbits } = housed(2);
  // Not grown till both have drunk; then the pond is gone, or, in the same forest, stays.
  run(meadow, rabbits, 90 * SECOND, 80, () => rabbits.grown.fill(0.99));
  assert.ok(rabbits.count === 2 && rabbits.thirst[0]! < 60 && rabbits.thirst[1]! < 60, "both drank");
  run(meadow, rabbits, 6 * MINUTE, 80, () => {
    meadow.depth.fill(0);
    // Watered by hand, so that it is the land's want of water, not their thirst, that stops them.
    rabbits.thirst.fill(0);
    assert.equal(rabbits.count, 2);
  });
  assert.equal(meadow.pools.length, 0);
});

test("ADR-0040 D8 never a horde: litters are a good while apart, and never past the most", () => {
  const { meadow, rabbits } = housed(2);
  const births: number[] = [];
  let [tick, last] = [0, 2];
  run(meadow, rabbits, 14 * MINUTE, 81, () => {
    tick += 1;
    if (rabbits.count > last) {
      births.push(tick);
      assert.ok(rabbits.count - last <= LITTER);
    }
    last = rabbits.count;
    assert.ok(rabbits.count <= RABBITS_MOST);
  });
  assert.ok(rabbits.count >= 8, `past eight (${rabbits.count})`);
  for (let k = 1; k < births.length; k += 1) assert.ok(births[k]! - births[k - 1]! >= BREED_AFTER * SECOND, "a good while apart");
});

// An ordinary game on the game's own forest: she greens round about where she stands every so often and lets it
// rain a while now and then, no more than one tap in ten seconds.
test("ADR-0040 D8 a well-kept forest reaches eight rabbits or more in an ordinary game", () => {
  for (const seed of [7, 8, 9]) {
    const meadow = createMeadow({ seed, size: FOREST_SIZE });
    const rabbits = createRabbits(meadow, { seed });
    const { min } = meadow.glade;
    let most = 0;
    let at = 0;
    for (let tick = 0; tick < 20 * MINUTE && most < 8; tick += 1) {
      if (tick % (10 * SECOND) === 0) {
        const k = tick / (10 * SECOND);
        if (k % 18 === 8) meadow.switchTo("rain");
        else if (k % 18 === 12) meadow.switchTo("clear");
        else meadow.green(min + 1.2 + ((k * 3.7) % 7.5), min + 1.2 + ((k * 2.3) % 7.5));
      }
      meadow.tick();
      rabbits.tick();
      most = Math.max(most, rabbits.near);
      at = tick;
    }
    assert.ok(most >= 8, `seed ${seed}: ${most} rabbits within ${(at / MINUTE).toFixed(1)} minutes`);
  }
});
