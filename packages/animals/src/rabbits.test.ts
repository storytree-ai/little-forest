import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { createMeadow, FLOWER, GRASS_FLOOR, type Meadow } from "@little-forest/meadow/meadow";

import { forestEdge } from "./edges.ts";
import {
  ARRIVE_AFTER,
  ARRIVE_LUSHNESS,
  BURROWS_MOST,
  createRabbits,
  DIGGING,
  DRINK_SECONDS,
  DRINKING,
  GRAZE_REACH,
  GRAZING,
  HAPPY_AFTER,
  HOP_SPEED,
  HUNGRY,
  HUNGRY_AFTER,
  HUNGRY_SPEED,
  LEAVE_LUSHNESS,
  LEAVE_SPEED,
  LEAVING,
  lushness,
  NEAR_SIDE,
  PLANTED_TO_ATTRACT,
  RABBITS_MOST,
  RESTING,
  THIRSTY,
  THIRSTY_AFTER,
  THIRSTY_SECONDS,
  WELL_FED_LUSHNESS,
  type Rabbits,
} from "./rabbits.ts";

const SECOND = TICK_HZ;
const MINUTE = 60 * TICK_HZ;

// A comfortable meadow the game's size, its ground all green and its grass grown lush: by default she has planted
// enough flowers in its glade to draw rabbits, and made a pond in its far corner for them to drink at.
function lushMeadow(seed = 7, { planted = PLANTED_TO_ATTRACT, pond = true }: { planted?: number; pond?: boolean } = {}): Meadow {
  const meadow = createMeadow({ seed });
  meadow.ground.fill(1);
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  const { min, max } = meadow.glade;
  for (let k = 0; k < planted; k += 1) meadow.plant(min + 1.5 + (k % 4) * 2.2, max - 2.5 - Math.floor(k / 4) * 1.8, FLOWER);
  if (pond) meadow.makeWater(min + 2, min + 2);
  return meadow;
}

// Where each rabbit was when it was last seen, by its id; and calls gone with each one that has left since.
function watchLeaving(rabbits: Rabbits): (gone: (id: number, x: number, y: number) => void) => void {
  let before = new Map<number, [number, number]>();
  return (gone) => {
    const now = new Map<number, [number, number]>();
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) now.set(rabbits.id[rabbit]!, [rabbits.x[rabbit]!, rabbits.y[rabbit]!]);
    for (const [id, [x, y]] of before) if (!now.has(id)) gone(id, x, y);
    before = now;
  };
}

// Ticks the meadow and its rabbits together, as the game does, calling watch after each tick. With hold, the glade's
// grass is held at that level every tick, whatever the rabbits eat.
function run(meadow: Meadow, rabbits: Rabbits, ticks: number, watch: (tick: number) => void = () => {}, hold?: number): void {
  for (let tick = 0; tick < ticks; tick += 1) {
    meadow.tick();
    if (hold !== undefined) holdGrass(meadow, hold);
    rabbits.tick();
    watch(tick);
  }
}

function holdGrass(meadow: Meadow, level: number): void {
  const { min, max } = meadow.glade;
  for (let y = min; y < max; y += 1) for (let x = min; x < max; x += 1) meadow.grass[y * meadow.size + x] = level;
}

test("3.1 lushness is the mean grass over the glade", () => {
  const meadow = lushMeadow();
  holdGrass(meadow, 0.4);
  assert.ok(Math.abs(lushness(meadow) - 0.4) < 1e-6);
  meadow.grass[(meadow.glade.min + 2) * meadow.size + meadow.glade.min + 3] = 0.4 + 100 * 0.1;
  assert.ok(Math.abs(lushness(meadow) - 0.5) < 1e-5, "one cell of a hundred, a hundred times as lush");
});

test("no rabbit at the start: a fresh forest, lush as it opens, draws none however long until she plants", () => {
  const meadow = createMeadow({ seed: 7 });
  const rabbits = createRabbits(meadow, { seed: 1 });
  let lushest = 0;
  run(meadow, rabbits, 5 * MINUTE, () => {
    lushest = Math.max(lushest, lushness(meadow));
    assert.equal(rabbits.count, 0);
  });
  assert.ok(lushest >= ARRIVE_LUSHNESS, `its grass is lush (${lushest.toFixed(2)}): only her planting is missing`);
});

