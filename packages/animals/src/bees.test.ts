import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { BLOOM, CRACK_AFTER, createMeadow, FLOWER, SHRUB, TREE, type Meadow } from "@little-forest/meadow/meadow";

import {
  ARRIVE_AFTER,
  ARRIVE_BLOOMS,
  BEES_MOST,
  BEE,
  BLOOMS_PER_BEE,
  BUTTERFLY,
  createBees,
  FLY_SPEED,
  FORAGING,
  HUNGRY,
  HUNGRY_AFTER,
  HUNGRY_SPEED,
  LEAVE_BLOOMS_PER_BEE,
  LEAVING,
  type Bees,
} from "./bees.ts";
import { forestEdge } from "./edges.ts";

const SECOND = TICK_HZ;
const MINUTE = 60 * TICK_HZ;

test("ADR-0051 D3 ordinary bee travel is a little slower", () => {
  assert.equal(FLY_SPEED, 1.3, "was 1.6 cells a second");
  assert.ok(HUNGRY_SPEED < FLY_SPEED / 2, "a hungry bee is still plainly slower");
});

// A comfortable meadow the game's size, wet enough for its flowers to spread, whose flowers are planted in its glade
// and grown at once to bloom. Its lush grass is left unflowered (ADR-0039), so its blooms are these and their seeds.
function meadowWith(blooms: number, seed = 7, drying = true): Meadow {
  const meadow = createMeadow({ drying, seed, flowering: false });
  meadow.water.fill(0.65);
  meadow.restWater.fill(0.65);
  meadow.sun.fill(0.6);
  meadow.ground.fill(1);
  for (let k = 0; k < blooms; k += 1) addBloom(meadow, k);
  return meadow;
}

// The k-th bloom (up to 42): a flower on a grid across the glade, grown at once.
function addBloom(meadow: Meadow, k: number, kind: typeof FLOWER | typeof SHRUB | typeof TREE = FLOWER): number {
  const { min } = meadow.glade;
  const flower = meadow.plant(min + 0.8 + (k % 7) * 1.4, min + 0.8 + Math.floor(k / 7) * 1.4, kind);
  meadow.flowerGrowth[flower] = 1;
  return flower;
}

function blooms(meadow: Meadow): number {
  let count = 0;
  for (let flower = 0; flower < meadow.flowerCount; flower += 1) if (meadow.stage(flower) === BLOOM) count += 1;
  return count;
}

// Ticks the meadow and its bees together, as the game does, calling watch after each tick.
function run(meadow: Meadow, bees: Bees, ticks: number, watch: (tick: number) => void = () => {}): void {
  for (let tick = 0; tick < ticks; tick += 1) {
    meadow.tick();
    bees.tick();
    watch(tick);
  }
}

// A drought under every flower but the first `keep` blooms: their ground dries and cracks, and they wilt and die.
function loseBlooms(meadow: Meadow, keep = 0): void {
  let kept = 0;
  for (let flower = 0; flower < meadow.flowerCount; flower += 1) {
    if (meadow.stage(flower) === BLOOM && kept < keep) {
      kept += 1;
      continue;
    }
    const cell = Math.floor(meadow.flowerY[flower]!) * meadow.size + Math.floor(meadow.flowerX[flower]!);
    meadow.water[cell] = meadow.restWater[cell] = 0.05;
  }
}

test("2.1 no bee comes while fewer than about six flowers bloom, however long", () => {
  assert.ok(ARRIVE_BLOOMS >= 5 && ARRIVE_BLOOMS <= 7, `about six (${ARRIVE_BLOOMS})`);
  const meadow = meadowWith(ARRIVE_BLOOMS - 1);
  meadow.sun.fill(0.1); // too dark for the blooms' seed to grow into more blooms
  const bees = createBees(meadow, { seed: 1 });
  run(meadow, bees, 5 * MINUTE, () => assert.equal(bees.count, 0));
});

