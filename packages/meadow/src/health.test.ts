import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "./clock.ts";
import {
  balance,
  COLLAPSE_AFTER,
  COLLAPSE_LUSHNESS,
  createForestHealth,
  freshHealth,
  nextHealth,
  readForest,
  STEADY_ABOVE,
  WOBBLE_BELOW,
  type ForestReading,
  type Visitors,
} from "./health.ts";
import { BLOOM, createMeadow, GRASS_FLOOR, type Meadow } from "./meadow.ts";

const SECOND = TICK_HZ;
const MINUTE = 60 * TICK_HZ;
const none: Visitors = { count: 0, hungry: 0 };

// A comfortable meadow the game's size, its glade's grass held at one level.
function meadowAt(grass: number): Meadow {
  const meadow = createMeadow({ seed: 3 });
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  meadow.grass.fill(grass);
  return meadow;
}

// A reading of a meadow in good heart, and one of the same meadow grazed bare by hungry rabbits.
const balanced: ForestReading = { lushness: 0.62, flowers: 12, harmed: 0, blooms: 8, bees: 2, rabbits: 5, hungry: 0 };
const overgrazed: ForestReading = { lushness: 0.22, flowers: 12, harmed: 0, blooms: 8, bees: 2, rabbits: 8, hungry: 3 };

test("4.1 the reading is a pure function of the meadow and its animals: the same state reads the same, and reading changes nothing", () => {
  const meadow = meadowAt(0.6);
  const { min } = meadow.glade;
  for (const [x, y] of [[min + 2, min + 2], [min + 5, min + 6], [min + 8, min + 3]] as const) meadow.plant(x, y);
  meadow.flowerGrowth.fill(1, 0, 2);
  // The third plant's ground dries until it cracks, and it wilts.
  const dry = (min + 3) * meadow.size + min + 8;
  meadow.water[dry] = meadow.restWater[dry] = 0;
  for (let tick = 0; tick < 8 * SECOND; tick += 1) meadow.tick();
  const bees: Visitors = { count: 3, hungry: 1 };
  const rabbits: Visitors = { count: 4, hungry: 2 };
  const before = Array.from(meadow.grass);
  const first = readForest(meadow, bees, rabbits);
  assert.deepEqual(readForest(meadow, bees, rabbits), first);
  assert.deepEqual(Array.from(meadow.grass), before, "reading leaves the meadow as it was");
  assert.equal(first.flowers, 3);
  assert.equal(first.blooms, 2, "two healthy blooms");
  assert.equal(first.harmed, 1, "one plant wilting on cracked ground");
  assert.equal(first.bees, 3);
  assert.equal(first.rabbits, 4);
  assert.equal(first.hungry, 3);
  let sum = 0;
  for (let y = min; y < meadow.glade.max; y += 1) for (let x = min; x < meadow.glade.max; x += 1) sum += meadow.grass[y * meadow.size + x]!;
  assert.ok(Math.abs(first.lushness - sum / (meadow.glade.max - min) ** 2) < 1e-6, "the glade's mean grass");
  assert.equal(meadow.stage(0), BLOOM);
});

test("4.1 balance reads high for a meadow in good heart and low for a bare, hungry or wilting one", () => {
  assert.ok(balance(balanced) > STEADY_ABOVE, `balanced (${balance(balanced)})`);
  assert.ok(balance(overgrazed) < WOBBLE_BELOW, `overgrazed (${balance(overgrazed)})`);
  const drought = { ...balanced, lushness: 0.3, harmed: 10, blooms: 0, hungry: 2 };
  assert.ok(balance(drought) < WOBBLE_BELOW, `drought (${balance(drought)})`);
  const bare = { ...balanced, lushness: GRASS_FLOOR, flowers: 0, blooms: 0, bees: 0, rabbits: 0, hungry: 0 };
  assert.ok(balance(bare) < 0.1, `a bare, empty meadow (${balance(bare)})`);
  const fresh = { lushness: 0.5, flowers: 0, harmed: 0, blooms: 0, bees: 0, rabbits: 0, hungry: 0 };
  assert.ok(balance(fresh) > STEADY_ABOVE, `a fresh meadow with nothing in it yet is calm (${balance(fresh)})`);
  for (const reading of [balanced, overgrazed, drought, bare, fresh]) assert.ok(balance(reading) >= 0 && balance(reading) <= 1);
  // Each trouble alone pulls it down.
  assert.ok(balance({ ...balanced, lushness: 0.35 }) < balance(balanced));
  assert.ok(balance({ ...balanced, harmed: 6 }) < balance(balanced));
  assert.ok(balance({ ...balanced, blooms: 2 }) < balance(balanced), "too few blooms for the bees");
  assert.ok(balance({ ...balanced, rabbits: 10 }) < balance(balanced), "too little grass for the rabbits");
  assert.ok(balance({ ...balanced, hungry: 3 }) < balance(balanced));
});