test("rabbits come only once she has planted enough: lush grass alone draws none", () => {
  assert.ok(PLANTED_TO_ATTRACT >= 3 && PLANTED_TO_ATTRACT <= 6, `a few plants (${PLANTED_TO_ATTRACT})`);
  const meadow = lushMeadow(7, { planted: PLANTED_TO_ATTRACT - 1 });
  const rabbits = createRabbits(meadow, { seed: 1 });
  run(meadow, rabbits, 2 * MINUTE, () => assert.equal(rabbits.count, 0), 0.9);
  // The self-sown flowers her plants seed are the forest's own doing, not hers: they do not count.
  meadow.plant(meadow.glade.min + 5, meadow.glade.min + 5, FLOWER);
  let arrived = -1;
  run(meadow, rabbits, (ARRIVE_AFTER + 1) * SECOND, (tick) => {
    if (arrived < 0 && rabbits.count > 0) arrived = tick;
  }, 0.9);
  assert.ok(arrived >= 0 && Math.abs((arrived + 1) * TICK_SECONDS - ARRIVE_AFTER) <= TICK_SECONDS, `one more plant, and a rabbit comes ${ARRIVE_AFTER} s on`);
});

test("3.1 no rabbit comes while the meadow is under the lushness line, however long", () => {
  assert.equal(ARRIVE_LUSHNESS, 0.6);
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 1 });
  run(meadow, rabbits, 5 * MINUTE, () => assert.equal(rabbits.count, 0), ARRIVE_LUSHNESS - 0.02);
});

test("1.1 3.1 once the meadow holds lush for a few seconds, a rabbit comes, and only then", () => {
  assert.ok(ARRIVE_AFTER >= 2 && ARRIVE_AFTER <= 6, `a few seconds (${ARRIVE_AFTER})`);
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 1 });
  run(meadow, rabbits, 10 * SECOND, () => {}, ARRIVE_LUSHNESS - 0.05);
  let arrived = -1;
  run(
    meadow,
    rabbits,
    ARRIVE_AFTER * SECOND + 5,
    (tick) => {
      if (arrived < 0 && rabbits.count > 0) arrived = tick;
    },
    ARRIVE_LUSHNESS + 0.02,
  );
  assert.ok(arrived >= 0, "a rabbit came");
  assert.ok(Math.abs((arrived + 1) * TICK_SECONDS - ARRIVE_AFTER) <= TICK_SECONDS, `after the meadow held ${ARRIVE_AFTER} s (${(arrived + 1) * TICK_SECONDS} s)`);
  assert.equal(rabbits.count, 1);
});

test("1.3 3.1 lushness that comes and goes too quickly brings no rabbit", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 1 });
  for (let flicker = 0; flicker < 30; flicker += 1) {
    run(meadow, rabbits, Math.round((ARRIVE_AFTER * SECOND) / 2), () => {}, flicker % 2 === 0 ? 0.9 : 0.5);
  }
  assert.equal(rabbits.count, 0, "the line must hold, not merely be touched");
});

test("3.1 more rabbits come while there is grass for each, up to a soft cap", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 2 });
  const counts: number[] = [];
  run(meadow, rabbits, 4 * MINUTE, (tick) => {
    if (tick % SECOND === 0) counts.push(rabbits.count);
  });
  assert.ok(rabbits.count >= 4, `a lush meadow draws a little crowd (${rabbits.count})`);
  assert.ok(Math.max(...counts) <= RABBITS_MOST, "never past the most");
  for (let k = 1; k < counts.length; k += 1) assert.ok(counts[k]! - counts[k - 1]! <= 1, "they come one at a time");
  // Held at the very lushest, they come right up to the cap.
  const full = lushMeadow();
  const many = createRabbits(full, { seed: 2 });
  run(full, many, 4 * MINUTE, () => {}, 0.95);
  assert.equal(many.count, RABBITS_MOST);
});