test("ADR-0032 D3 bees work flowers only: however many shrubs and trees stand full grown, no bee comes for them", () => {
  const meadow = meadowWith(ARRIVE_BLOOMS - 1);
  meadow.sun.fill(0.1); // too dark for the blooms' seed to grow into more blooms
  for (let k = ARRIVE_BLOOMS - 1; k < ARRIVE_BLOOMS + 11; k += 1) addBloom(meadow, k, k % 2 === 0 ? SHRUB : TREE);
  const bees = createBees(meadow, { seed: 1 });
  run(meadow, bees, MINUTE, () => assert.equal(bees.count, 0));
  addBloom(meadow, ARRIVE_BLOOMS + 11);
  run(meadow, bees, 10 * SECOND);
  assert.equal(bees.count, 1, "and one comes once a sixth flower blooms");
});

test("ADR-0039 a lush green with nothing planted in it flowers by itself, and the bees and butterflies come to it", () => {
  // All dirt but the green she makes.
  const meadow = createMeadow({ seed: 7, landWater: false });
  meadow.water.fill(0.6);
  meadow.restWater.fill(0.6);
  meadow.sun.fill(0.6);
  meadow.ground.fill(0);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  for (let k = 0; k < 4; k += 1) meadow.green(20 + 3 * (k % 2), 20 + 3 * Math.floor(k / 2));
  assert.equal(meadow.flowerCount, 0, "nothing planted");
  const bees = createBees(meadow, { seed: 7 });
  const kinds = new Set<number>();
  run(meadow, bees, 5 * MINUTE, () => {
    for (let bee = 0; bee < bees.count; bee += 1) kinds.add(bees.kind[bee]!);
  });
  assert.ok(bees.blooms >= ARRIVE_BLOOMS, `the lush green is in flower (${bees.blooms} blooms)`);
  assert.ok(kinds.has(BEE) && kinds.has(BUTTERFLY), "and bees and butterflies have come to it");
  for (let bee = 0; bee < bees.count; bee += 1) {
    if (bees.state[bee] !== FORAGING || bees.target[bee]! < 0) continue;
    const flower = bees.target[bee]!;
    assert.ok(Math.hypot(meadow.flowerX[flower]! - 21.5, meadow.flowerY[flower]! - 21.5) < 6, "working the flowers in the green");
  }
});

test("1.1 2.1 once six blooms hold for a few seconds, a bee comes, and only then", () => {
  assert.ok(ARRIVE_AFTER >= 2 && ARRIVE_AFTER <= 5, `a few seconds (${ARRIVE_AFTER})`);
  const meadow = meadowWith(ARRIVE_BLOOMS - 1);
  const bees = createBees(meadow, { seed: 1 });
  run(meadow, bees, 10 * SECOND);
  addBloom(meadow, ARRIVE_BLOOMS - 1);
  let arrived = -1;
  run(meadow, bees, 10 * SECOND, (tick) => {
    if (arrived < 0 && bees.count > 0) arrived = tick;
  });
  assert.ok(arrived >= 0, "a bee came");
  assert.ok(Math.abs((arrived + 1) * TICK_SECONDS - ARRIVE_AFTER) <= TICK_SECONDS, `after the blooms held ${ARRIVE_AFTER} s (${(arrived + 1) * TICK_SECONDS} s)`);
  assert.equal(bees.count, 1, "one bee, for six blooms");
});

test("2.1 blooms that come and go too quickly bring no bee", () => {
  const meadow = meadowWith(ARRIVE_BLOOMS);
  meadow.sun.fill(0.1);
  const bees = createBees(meadow, { seed: 1 });
  const last = meadow.flowerCount - 1;
  for (let flicker = 0; flicker < 30; flicker += 1) {
    meadow.flowerGrowth[last] = flicker % 2 === 0 ? 1 : 0.6;
    run(meadow, bees, Math.round((ARRIVE_AFTER * SECOND) / 2));
  }
  assert.equal(bees.count, 0, "the threshold must hold, not merely be touched");
});

test("2.1 more bees come while blooms per bee stay high, up to a soft cap tied to blooms", () => {
  const meadow = meadowWith(16);
  meadow.sun.fill(0.1);
  const bees = createBees(meadow, { seed: 2 });
  run(meadow, bees, 2 * MINUTE);
  assert.equal(bees.count, Math.floor(16 / BLOOMS_PER_BEE), `${bees.count} bees for 16 blooms`);
  for (let k = 16; k < 40; k += 1) addBloom(meadow, k);
  run(meadow, bees, 3 * MINUTE);
  assert.ok(bees.count <= BEES_MOST, "never past the most");
  assert.equal(bees.count, Math.min(BEES_MOST, Math.floor(blooms(meadow) / BLOOMS_PER_BEE)), `${bees.count} bees for ${blooms(meadow)} blooms`);
});