test("4.1 health is smoothed: a noisy reading round a balanced meadow never reads as wobble, and barely moves the health", () => {
  let state = freshHealth(balanced);
  let random = 12345;
  const noise = (): number => {
    random = (random * 1103515245 + 12345) % 2 ** 31;
    return random / 2 ** 31 - 0.5;
  };
  let lowest = 1;
  let highest = 0;
  for (let tick = 0; tick < 10 * MINUTE; tick += 1) {
    // Noise far larger than a tick ever brings: grass flickering a fifth up and down, animals coming and going.
    const reading = { ...balanced, lushness: balanced.lushness + noise() * 0.4, blooms: balanced.blooms + Math.round(noise() * 6), hungry: noise() > 0.4 ? 2 : 0 };
    state = nextHealth(state, reading);
    assert.equal(state.wobbling, false, `tick ${tick} read as wobble (health ${state.health}, trend ${state.trend})`);
    lowest = Math.min(lowest, state.health);
    highest = Math.max(highest, state.health);
  }
  assert.ok(highest - lowest < 0.1, `the health barely moves (${lowest} to ${highest})`);
});

test("4.1 a lasting fall reads as wobble within seconds, and steadies again only once well recovered", () => {
  let state = freshHealth(balanced);
  for (let tick = 0; tick < MINUTE; tick += 1) state = nextHealth(state, balanced);
  let wobbledAt = -1;
  for (let tick = 0; tick < MINUTE; tick += 1) {
    state = nextHealth(state, overgrazed);
    if (state.wobbling && wobbledAt < 0) wobbledAt = tick;
  }
  assert.ok(wobbledAt > 2 * SECOND && wobbledAt < 20 * SECOND, `a moment's dip is not wobble, a lasting one is (${wobbledAt / SECOND} s)`);
  assert.ok(state.health < WOBBLE_BELOW);
  // On the way back up it stays wobbling until it is well over the line it fell through (hysteresis).
  let steadiedAt = -1;
  let healthThen = 0;
  for (let tick = 0; tick < 2 * MINUTE; tick += 1) {
    state = nextHealth(state, balanced);
    if (!state.wobbling && steadiedAt < 0) {
      steadiedAt = tick;
      healthThen = state.health;
    }
  }
  assert.ok(steadiedAt > 0, "it steadies once recovered");
  assert.ok(healthThen > STEADY_ABOVE && STEADY_ABOVE > WOBBLE_BELOW, `it steadies above ${STEADY_ABOVE}, not at ${WOBBLE_BELOW} (${healthThen})`);
  // The trend says which way it is going.
  let falling = freshHealth(balanced);
  for (let tick = 0; tick < 3 * SECOND; tick += 1) falling = nextHealth(falling, overgrazed);
  assert.ok(falling.trend < 0, "falling");
  let rising = freshHealth(overgrazed);
  for (let tick = 0; tick < 3 * SECOND; tick += 1) rising = nextHealth(rising, balanced);
  assert.ok(rising.trend > 0, "rising");
});

test("4.2 the meadow collapses only after it has been bare and empty of animals for a sustained time", () => {
  assert.ok(COLLAPSE_AFTER >= 240 && COLLAPSE_AFTER <= 360, `about five minutes (${COLLAPSE_AFTER})`);
  const bare: ForestReading = { lushness: COLLAPSE_LUSHNESS - 0.05, flowers: 0, harmed: 0, blooms: 0, bees: 0, rabbits: 0, hungry: 0 };
  let state = freshHealth(balanced);
  // Bare for a moment short of the time, then a rabbit hops in: no collapse, and the count starts again.
  for (let tick = 0; tick < COLLAPSE_AFTER * SECOND - 5; tick += 1) state = nextHealth(state, bare);
  assert.equal(state.collapsed, false);
  state = nextHealth(state, { ...bare, rabbits: 1 });
  for (let tick = 0; tick < COLLAPSE_AFTER * SECOND - 5; tick += 1) state = nextHealth(state, bare);
  assert.equal(state.collapsed, false, "an animal in the meadow restarts the count");
  // A meadow with a healthy plant in it, or grass over the line, is not bare.
  let planted = freshHealth(balanced);
  for (let tick = 0; tick < 3 * COLLAPSE_AFTER * SECOND; tick += 1) planted = nextHealth(planted, { ...bare, flowers: 1 });
  assert.equal(planted.collapsed, false, "a living plant holds it");
  let grassy = freshHealth(balanced);
  for (let tick = 0; tick < 3 * COLLAPSE_AFTER * SECOND; tick += 1) grassy = nextHealth(grassy, { ...bare, lushness: COLLAPSE_LUSHNESS + 0.05, hungry: 0 });
  assert.equal(grassy.collapsed, false, "grass over the line holds it");
  // Nor is one with any green ground in it, or with rain falling on it: both are her bringing it back.
  for (const tended of [{ green: true }, { raining: true }]) {
    let held = freshHealth(balanced);
    for (let tick = 0; tick < COLLAPSE_AFTER * SECOND - 5; tick += 1) held = nextHealth(held, bare);
    held = nextHealth(held, { ...bare, ...tended });
    for (let tick = 0; tick < COLLAPSE_AFTER * SECOND - 5; tick += 1) held = nextHealth(held, bare);
    assert.equal(held.collapsed, false, `${Object.keys(tended)[0]} starts the wait again`);
  }
  // Only wilting plants left, all of them harmed, is bare.
  let wilting = freshHealth(balanced);
  for (let tick = 0; tick <= COLLAPSE_AFTER * SECOND; tick += 1) wilting = nextHealth(wilting, { ...bare, flowers: 3, harmed: 3 });
  assert.equal(wilting.collapsed, true, "a meadow with only wilting plants left is bare");
  // Held the whole time, it collapses, and dusk falls gently over a few seconds, not at once.
  for (let tick = 0; tick < 6; tick += 1) state = nextHealth(state, bare);
  assert.equal(state.collapsed, true);
  assert.ok(state.dusk < 0.2, `dusk only begins (${state.dusk})`);
  for (let tick = 0; tick < 10 * SECOND; tick += 1) state = nextHealth(state, bare);
  assert.equal(state.dusk, 1, "and has fallen a few seconds later");
  // Once collapsed it stays so until she starts over, whatever comes.
  for (let tick = 0; tick < MINUTE; tick += 1) state = nextHealth(state, balanced);
  assert.equal(state.collapsed, true);
});