test("ADR-0036 D1 a rabbit walks in from a random spot along the edge, out of the wider forest, into the glade", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 3 });
  const edge = forestEdge(meadow.size);
  const { min, max } = meadow.glade;
  const firsts = new Map<number, [number, number]>();
  const grazedInside = new Set<number>();
  run(meadow, rabbits, 3 * MINUTE, () => {
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
      const id = rabbits.id[rabbit]!;
      const [x, y] = [rabbits.x[rabbit]!, rabbits.y[rabbit]!];
      if (!firsts.has(id)) {
        // Where it was the tick it came, before its first hop.
        const [fromX, fromY] = [rabbits.lastX[rabbit]!, rabbits.lastY[rabbit]!];
        firsts.set(id, [fromX, fromY]);
        const near = edge.nearest(fromX, fromY);
        assert.ok(Math.hypot(near.x - fromX, near.y - fromY) < 0.01, `rabbit ${id} appears on the edge, out of sight (${fromX.toFixed(2)}, ${fromY.toFixed(2)})`);
      }
      if (rabbits.munching[rabbit] === 1) {
        assert.ok(x >= min && y >= min && x <= max && y <= max, "it grazes in the glade");
        grazedInside.add(id);
      }
    }
  });
  assert.ok(firsts.size >= 5, `rabbits came (${firsts.size})`);
  assert.ok(grazedInside.size >= 3, "and made their way in to graze");
  // From all round, not one way in: the spots they came from are spread over the edge.
  const spots = [...firsts.values()];
  let widest = 0;
  for (const [ax, ay] of spots) for (const [bx, by] of spots) widest = Math.max(widest, Math.hypot(ax - bx, ay - by));
  assert.ok(widest > 10, `they came from far apart along the edge (${widest.toFixed(1)} cells)`);
});

test("3.2 a rabbit hops to the best grass nearby and munches it down; the cell regrows from its floor", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 4 });
  const { min, max } = meadow.glade;
  const eaten = new Set<number>();
  let chosen = 0;
  let hops = 0;
  run(meadow, rabbits, 2 * MINUTE, () => {
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
      if (rabbits.state[rabbit] !== GRAZING) continue;
      const cell = rabbits.target[rabbit]!;
      if (cell < 0) continue;
      const [tx, ty] = [cell % meadow.size, Math.floor(cell / meadow.size)];
      assert.ok(tx >= min && ty >= min && tx < max - NEAR_SIDE && ty < max - NEAR_SIDE, "it grazes in the glade, clear of the bushes on its near sides");
      if (rabbits.munching[rabbit] === 1) {
        eaten.add(cell);
        assert.ok(Math.hypot(tx + 0.5 - rabbits.x[rabbit]!, ty + 0.5 - rabbits.y[rabbit]!) < 0.6, "it munches where it stands");
      } else if (rabbits.hop[rabbit]! > 0) {
        hops += 1;
      }
    }
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
      if (rabbits.state[rabbit] === GRAZING && rabbits.target[rabbit]! >= 0 && rabbits.munching[rabbit] === 0 && rabbits.picked[rabbit] === 1) {
        // Just picked: nothing in reach (but where another rabbit is), from where it stood is much lusher than what it chose.
        chosen += 1;
        const cell = rabbits.target[rabbit]!;
        let best = 0;
        const [rx, ry] = [Math.floor(rabbits.lastX[rabbit]!), Math.floor(rabbits.lastY[rabbit]!)];
        for (let y = Math.max(min, ry - GRAZE_REACH); y <= Math.min(max - 1 - NEAR_SIDE, ry + GRAZE_REACH); y += 1) {
          for (let x = Math.max(min, rx - GRAZE_REACH); x <= Math.min(max - 1 - NEAR_SIDE, rx + GRAZE_REACH); x += 1) {
            const other = y * meadow.size + x;
            if (!rabbits.target.subarray(0, rabbits.count).some((aim, k) => k !== rabbit && aim === other)) best = Math.max(best, meadow.grass[other]!);
          }
        }
        assert.ok(meadow.grass[cell]! >= best - 0.3, `it picks among the best grass in reach (${meadow.grass[cell]!.toFixed(2)} of ${best.toFixed(2)})`);
      }
    }
  });
  assert.ok(chosen > 5 && hops > 0, `rabbits chose grass and hopped to it (${chosen}, ${hops})`);
  assert.ok(eaten.size >= 6, `they graze round the glade (${eaten.size} cells)`);
  const grazed = [...eaten].filter((cell) => meadow.grass[cell]! < meadow.capacity(cell) - 0.15);
  assert.ok(grazed.length >= 3, `grazed cells show it (${grazed.length})`);

  // A cell eaten to its floor keeps its roots and grows back once the rabbits are gone.
  const cell = [...eaten][0]!;
  meadow.graze((cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5, 10);
  assert.equal(meadow.grass[cell], GRASS_FLOOR, "never below the floor");
  const alone = lushMeadow();
  alone.grass[cell] = GRASS_FLOOR;
  for (let tick = 0; tick < MINUTE; tick += 1) alone.tick();
  assert.ok(alone.grass[cell]! > 0.6, `it regrows from the floor (${alone.grass[cell]!.toFixed(2)})`);
});