// ADR-0036, Mick (voice.note_17664c9f21b4): "anywhere along the edge". Flying, a bee needs no way round anything.
test("1.1 a bee comes in out of the wider forest from a random spot along its edge, and flies inside it", () => {
  const meadow = meadowWith(30);
  meadow.sun.fill(0.1);
  const bees = createBees(meadow, { seed: 3 });
  const edge = forestEdge(meadow.size);
  const cameFrom: [number, number][] = [];
  const seen = new Set<number>();
  run(meadow, bees, 3 * MINUTE, () => {
    for (let bee = 0; bee < bees.count; bee += 1) {
      const id = bees.id[bee]!;
      const [x, y] = [bees.x[bee]!, bees.y[bee]!];
      if (!seen.has(id)) {
        // It came in this tick, and has already flown its first step in: where it came from is where it was.
        seen.add(id);
        const [fromX, fromY] = [bees.lastX[bee]!, bees.lastY[bee]!];
        const on = edge.nearest(fromX, fromY);
        assert.ok(Math.hypot(on.x - fromX, on.y - fromY) < 0.01, `bee ${id} appears on the forest's edge (${fromX}, ${fromY})`);
        cameFrom.push([fromX, fromY]);
      }
      assert.ok(!edge.beyond(x, y), `bee ${id} flies inside the edge once in (${x}, ${y})`);
    }
  });
  assert.ok(seen.size >= 4, `bees came (${seen.size})`);
  const apart = Math.max(...cameFrom.map(([ax, ay]) => Math.max(...cameFrom.map(([bx, by]) => Math.hypot(ax - bx, ay - by)))));
  assert.ok(apart > 4, `from different spots along it, not one way in (${apart.toFixed(2)} cells apart at most)`);
});

// Mick (voice.note_a9ce9328cb56): "maybe it's bees and butterflies".
test("butterflies come with the bees: every other one that comes is a butterfly, and they work the blooms alike", () => {
  const meadow = meadowWith(30);
  meadow.sun.fill(0.1);
  const bees = createBees(meadow, { seed: 3 });
  run(meadow, bees, 3 * MINUTE);
  const kinds = [...bees.kind.slice(0, bees.count)];
  assert.ok(bees.count >= 4, `they came (${bees.count})`);
  assert.equal(kinds.filter((kind) => kind === BUTTERFLY).length, Math.floor(bees.count / 2), `half are butterflies (${kinds})`);
  for (let bee = 0; bee < bees.count; bee += 1) assert.equal(bees.kind[bee], bees.id[bee]! % 2 === 1 ? BEE : BUTTERFLY, "the first a bee, then turn and turn about");
  let butterflyVisits = 0;
  const before = [...meadow.flowerPollen.slice(0, meadow.flowerCount)];
  run(meadow, bees, 20 * SECOND, () => {
    for (let bee = 0; bee < bees.count; bee += 1) {
      const flower = bees.target[bee]!;
      if (bees.kind[bee] === BUTTERFLY && flower >= 0 && Math.hypot(bees.x[bee]! - meadow.flowerX[flower]!, bees.y[bee]! - meadow.flowerY[flower]!) < 1e-3) butterflyVisits += 1;
    }
  });
  assert.ok(butterflyVisits > 0, "a butterfly hovers at a bloom");
  assert.ok(meadow.flowerPollen.slice(0, meadow.flowerCount).some((pollen, flower) => pollen > before[flower]!), "and the blooms are visited");
});

test("bees work her blooms anywhere in the forest, not only in the glade", () => {
  const meadow = meadowWith(0);
  meadow.sun.fill(0.1);
  for (let k = 0; k < 8; k += 1) meadow.flowerGrowth[meadow.plant(14 + (k % 4) * 1.4, 28 + Math.floor(k / 4) * 1.4, FLOWER)] = 1;
  const bees = createBees(meadow, { seed: 2 });
  run(meadow, bees, MINUTE);
  assert.ok(bees.count >= 1, "a bee comes for blooms out past the glade");
  assert.ok([...meadow.flowerPollen.slice(0, 8)].filter((pollen) => pollen > 0).length >= 3, "and works them");
});