test("4.2 the health a fresh forest starts from reads calm, and the game's forest health folds a reading each tick", () => {
  const meadow = createMeadow({ seed: 7, landWater: false });
  meadow.switchTo("clear");
  const health = createForestHealth();
  health.read(meadow, none, none);
  assert.equal(health.wobbling, false);
  assert.equal(health.collapsed, false);
  assert.ok(health.health > STEADY_ABOVE, `a fresh meadow is calm (${health.health})`);
  assert.ok(health.reading!.lushness > COLLAPSE_LUSHNESS + 0.1, "and read as nowhere near bare (the dirt it opens with is no trouble)");
  // A drought: the glade dries to cracked ground and its grass dies back to its floor.
  meadow.water.fill(0);
  meadow.restWater.fill(0);
  let wobbledAt = -1;
  let collapsedAt = -1;
  for (let tick = 0; tick < 5 * MINUTE + COLLAPSE_AFTER * SECOND; tick += 1) {
    meadow.tick();
    health.read(meadow, none, none);
    if (health.wobbling && wobbledAt < 0) wobbledAt = tick;
    if (health.collapsed && collapsedAt < 0) collapsedAt = tick;
  }
  assert.ok(wobbledAt > 0 && collapsedAt > wobbledAt + 10 * SECOND, `it wobbles (${wobbledAt / SECOND} s) well before it collapses (${collapsedAt / SECOND} s)`);
  health.reset();
  assert.equal(health.collapsed, false);
  assert.equal(health.dusk, 0);
  health.read(createMeadow({ seed: 8 }), none, none);
  assert.equal(health.wobbling, false, "a fresh start reads calm at once, not climbing out of the last one");
});

test("ADR-0038 D3 a forest opening mostly dirt is no trouble: left alone it never wobbles or collapses; green lost from its best reads as a fall", () => {
  // A forest whose glade opens drier and barer than most.
  const meadow = createMeadow({ seed: 11 });
  const health = createForestHealth();
  for (let tick = 0; tick < 3 * MINUTE; tick += 1) {
    meadow.tick();
    health.read(meadow, none, none);
    assert.equal(health.wobbling, false, `the dirt it opens with is no trouble (${health.health})`);
  }
  assert.equal(health.collapsed, false);
  // She greens the glade lush; then it is all grazed bare again.
  const { min, max } = meadow.glade;
  for (let y = min + 1; y < max; y += 2.5) for (let x = min + 1; x < max; x += 2.5) meadow.green(x, y);
  for (let tick = 0; tick < 10 * SECOND; tick += 1) meadow.tick(), health.read(meadow, none, none);
  for (let y = min; y < max; y += 1) for (let x = min; x < max; x += 1) meadow.graze(x + 0.5, y + 0.5, 1);
  health.read(meadow, none, none);
  assert.ok(health.reading!.lushness < 0.2, `read as it is once it has been lush (${health.reading!.lushness.toFixed(2)})`);
  for (let tick = 0; tick < 20 * SECOND; tick += 1) {
    for (let y = min; y < max; y += 1) for (let x = min; x < max; x += 1) meadow.graze(x + 0.5, y + 0.5, 1);
    health.read(meadow, none, none);
  }
  assert.equal(health.wobbling, true, "grazed bare from lush, it wobbles");
});