test("3.2 rabbits eat grass, never her flowers", () => {
  const meadow = lushMeadow();
  for (let k = 0; k < 20; k += 1) meadow.flowerGrowth[meadow.plant(meadow.glade.min + 0.7 + (k % 5) * 2, meadow.glade.min + 0.7 + Math.floor(k / 5) * 2.4)] = 1;
  const rabbits = createRabbits(meadow, { seed: 5 });
  const flowers = meadow.flowerCount;
  run(meadow, rabbits, 3 * MINUTE);
  assert.ok(rabbits.count >= 3);
  assert.ok(meadow.flowerCount >= flowers, "no flower lost");
  for (let flower = 0; flower < meadow.flowerCount; flower += 1) assert.equal(meadow.flowerHealth[flower], 1);
});

test("3.2 too many rabbits for the grass overgraze it: the meadow falls bare, rabbits leave, and it recovers", () => {
  // A lush meadow fills with rabbits; then the sun weakens, so the same grass holds less. Without rabbits the meadow
  // would settle well above the leaving line; with as many rabbits as came, they eat it past the tipping point.
  const settle = (withRabbits: boolean) => {
    const meadow = lushMeadow(9);
    const rabbits = createRabbits(meadow, { seed: 6 });
    run(meadow, rabbits, 4 * MINUTE, () => {}, 0.95);
    const came = rabbits.count;
    meadow.sun.fill(0.15);
    if (!withRabbits) for (let tick = 0; tick < 3 * MINUTE; tick += 1) meadow.tick();
    const lows: number[] = [];
    const counts: number[] = [];
    let bare = 0;
    if (withRabbits) {
      run(meadow, rabbits, 6 * MINUTE, (tick) => {
        if (tick % SECOND === 0) {
          lows.push(lushness(meadow));
          counts.push(rabbits.count);
          bare = Math.max(bare, [...meadow.grass].filter((grass) => grass < 0.2).length);
        }
      });
    }
    return { meadow, rabbits, came, lows, counts, bare };
  };
  const alone = settle(false);
  assert.ok(lushness(alone.meadow) > LEAVE_LUSHNESS + 0.1, `without rabbits the meadow settles at ${lushness(alone.meadow).toFixed(2)}`);
  const grazed = settle(true);
  assert.equal(grazed.came, RABBITS_MOST);
  const lowest = Math.min(...grazed.lows);
  assert.ok(lowest < LEAVE_LUSHNESS, `with too many rabbits the meadow falls bare (${lowest.toFixed(2)})`);
  assert.ok(grazed.bare >= 25, `patches go pale and bare (${grazed.bare} cells at the most)`);
  assert.ok(grazed.rabbits.count < grazed.came, `rabbits left (${grazed.rabbits.count} of ${grazed.came})`);
  for (let k = 1; k < grazed.counts.length; k += 1) assert.ok(grazed.counts[k]! <= grazed.counts[k - 1]!, "while it is bare, none comes");
  assert.ok(lushness(grazed.meadow) > LEAVE_LUSHNESS, `and once enough have gone it recovers (${lushness(grazed.meadow).toFixed(2)})`);
});

