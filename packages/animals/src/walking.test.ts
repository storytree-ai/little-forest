import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { createMeadow, FLOWER, FOREST_SIZE, type Meadow } from "@little-forest/meadow/meadow";

import { createBees, FORAGING } from "./bees.ts";
import { EDGE_ACROSS, EDGE_DOWN, forestEdge } from "./edges.ts";
import { ARRIVING, createRabbits, LEAVING, RESTING, SLEEPING, type Rabbits } from "./rabbits.ts";

// The animals round where she is, wherever she walks on the bigger map (ADR-0040 D5), no longer round one fixed glade.

const MIDDLE = FOREST_SIZE / 2;

function walk(meadow: Meadow, x: number, y: number): void {
  const { x: fromX, y: fromY } = meadow.focus;
  const steps = Math.ceil(Math.hypot(x - fromX, y - fromY));
  for (let step = 1; step <= steps; step += 1) meadow.follow(fromX + ((x - fromX) * step) / steps, fromY + ((y - fromY) * step) / steps);
}

function run(meadow: Meadow, animals: { tick(): void }, seconds: number, watch: () => void = () => {}): void {
  for (let tick = 0; tick < seconds * TICK_HZ; tick += 1) {
    meadow.tick();
    animals.tick();
    watch();
  }
}

// She greens all round (x, y), `rows` rows of three.
function greenRound(meadow: Meadow, x: number, y: number, rows = 3): void {
  for (let j = 0; j < rows; j += 1) for (let i = 0; i < 3; i += 1) meadow.green(x - 3 + i * 3, y - 3 + j * 3);
}

const away = (rabbits: Rabbits, k: number, x: number, y: number): number => Math.hypot(rabbits.x[k]! - x, rabbits.y[k]! - y);

test("ADR-0040 D5 the edge the animals come in by goes with her, just past what she sees from where she is", () => {
  const edge = forestEdge(FOREST_SIZE);
  edge.centreOn(80, 150);
  for (let t = 0; t < 1; t += 0.01) {
    const { x, y } = edge.along(t);
    const [u, v] = [(x - 80 - (y - 150)) * Math.SQRT1_2, (x - 80 + (y - 150)) * Math.SQRT1_2];
    assert.ok(Math.abs(Math.abs(u) - EDGE_ACROSS) < 1e-6 || Math.abs(Math.abs(v) - EDGE_DOWN) < 1e-6);
  }
  assert.ok(!edge.beyond(80, 150) && edge.beyond(MIDDLE, MIDDLE));
  assert.ok(edge.reach.min <= 80 - 15 || edge.reach.max >= 150 + 15);
});

test("ADR-0040 D5 far from where she started, a rabbit comes to the green she makes there, in from the edge of what she sees, and lives there", () => {
  const meadow = createMeadow({ seed: 3, size: FOREST_SIZE });
  const rabbits = createRabbits(meadow, { seed: 3 });
  const [x, y] = [MIDDLE + 60, MIDDLE - 40];
  walk(meadow, x, y);
  run(meadow, rabbits, 20);
  assert.equal(rabbits.count, 0, "none till she greens");
  greenRound(meadow, x, y);
  let came: number | undefined;
  run(meadow, rabbits, 60, () => {
    if (came === undefined && rabbits.count > 0) came = away(rabbits, 0, x, y);
  });
  assert.ok(came !== undefined && came > 9 && came < 17, `it comes from the edge of her screen there (${came?.toFixed(1)} cells off)`);
  assert.ok(away(rabbits, 0, x, y) < 8, "and grazes where she greened");
  assert.notEqual(rabbits.state[0], ARRIVING);
});

test("ADR-0040 D5 walking away leaves her rabbits where they live: they keep still while she is far, and live on when she comes back", () => {
  const meadow = createMeadow({ seed: 3, size: FOREST_SIZE });
  const rabbits = createRabbits(meadow, { seed: 3 });
  greenRound(meadow, MIDDLE, MIDDLE);
  run(meadow, rabbits, 40);
  assert.equal(rabbits.count, 1);
  const id = rabbits.id[0];
  walk(meadow, MIDDLE + 70, MIDDLE);
  assert.equal(rabbits.near, 1, "as last counted");
  run(meadow, rabbits, 1);
  const [x, y, state, thirst] = [rabbits.x[0], rabbits.y[0], rabbits.state[0], rabbits.thirst[0]];
  run(meadow, rabbits, 120);
  assert.deepEqual([rabbits.count, rabbits.id[0], rabbits.x[0], rabbits.y[0], rabbits.state[0], rabbits.thirst[0]], [1, id, x, y, state, thirst], "still there, still as it was");
  assert.equal(rabbits.near, 0);
  assert.equal(rabbits.hungry, 0, "and no trouble to where she is");
  walk(meadow, MIDDLE, MIDDLE);
  const moved = { x, y };
  let went = 0;
  run(meadow, rabbits, 60, () => (went = Math.max(went, away(rabbits, 0, moved.x!, moved.y!))));
  assert.equal(rabbits.id[0], id);
  assert.ok(went > 0.5, "it hops about again");
});

