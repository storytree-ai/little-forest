import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { createMeadow, GRASS_FLOOR, type Meadow } from "@little-forest/meadow/meadow";

import { forestGap, inGap } from "./gap.ts";
import {
  ARRIVE_AFTER,
  ARRIVE_LUSHNESS,
  createRabbits,
  GRAZE_REACH,
  GRAZING,
  HOP_SPEED,
  HUNGRY,
  HUNGRY_AFTER,
  HUNGRY_SPEED,
  LEAVE_LUSHNESS,
  LEAVING,
  lushness,
  NEAR_SIDE,
  RABBITS_MOST,
  type Rabbits,
} from "./rabbits.ts";

const SECOND = TICK_HZ;
const MINUTE = 60 * TICK_HZ;

// A comfortable meadow the game's size, its ground all green and its grass grown lush.
function lushMeadow(seed = 7): Meadow {
  const meadow = createMeadow({ seed });
  meadow.ground.fill(1);
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  return meadow;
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

test("1.1 a rabbit comes in only through the gap, and hops inside the forest edge", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 3 });
  const gap = forestGap(meadow.size);
  const { min, max } = meadow.glade;
  const seen = new Set<number>();
  let outside = 0;
  run(meadow, rabbits, 3 * MINUTE, () => {
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
      const id = rabbits.id[rabbit]!;
      const [x, y] = [rabbits.x[rabbit]!, rabbits.y[rabbit]!];
      if (!seen.has(id)) {
        seen.add(id);
        assert.ok(x < min && Math.abs(y - gap.y) < 0.01, `rabbit ${id} appears beyond the forest, in front of the gap (${x}, ${y})`);
      }
      const inside = x >= min && x <= max && y >= min && y <= max;
      if (!inside) {
        outside += 1;
        assert.ok(Math.abs(y - gap.y) <= gap.half && x < min + 0.5, `rabbit ${id} beyond the glade only in the gap's way (${x}, ${y})`);
      }
      const [wasX, wasY] = [rabbits.lastX[rabbit]!, rabbits.lastY[rabbit]!];
      if ((wasX < min) !== (x < min)) assert.ok(inGap(gap, (wasY + y) / 2), `rabbit ${id} crosses the edge in the gap`);
    }
  });
  assert.ok(seen.size >= 2, `rabbits came (${seen.size})`);
  assert.ok(outside > 0, "and were seen on their way in");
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

test("1.2 3.3 a hungry rabbit shows it, sniffing slowly at bare ground, then hops out through the gap; it never dies", () => {
  assert.equal(LEAVE_LUSHNESS, 0.3);
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 7 });
  run(meadow, rabbits, MINUTE, () => {}, 0.9);
  const came = rabbits.count;
  assert.ok(came >= 2, `rabbits came (${came})`);
  const gap = forestGap(meadow.size);

  const states = new Map<number, number[]>();
  const fastest = new Map<number, number>();
  const gone: number[] = [];
  let before = new Map<number, [number, number]>();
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
        assert.ok(x < meadow.glade.min && Math.abs(y - gap.y) <= gap.half, `rabbit ${id} left by the gap, from (${x}, ${y})`);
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