test("1.2 3.3 a hungry rabbit shows it, sniffing slowly at bare ground, then wanders off by the nearest edge; it never dies", () => {
  assert.equal(LEAVE_LUSHNESS, 0.3);
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 7 });
  run(meadow, rabbits, MINUTE, () => {}, 0.9);
  const came = rabbits.count;
  assert.ok(came >= 2, `rabbits came (${came})`);
  const edge = forestEdge(meadow.size);

  const states = new Map<number, number[]>();
  const fastest = new Map<number, number>();
  const gone: number[] = [];
  let before = new Map<number, [number, number]>();
  const setOff = new Map<number, [number, number]>();
  let lostAt = -1;
  run(
    meadow,
    rabbits,
    4 * MINUTE,
    (tick) => {
      const now = new Map<number, [number, number]>();
      for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
        const id = rabbits.id[rabbit]!;
        now.set(id, [rabbits.x[rabbit]!, rabbits.y[rabbit]!]);
        const trail = states.get(id) ?? [];
        if (trail.at(-1) !== rabbits.state[rabbit]) trail.push(rabbits.state[rabbit]!);
        states.set(id, trail);
        if (rabbits.state[rabbit] === LEAVING && !setOff.has(id)) setOff.set(id, [rabbits.x[rabbit]!, rabbits.y[rabbit]!]);
        if (rabbits.state[rabbit] === HUNGRY) {
          if (lostAt < 0) lostAt = tick;
          const step = Math.hypot(rabbits.x[rabbit]! - rabbits.lastX[rabbit]!, rabbits.y[rabbit]! - rabbits.lastY[rabbit]!) / TICK_SECONDS;
          fastest.set(id, Math.max(fastest.get(id) ?? 0, step));
          assert.equal(rabbits.munching[rabbit], 0, "a hungry rabbit finds nothing to eat");
        }
      }
      for (const [id, [x, y]] of before) {
        if (now.has(id)) continue;
        gone.push(id);
        const [fromX, fromY] = setOff.get(id)!;
        const near = edge.nearest(fromX, fromY);
        assert.ok(Math.hypot(near.x - x, near.y - y) <= LEAVE_SPEED * TICK_SECONDS + 0.01, `rabbit ${id} left by the edge nearest where it set off, at (${x.toFixed(2)}, ${y.toFixed(2)})`);
      }
      before = now;
    },
    0.2,
  );
  assert.ok(lostAt >= 0 && lostAt * TICK_SECONDS >= HUNGRY_AFTER - 2 * TICK_SECONDS, `hunger shows only after a while (${lostAt * TICK_SECONDS} s)`);
  assert.equal(rabbits.count, 0, "every rabbit has gone");
  assert.equal(gone.length, came, "each one left: none vanished");
  for (const [id, trail] of states) {
    assert.deepEqual(trail.slice(-2), [HUNGRY, LEAVING], `rabbit ${id} was hungry before it left (${trail})`);
    assert.ok(fastest.get(id)! <= HUNGRY_SPEED + 1e-3 && HUNGRY_SPEED < HOP_SPEED / 2, `rabbit ${id} hopped slowly while hungry`);
  }
});

test("1.3 3.1 hysteresis: between the leaving and arriving lines, rabbits neither come nor go", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 8 });
  run(meadow, rabbits, MINUTE, () => {}, 0.9);
  const came = rabbits.count;
  assert.ok(came >= 2);
  const counts = new Set<number>();
  run(meadow, rabbits, 3 * MINUTE, () => counts.add(rabbits.count), (ARRIVE_LUSHNESS + LEAVE_LUSHNESS) / 2);
  assert.deepEqual([...counts], [came], "no rabbit leaves, and none comes");
});