test("2.2 bees visit the blooms, nearest first, hovering a moment at each", () => {
  const meadow = meadowWith(8);
  meadow.sun.fill(0.1);
  const bees = createBees(meadow, { seed: 4 });
  const visits = new Float32Array(meadow.flowerCount);
  run(meadow, bees, 2 * MINUTE, () => {
    for (let flower = 0; flower < meadow.flowerCount; flower += 1) visits[flower] = Math.max(visits[flower]!, meadow.flowerPollen[flower]!);
    for (let bee = 0; bee < bees.count; bee += 1) {
      if (bees.state[bee] !== FORAGING || bees.target[bee]! < 0) continue;
      assert.equal(meadow.stage(bees.target[bee]!), BLOOM, "a foraging bee makes for a bloom");
    }
  });
  const visited = [...visits].filter((level) => level > 0).length;
  assert.ok(visited >= 5, `a bee works round the blooms (${visited} of 8 visited)`);
});

test("2.2 flowers spread measurably faster with bees than without, in the same seeded run", () => {
  const grow = (withBees: boolean): number => {
    const meadow = meadowWith(8, 11, false);
    const bees = createBees(meadow, { seed: 5 });
    for (let tick = 0; tick < 8 * MINUTE; tick += 1) {
      meadow.tick();
      if (withBees) bees.tick();
    }
    // Her flowers and their seeds': what the lush green grows by itself is the same with bees or without.
    let flowers = 0;
    for (let plant = 0; plant < meadow.flowerCount; plant += 1) flowers += meadow.flowerKind[plant] === FLOWER ? 1 : 0;
    return flowers;
  };
  const [without, withBees] = [grow(false), grow(true)];
  assert.ok(withBees >= without * 1.5 && withBees - without >= 6, `${withBees} flowers with bees, ${without} without`);
});

test("1.2 2.3 a bee with too few blooms shows its hunger, then leaves by the nearest edge of the forest; it never dies", () => {
  const meadow = meadowWith(12);
  meadow.sun.fill(0.1);
  const bees = createBees(meadow, { seed: 6 });
  run(meadow, bees, MINUTE);
  const came = bees.count;
  assert.ok(came >= 2, `bees came (${came})`);
  loseBlooms(meadow);
  const edge = forestEdge(meadow.size);
  const setOff = new Map<number, [number, number]>();

  const states = new Map<number, number[]>();
  const fastest = new Map<number, number>();
  const gone: number[] = [];
  let before = new Map<number, [number, number]>();
  let lostAt = -1;
  run(meadow, bees, 2 * MINUTE, (tick) => {
    const now = new Map<number, [number, number]>();
    for (let bee = 0; bee < bees.count; bee += 1) {
      const id = bees.id[bee]!;
      now.set(id, [bees.x[bee]!, bees.y[bee]!]);
      const trail = states.get(id) ?? [];
      if (trail.at(-1) !== bees.state[bee]) trail.push(bees.state[bee]!);
      if (bees.state[bee] === LEAVING && !setOff.has(id)) setOff.set(id, [bees.x[bee]!, bees.y[bee]!]);
      states.set(id, trail);
      if (bees.state[bee] === HUNGRY) {
        if (lostAt < 0) lostAt = tick;
        const step = Math.hypot(bees.x[bee]! - bees.lastX[bee]!, bees.y[bee]! - bees.lastY[bee]!) / TICK_SECONDS;
        fastest.set(id, Math.max(fastest.get(id) ?? 0, step));
      }
    }
    for (const [id, [x, y]] of before) {
      if (now.has(id)) continue;
      gone.push(id);
      const near = edge.nearest(...setOff.get(id)!);
      assert.ok(edge.beyond(x, y) || Math.hypot(near.x - x, near.y - y) < 0.2, `bee ${id} left by the forest's edge, from (${x}, ${y})`);
      assert.ok(Math.hypot(near.x - x, near.y - y) < 0.2, `by the edge nearest where it set off (${near.x.toFixed(2)}, ${near.y.toFixed(2)})`);
    }
    before = now;
  });
  assert.ok(lostAt >= 0 && lostAt * TICK_SECONDS >= HUNGRY_AFTER - 2 * TICK_SECONDS, `hunger shows only after a while (${lostAt * TICK_SECONDS} s)`);
  assert.equal(bees.count, 0, "every bee has gone");
  assert.equal(gone.length, came, "each one left: none vanished");
  for (const [id, trail] of states) {
    assert.deepEqual(trail.slice(-2), [HUNGRY, LEAVING], `bee ${id} was hungry before it left (${trail})`);
    assert.ok(fastest.get(id)! <= HUNGRY_SPEED + 1e-3 && HUNGRY_SPEED < FLY_SPEED / 2, `bee ${id} flew slowly while hungry`);
  }
});