test("ADR-0040 D5 stepping round her rabbit's green brings no horde: green beside it wants as much as ever for a second, but far off a first comes again", () => {
  const meadow = createMeadow({ seed: 3, size: FOREST_SIZE });
  const rabbits = createRabbits(meadow, { seed: 3 });
  greenRound(meadow, MIDDLE, MIDDLE, 1);
  run(meadow, rabbits, 30);
  assert.equal(rabbits.count, 1);
  walk(meadow, MIDDLE + 9, MIDDLE);
  meadow.green(MIDDLE + 9, MIDDLE);
  meadow.green(MIDDLE + 9, MIDDLE + 3);
  run(meadow, rabbits, 30);
  assert.equal(rabbits.count, 1, "five greenings, a step to the side: no second yet");
  walk(meadow, MIDDLE + 70, MIDDLE);
  greenRound(meadow, MIDDLE + 70, MIDDLE);
  run(meadow, rabbits, 40);
  assert.equal(rabbits.count, 2, "one lives in each place");
  assert.equal(rabbits.near, 1);
});

test("ADR-0040 D5 rabbits far apart dig their burrows each where it lives, and go home to their own", () => {
  const meadow = createMeadow({ seed: 3, size: FOREST_SIZE });
  const rabbits = createRabbits(meadow, { seed: 3 });
  const spots = [[MIDDLE, MIDDLE], [MIDDLE + 60, MIDDLE + 40]] as const;
  for (const [x, y] of spots) {
    walk(meadow, x, y);
    for (let time = 0; time < 40 && !(meadow.burrows.some((b) => Math.hypot(b.x - x, b.y - y) < 9)); time += 1) {
      greenRound(meadow, x, y);
      if (meadow.pools.filter((pool) => Math.hypot(pool.points[0]! - x, pool.points[1]! - y) < 12).length < 6) meadow.rain(x - 2, y - 6);
      if (time === 0) for (let tap = 0; tap < 3; tap += 1) meadow.lower(x - 2, y - 6);
      run(meadow, rabbits, 10);
    }
    assert.ok(meadow.burrows.some((b) => Math.hypot(b.x - x, b.y - y) < 9), `a burrow by (${x}, ${y})`);
    run(meadow, rabbits, 5);
  }
  const [last] = spots.slice(-1);
  let slept = 0;
  run(meadow, rabbits, 150, () => {
    for (let k = 0; k < rabbits.count; k += 1) {
      if (rabbits.state[k] !== RESTING && rabbits.state[k] !== SLEEPING) continue;
      const burrow = meadow.burrows[rabbits.home[k]!];
      if (away(rabbits, k, ...last!) < 20 && burrow !== undefined) {
        slept += 1;
        assert.ok(away(rabbits, k, burrow.x, burrow.y) < 20, "its home is near it");
      }
    }
  });
  assert.ok(slept > 0);
});

test("ADR-0040 D5 a rabbit on its way out goes by the edge as it is now, never vanishing in her sight as she walks along with it", () => {
  const meadow = createMeadow({ seed: 3, size: FOREST_SIZE });
  const rabbits = createRabbits(meadow, { seed: 3 });
  const edge = forestEdge(FOREST_SIZE);
  greenRound(meadow, MIDDLE, MIDDLE);
  run(meadow, rabbits, 40);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = Math.min(meadow.grass[cell]!, 0.08), (meadow.ground[cell] = 0);
  let last: { x: number; y: number } | undefined;
  let left = false;
  run(meadow, rabbits, 90, () => {
    if (rabbits.count === 0) return;
    last = { x: rabbits.x[0]!, y: rabbits.y[0]! };
    left ||= rabbits.state[0] === LEAVING;
    // She walks after it for a while.
    if (rabbits.state[0] === LEAVING && Math.hypot(meadow.focus.x - MIDDLE, meadow.focus.y - MIDDLE) < 12) {
      meadow.follow(meadow.focus.x + (last.x - meadow.focus.x) * 0.1, meadow.focus.y + (last.y - meadow.focus.y) * 0.1);
    }
  });
  assert.ok(left && rabbits.count === 0, "it has left");
  edge.centreOn(meadow.focus.x, meadow.focus.y);
  const off = Math.min(EDGE_ACROSS - Math.abs((last!.x - meadow.focus.x - last!.y + meadow.focus.y) * Math.SQRT1_2), EDGE_DOWN - Math.abs((last!.x - meadow.focus.x + last!.y - meadow.focus.y) * Math.SQRT1_2));
  assert.ok(off < 0.5, `from the edge of her sight (${off.toFixed(2)} cells inside it)`);
});

test("ADR-0040 D5 bees come to the blooms round where she is; those she leaves behind are gone from sight, and come again with her", () => {
  const meadow = createMeadow({ seed: 3, size: FOREST_SIZE, growing: false, flowering: false });
  const bees = createBees(meadow, { seed: 3 });
  const bed = (x: number, y: number): void => {
    greenRound(meadow, x, y);
    for (let k = 0; k < 12; k += 1) meadow.flowerGrowth[meadow.plant(x - 3 + (k % 4) * 2, y - 2 + Math.floor(k / 4) * 2, FLOWER)] = 1;
  };
  bed(MIDDLE, MIDDLE);
  run(meadow, bees, 40);
  assert.ok(bees.count >= 2);
  walk(meadow, MIDDLE + 70, MIDDLE);
  run(meadow, bees, 5);
  assert.equal(bees.count, 0, "none here");
  bed(MIDDLE + 70, MIDDLE);
  run(meadow, bees, 40);
  assert.ok(bees.count >= 2);
  for (let bee = 0; bee < bees.count; bee += 1) assert.ok(Math.hypot(bees.x[bee]! - MIDDLE - 70, bees.y[bee]! - MIDDLE) < 16);
  assert.ok(Array.from({ length: bees.count }, (_, bee) => bees.state[bee]).includes(FORAGING));
  walk(meadow, MIDDLE, MIDDLE);
  run(meadow, bees, 40);
  assert.ok(bees.count >= 2, "and they come again where she comes back to");
});