test("3.3 a hungry rabbit whose meadow comes back grazes again", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 9 });
  run(meadow, rabbits, (ARRIVE_AFTER + 2) * SECOND, () => {}, 0.9);
  assert.equal(rabbits.count, 1);
  run(meadow, rabbits, 10 * SECOND, () => {}, 0.45);
  run(meadow, rabbits, (HUNGRY_AFTER + 1) * SECOND, () => {}, 0.2);
  assert.equal(rabbits.state[0], HUNGRY);
  run(meadow, rabbits, 2 * SECOND, () => {}, 0.9);
  assert.equal(rabbits.state[0], GRAZING, "it eats again rather than leaving");
});

test("4.1 the rabbits say how many of them are hungry or leaving, for the forest's health", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 7 });
  run(meadow, rabbits, MINUTE, () => {}, 0.9);
  assert.equal(rabbits.hungry, 0, "well fed, none");
  let most = 0;
  run(
    meadow,
    rabbits,
    2 * MINUTE,
    () => {
      let hungry = 0;
      for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) if (rabbits.state[rabbit] === HUNGRY || rabbits.state[rabbit] === LEAVING) hungry += 1;
      assert.equal(rabbits.hungry, hungry);
      most = Math.max(most, hungry);
    },
    0.2,
  );
  assert.ok(most > 0, "some went hungry");
});

test("4.2 rabbits start over with a fresh meadow: none left, and they come again as they first did", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 7 });
  run(meadow, rabbits, MINUTE, () => {}, 0.9);
  assert.ok(rabbits.count > 0);
  rabbits.reset(4);
  assert.equal(rabbits.count, 0);
  assert.equal(rabbits.hungry, 0);
  const again = lushMeadow();
  const fresh = createRabbits(again, { seed: 4 });
  holdGrass(meadow, 0.9);
  holdGrass(again, 0.9);
  const trail = (m: Meadow, r: Rabbits): string[] => {
    const seen: string[] = [];
    run(m, r, 30 * SECOND, () => seen.push(Array.from({ length: r.count }, (_, k) => `${r.id[k]}:${r.x[k]!.toFixed(3)},${r.y[k]!.toFixed(3)}`).join(" ")), 0.9);
    return seen;
  };
  const after = trail(meadow, rabbits);
  assert.ok(after.some((step) => step !== ""), "rabbits came again");
  assert.deepEqual(after.map((step) => step.replace(/\d+:/g, "")), trail(again, fresh).map((step) => step.replace(/\d+:/g, "")), "just as fresh rabbits would");
});

test("drinking: a thirsty rabbit hops to her water and drinks at its edge, nose to it, and grazes on", () => {
  assert.ok(THIRSTY_AFTER >= 30 && THIRSTY_AFTER <= 120, `thirsty after a while (${THIRSTY_AFTER} s)`);
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 11 });
  const arrivedAt = new Map<number, number>();
  const drank = new Map<number, number>();
  let sips = 0;
  run(
    meadow,
    rabbits,
    4 * MINUTE,
    (tick) => {
      for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
        const id = rabbits.id[rabbit]!;
        if (!arrivedAt.has(id)) arrivedAt.set(id, tick);
        assert.notEqual(rabbits.state[rabbit], THIRSTY, "with water to drink at, none is left thirsty");
        assert.ok(rabbits.thirst[rabbit]! < THIRSTY_AFTER + 30, "thirst never runs on: it goes and drinks");
        if (rabbits.drinking[rabbit] !== 1) continue;
        sips += 1;
        assert.equal(rabbits.state[rabbit], DRINKING);
        const [x, y] = [rabbits.x[rabbit]!, rabbits.y[rabbit]!];
        const shore = meadow.nearestWater(x, y)!;
        assert.ok(shore.distance > 0 && shore.distance < 0.6, `it drinks at the water's edge, not in it (${shore.distance.toFixed(2)})`);
        const toward = Math.atan2(shore.y - y, shore.x - x);
        assert.ok(Math.cos(toward - rabbits.heading[rabbit]!) > 0.7, "facing the water");
        if (!drank.has(id)) drank.set(id, tick);
      }
    },
    0.9,
  );
  assert.ok(sips >= DRINK_SECONDS * SECOND, `they drank (${sips} ticks of sipping)`);
  for (const [id, at] of arrivedAt) {
    if (4 * MINUTE - at < (THIRSTY_AFTER + 30) * SECOND) continue;
    assert.ok(drank.has(id), `rabbit ${id}, in the forest long enough, drank`);
  }
  for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) assert.ok(rabbits.state[rabbit] !== LEAVING, "and none left: fed and watered");
});