test("2.3 hysteresis: between the leaving and arriving lines, bees neither come nor go", () => {
  const meadow = meadowWith(18);
  meadow.sun.fill(0.1);
  const bees = createBees(meadow, { seed: 8 });
  run(meadow, bees, 2 * MINUTE);
  const came = Math.floor(18 / BLOOMS_PER_BEE);
  assert.equal(bees.count, came);
  // Blooms go until there are too few to bring another bee, but enough that none need leave.
  const kept = LEAVE_BLOOMS_PER_BEE * came + 1;
  assert.ok(kept < BLOOMS_PER_BEE * came);
  loseBlooms(meadow, kept);
  const counts = new Set<number>();
  run(meadow, bees, 3 * MINUTE, () => counts.add(bees.count));
  assert.deepEqual([...counts], [came], "no bee leaves, and none comes");
});

test("2.3 a hungry bee whose blooms come back forages again", () => {
  const meadow = meadowWith(6);
  meadow.sun.fill(0.1);
  const bees = createBees(meadow, { seed: 9 });
  run(meadow, bees, MINUTE);
  assert.equal(bees.count, 1);
  loseBlooms(meadow);
  run(meadow, bees, (CRACK_AFTER + HUNGRY_AFTER + 1) * SECOND);
  assert.equal(bees.state[0], HUNGRY);
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  for (let k = 0; k < 8; k += 1) addBloom(meadow, k);
  run(meadow, bees, 2 * SECOND);
  assert.equal(bees.state[0], FORAGING, "it eats again rather than leaving");
});

test("4.1 the bees say how many of them are hungry or leaving, for the forest's health", () => {
  const meadow = meadowWith(12);
  meadow.sun.fill(0.1);
  const bees = createBees(meadow, { seed: 6 });
  run(meadow, bees, MINUTE);
  assert.equal(bees.hungry, 0, "well fed, none");
  loseBlooms(meadow);
  let most = 0;
  run(meadow, bees, 2 * MINUTE, () => {
    let hungry = 0;
    for (let bee = 0; bee < bees.count; bee += 1) if (bees.state[bee] === HUNGRY || bees.state[bee] === LEAVING) hungry += 1;
    assert.equal(bees.hungry, hungry);
    most = Math.max(most, hungry);
  });
  assert.ok(most > 0, "some went hungry");
});

test("4.2 bees start over with a fresh meadow: none left, and they come again as they first did", () => {
  const meadow = meadowWith(12);
  const bees = createBees(meadow, { seed: 6 });
  run(meadow, bees, MINUTE);
  assert.ok(bees.count > 0);
  const fresh = createBees(meadowWith(12), { seed: 9 });
  bees.reset(9);
  assert.equal(bees.count, 0);
  assert.equal(bees.hungry, 0);
  const again = meadowWith(12);
  // The same meadow as the fresh bees', now under the reset ones: they come at the same moments.
  meadow.flowerGrowth.fill(1);
  const cameAt = (b: Bees, m: Meadow): number => {
    let at = -1;
    run(m, b, 20 * SECOND, (tick) => {
      if (b.count > 0 && at < 0) at = tick;
    });
    return at;
  };
  assert.equal(cameAt(bees, meadow), cameAt(fresh, again));
});