test("thirst: with no water to drink, a rabbit shows it slowly, wanders off by the nearest edge, and none comes back till there is water", () => {
  const meadow = lushMeadow(7, { pond: false });
  const rabbits = createRabbits(meadow, { seed: 12 });
  const edge = forestEdge(meadow.size);
  const watch = watchLeaving(rabbits);
  const arrivedAt = new Map<number, number>();
  const trails = new Map<number, number[]>();
  const setOff = new Map<number, [number, number]>();
  const gone: number[] = [];
  let lastLeft = -1;
  run(
    meadow,
    rabbits,
    4 * MINUTE,
    (tick) => {
      for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
        const id = rabbits.id[rabbit]!;
        if (!arrivedAt.has(id)) arrivedAt.set(id, tick);
        const trail = trails.get(id) ?? [];
        if (trail.at(-1) !== rabbits.state[rabbit]) trail.push(rabbits.state[rabbit]!);
        trails.set(id, trail);
        if (rabbits.state[rabbit] === THIRSTY) {
          assert.ok((tick - arrivedAt.get(id)!) * TICK_SECONDS >= THIRSTY_AFTER - 1, "thirsty only after a while");
          assert.equal(rabbits.thirsty[rabbit], 1, "it shows its thirst");
          const step = Math.hypot(rabbits.x[rabbit]! - rabbits.lastX[rabbit]!, rabbits.y[rabbit]! - rabbits.lastY[rabbit]!) / TICK_SECONDS;
          assert.ok(step <= HUNGRY_SPEED + 1e-3, "and hops slowly");
        }
        if (rabbits.state[rabbit] === LEAVING) {
          assert.equal(rabbits.thirsty[rabbit], 1, "still showing why it goes");
          if (!setOff.has(id)) setOff.set(id, [rabbits.x[rabbit]!, rabbits.y[rabbit]!]);
        }
      }
      watch((id, x, y) => {
        gone.push(id);
        lastLeft = tick;
        const near = edge.nearest(...setOff.get(id)!);
        assert.ok(Math.hypot(near.x - x, near.y - y) <= LEAVE_SPEED * TICK_SECONDS + 0.01, `rabbit ${id} left by the nearest edge, its last hop from it`);
      });
    },
    0.9,
  );
  assert.ok(gone.length >= 1, "a thirsty rabbit wandered off");
  for (const id of gone) {
    const trail = trails.get(id)!;
    assert.deepEqual(trail.slice(-2), [THIRSTY, LEAVING], `rabbit ${id} was thirsty before it left (${trail})`);
    assert.ok(trail.indexOf(THIRSTY) >= 0);
  }
  assert.equal(rabbits.count, 0, "with no water, none stays");
  assert.ok(lastLeft >= 0 && 4 * MINUTE - lastLeft > MINUTE, "and, gone, none came back while there was none");
  // She makes a pond: rabbits come again.
  meadow.makeWater(meadow.glade.min + 2, meadow.glade.min + 2);
  run(meadow, rabbits, (ARRIVE_AFTER + 2) * SECOND, () => {}, 0.9);
  assert.ok(rabbits.count > 0, "with water, rabbits come again");
  // ...and a thirsty rabbit's wait is short enough to see: it leaves within its spell of thirst.
  assert.ok(THIRSTY_SECONDS >= 4 && THIRSTY_SECONDS <= 20);
});

test("the burrow: a rabbit well fed and watered for a while digs one, which stays its home", () => {
  assert.ok(HAPPY_AFTER >= 20 && HAPPY_AFTER <= 120, `a while (${HAPPY_AFTER} s)`);
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 13 });
  const { min, max } = meadow.glade;
  let firstDrink = -1;
  let dugAt = -1;
  let rested = 0;
  let digging = 0;
  run(
    meadow,
    rabbits,
    5 * MINUTE,
    (tick) => {
      for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
        if (firstDrink < 0 && rabbits.drinking[rabbit] === 1) firstDrink = tick;
        if (rabbits.state[rabbit] === DIGGING && rabbits.digging[rabbit] === 1) digging += 1;
        const home = rabbits.home[rabbit]!;
        if (home < 0) continue;
        assert.ok(home < meadow.burrows.length, "its home is a burrow");
        if (rabbits.state[rabbit] === RESTING && rabbits.hop[rabbit] === 0) {
          const burrow = meadow.burrows[home]!;
          if (Math.hypot(burrow.x - rabbits.x[rabbit]!, burrow.y - rabbits.y[rabbit]!) < 0.15) rested += 1;
        }
      }
      if (dugAt < 0 && meadow.burrows.length > 0) dugAt = tick;
    },
    0.9,
  );
  assert.ok(dugAt >= 0, "a burrow was dug");
  assert.ok(firstDrink >= 0 && (dugAt - firstDrink) * TICK_SECONDS >= HAPPY_AFTER - 1, `only once a rabbit was fed and watered a while (${((dugAt - firstDrink) * TICK_SECONDS).toFixed(1)} s after the first drink)`);
  assert.ok(digging > 0, "it was seen digging");
  assert.ok(meadow.burrows.length <= BURROWS_MOST, "a few burrows at the most");
  for (const burrow of meadow.burrows) assert.ok(burrow.x >= min && burrow.y >= min && burrow.x <= max && burrow.y <= max, "dug in the glade");
  assert.ok(rested > 0, "and a rabbit rests at home in it");

  // When the forest dries, the rabbits wander off, but the burrow stays; rabbits that come again move into it.
  const burrows = meadow.burrows.length;
  run(meadow, rabbits, 4 * MINUTE, () => {}, 0.2);
  assert.equal(rabbits.count, 0, "they wandered off");
  assert.equal(meadow.burrows.length, burrows, "the burrow stays");
  let movedIn = false;
  run(meadow, rabbits, 5 * MINUTE, () => {
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) if (rabbits.home[rabbit]! >= 0 && rabbits.home[rabbit]! < burrows) movedIn = true;
  }, 0.9);
  assert.ok(movedIn, "rabbits that came again made it their home");
});

test("the burrow: no rabbit digs one while it goes thirsty or hungry", () => {
  const dry = lushMeadow(7, { pond: false });
  const thirsty = createRabbits(dry, { seed: 13 });
  run(dry, thirsty, 5 * MINUTE, () => {}, 0.9);
  assert.equal(dry.burrows.length, 0, "never watered, never happy");
  const bare = lushMeadow();
  const hungry = createRabbits(bare, { seed: 13 });
  run(bare, hungry, (ARRIVE_AFTER + 1) * SECOND, () => {}, 0.9);
  run(bare, hungry, 4 * MINUTE, () => {}, 0.4);
  assert.equal(bare.burrows.length, 0, "never well fed, never happy");
});

test("the burrow: in a forest left to the rabbits' own grazing, which holds about the arriving line, they still dig one", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 14 });
  const lows: number[] = [];
  run(meadow, rabbits, 6 * MINUTE, (tick) => {
    if (tick > 2 * MINUTE && tick % SECOND === 0) lows.push(lushness(meadow));
  });
  assert.ok(Math.min(...lows) < ARRIVE_LUSHNESS, `grazed down below the arriving line now and then (${Math.min(...lows).toFixed(2)})`);
  assert.ok(meadow.burrows.length > 0, "and a burrow is dug all the same");
  assert.ok(Math.min(...lows) >= WELL_FED_LUSHNESS && WELL_FED_LUSHNESS > LEAVE_LUSHNESS, "well fed, never near hungry");
});
