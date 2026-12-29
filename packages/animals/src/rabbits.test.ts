import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS } from "@little-forest/meadow/day";
import { createMeadow, FLOWER, FOREST_SIZE, GRASS_FLOOR, GRASS_MOST, PATCH_SECONDS, type Meadow } from "@little-forest/meadow/meadow";

import { forestEdge } from "./edges.ts";
import {
  ARRIVE_AFTER,
  BURROWS_MOST,
  createRabbits,
  DIGGING,
  DOWN_SECONDS,
  DRINK_SECONDS,
  DRINKING,
  FED_GRASS,
  FLEEING,
  gladeGreen,
  GRAZE_REACH,
  GRAZING,
  HAPPY_AFTER,
  HOP_SPEED,
  HUNGRY,
  HUNGRY_AFTER,
  HUNGRY_GRASS,
  HUNGRY_SECONDS,
  HUNGRY_SPEED,
  LATER_AFTER,
  LEAVE_SPEED,
  LEAVING,
  lushness,
  NEAR_SIDE,
  RABBIT_GRASS,
  RABBIT_GREENINGS,
  RABBITS_MOST,
  RESTING,
  SECOND_AFTER,
  SLEEPING,
  THIRSTY,
  THIRSTY_AFTER,
  THIRSTY_SECONDS,
  type Rabbits,
} from "./rabbits.ts";

const SECOND = TICK_HZ;
const MINUTE = 60 * TICK_HZ;

// A comfortable meadow the game's size, its ground all green and its grass grown lush (its green growing nothing by
// itself, so only her flowers stand in it): by default she has greened it as many times as the most rabbits want, so
// the glade's green and water decide, and dug a water hole in its far corner for them to drink at.
function lushMeadow(seed = 7, { greened = true, greenings = RABBIT_GREENINGS.at(-1)!, planted = 0, hole = true, drying = true }: { greened?: boolean; greenings?: number; planted?: number; hole?: boolean; drying?: boolean } = {}): Meadow {
  const meadow = createMeadow({ seed, growing: false, flowering: false, landWater: false, drying });
  meadow.switchTo("clear");
  meadow.ground.fill(1);
  meadow.water.fill(0.55);
  meadow.restWater.fill(0.55);
  meadow.sun.fill(0.6);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  if (greened) for (let k = 0; k < greenings; k += 1) meadow.green(2, 2);
  const { min, max } = meadow.glade;
  for (let k = 0; k < planted; k += 1) meadow.plant(min + 1.5 + (k % 4) * 2.2, max - 2.5 - Math.floor(k / 4) * 1.8, FLOWER);
  if (hole) waterHole(meadow, min + 2, min + 2);
  return meadow;
}

// How long she lets it rain at a time, in ticks.
const RAINS = 45 * SECOND;

// Her water holes in each meadow, for the showers that keep them full.
const holesOf = new WeakMap<Meadow, [number, number][]>();

// A little water hole she dug at (x, y), dug twice, and a shower over it to fill it.
function waterHole(meadow: Meadow, x: number, y: number): void {
  assert.ok(meadow.lower(x, y) && meadow.lower(x, y), "dug");
  meadow.rain(x, y);
  holesOf.set(meadow, [...(holesOf.get(meadow) ?? []), [x, y]]);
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

// Ticks the meadow and its rabbits together, as the game does, calling watch after each tick, with a shower over each
// water hole she dug every two minutes to keep it full. With hold, the glade's grass is held at that level every tick,
// whatever the rabbits eat.
function run(meadow: Meadow, rabbits: Rabbits, ticks: number, watch: (tick: number) => void = () => {}, hold?: number): void {
  for (let tick = 0; tick < ticks; tick += 1) {
    if (tick > 0 && tick % (2 * MINUTE) === 0) for (const [x, y] of holesOf.get(meadow) ?? []) if (meadow.open[Math.floor(y) * meadow.size + Math.floor(x)] === 0) meadow.rain(x, y);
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

// The grass level over the whole glade at which it holds this much green where rabbits graze, in lush cells' worth.
function levelFor(meadow: Meadow, green: number): number {
  return GRASS_FLOOR + ((GRASS_MOST - GRASS_FLOOR) * green) / (meadow.glade.max - meadow.glade.min - NEAR_SIDE) ** 2;
}

// When each rabbit came, in ticks from the first tick run, by its id.
function watchArrivals(rabbits: Rabbits, came: Map<number, number>): (tick: number) => void {
  return (tick) => {
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) if (!came.has(rabbits.id[rabbit]!)) came.set(rabbits.id[rabbit]!, tick);
  };
}

// Keeps them from growing up, so that none has babies (breeding.test.ts, ADR-0040 D8): every rabbit there walked in.
function unbred(rabbits: Rabbits): void {
  rabbits.grown.fill(0.99);
}

test("3.1 lushness is the mean grass over the glade", () => {
  const meadow = lushMeadow();
  holdGrass(meadow, 0.4);
  assert.ok(Math.abs(lushness(meadow) - 0.4) < 1e-6);
  meadow.grass[(meadow.glade.min + 2) * meadow.size + meadow.glade.min + 3] = 0.4 + 100 * 0.1;
  assert.ok(Math.abs(lushness(meadow) - 0.5) < 1e-5, "one cell of a hundred, a hundred times as lush");
});

test("no rabbit at the start: a fresh forest, mostly dirt as it opens, draws none however long", () => {
  const meadow = createMeadow({ seed: 7 });
  const rabbits = createRabbits(meadow, { seed: 1 });
  run(meadow, rabbits, 5 * MINUTE, () => assert.equal(rabbits.count, 0));
});

test("3.1 the glade's green is its grass over the floor where rabbits graze, in lush cells' worth", () => {
  const meadow = lushMeadow();
  holdGrass(meadow, GRASS_MOST);
  const grazed = (meadow.glade.max - meadow.glade.min - NEAR_SIDE) ** 2;
  assert.ok(Math.abs(gladeGreen(meadow) - grazed) < 1e-3, `a glade of ${grazed} lush cells`);
  meadow.grass[(meadow.glade.max - 1) * meadow.size + meadow.glade.min + 2] = GRASS_FLOOR;
  assert.ok(Math.abs(gladeGreen(meadow) - grazed) < 1e-3, "its near sides, where no rabbit grazes, not counted");
  holdGrass(meadow, GRASS_FLOOR);
  assert.ok(Math.abs(gladeGreen(meadow)) < 1e-3, "grazed to the floor, none");
  holdGrass(meadow, levelFor(meadow, 30));
  assert.ok(Math.abs(gladeGreen(meadow) - 30) < 1e-3);
});

test("ADR-0038 D4 one rabbit comes early, soon after she first greens, to start the game, and no second with it", () => {
  const meadow = createMeadow({ seed: 7 });
  const rabbits = createRabbits(meadow, { seed: 1 });
  run(meadow, rabbits, MINUTE, () => assert.equal(rabbits.count, 0));
  const { min, max } = meadow.glade;
  meadow.green((min + max) / 2 - 2, (min + max) / 2 + 2);
  let arrived = -1;
  run(meadow, rabbits, (ARRIVE_AFTER + 1) * SECOND, (tick) => {
    if (arrived < 0 && rabbits.count > 0) arrived = tick;
  });
  assert.ok(arrived >= 0 && Math.abs((arrived + 1) * TICK_SECONDS - ARRIVE_AFTER) <= TICK_SECONDS, `a rabbit comes ${ARRIVE_AFTER} s after her first greening`);
  assert.ok(ARRIVE_AFTER <= 6, `soon (${ARRIVE_AFTER} s)`);
  run(meadow, rabbits, 3 * MINUTE, () => assert.ok(rabbits.count <= 1, "one rabbit, never a second, from a greening or two"));
});

test("ADR-0038 D4 rabbits come only once she has greened: a lush glade she never greened draws none", () => {
  const meadow = lushMeadow(7, { greened: false });
  const rabbits = createRabbits(meadow, { seed: 1 });
  run(meadow, rabbits, 2 * MINUTE, () => assert.equal(rabbits.count, 0), 0.9);
  meadow.green(2, 2);
  run(meadow, rabbits, (ARRIVE_AFTER + 1) * SECOND, () => {}, 0.9);
  assert.equal(rabbits.count, 1, "she greens, and a rabbit comes");
});

test("3.1 ADR-0046 D4 her stops do not each count as a greening: many on one spot bring one rabbit, much new ground greened a second", () => {
  const meadow = lushMeadow(7, { greened: false });
  const rabbits = createRabbits(meadow, { seed: 1 });
  for (let stop = 0; stop < 30; stop += 1) {
    meadow.stay(24.5, 24.5, 3);
    meadow.leave();
  }
  run(meadow, rabbits, 3 * MINUTE, () => assert.ok(rabbits.count <= 1, "never a second"), GRASS_MOST);
  assert.equal(rabbits.count, 1, "the first comes soon after she first stands and greens");
  for (const [x, y] of [[20.5, 28.5], [28.5, 28.5], [28.5, 20.5]] as const) meadow.stay(x, y, PATCH_SECONDS);
  meadow.leave();
  run(meadow, rabbits, (SECOND_AFTER + 1) * SECOND, () => {}, GRASS_MOST);
  assert.equal(rabbits.count, 2, "three long stays on new ground, and a second comes");
});

test("3.1 no rabbit comes while the glade holds too little green for one, however long", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 1 });
  run(meadow, rabbits, 5 * MINUTE, () => assert.equal(rabbits.count, 0), levelFor(meadow, RABBIT_GRASS[0] - 1));
});

test("ADR-0038 D4 the second rabbit is hard to earn: only once much more of the glade is green, held a good while", () => {
  assert.ok(RABBIT_GRASS[1] >= 4 * RABBIT_GRASS[0], `the second wants far more green than the first (${RABBIT_GRASS[1]} against ${RABBIT_GRASS[0]})`);
  for (let k = 1; k < RABBIT_GRASS.length; k += 1) assert.ok(RABBIT_GRASS[k]! > RABBIT_GRASS[k - 1]!, "each further one harder again");
  assert.ok(SECOND_AFTER >= 3 * ARRIVE_AFTER, `and that green held longer (${SECOND_AFTER} s)`);
  assert.ok(RABBIT_GRASS[1] < 50 && SECOND_AFTER < LATER_AFTER, "a little easier than the fourth round's (ADR-0040 D4), the later ones as hard as they were");
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 1 });
  run(meadow, rabbits, 5 * MINUTE, () => assert.ok(rabbits.count <= 1), levelFor(meadow, RABBIT_GRASS[1] - 2));
  assert.equal(rabbits.count, 1, "the first came, and stayed alone");
  let arrived = -1;
  run(meadow, rabbits, (SECOND_AFTER + 1) * SECOND, (tick) => {
    if (arrived < 0 && rabbits.count > 1) arrived = tick;
  }, levelFor(meadow, RABBIT_GRASS[1] + 2));
  assert.ok(arrived >= 0 && Math.abs((arrived + 1) * TICK_SECONDS - SECOND_AFTER) <= TICK_SECONDS, `the second came once the green held ${SECOND_AFTER} s (${((arrived + 1) * TICK_SECONDS).toFixed(1)} s)`);
});

test("ADR-0038 D4 the second rabbit wants her effort: a glade lush and watered by itself, greened only a few times, draws one", () => {
  assert.ok(RABBIT_GREENINGS[0] === 1, "the first comes once she has greened at all");
  assert.ok(RABBIT_GREENINGS[1] > 3 + 1, `the second wants more greening than the third round's play of three (${RABBIT_GREENINGS[1]})`);
  assert.ok(RABBIT_GREENINGS[1] < 8, `but, a little easier, fewer than the fourth round's eight (ADR-0040 D4; ${RABBIT_GREENINGS[1]})`);
  for (let k = 1; k < RABBIT_GREENINGS.length; k += 1) assert.ok(RABBIT_GREENINGS[k]! > RABBIT_GREENINGS[k - 1]!, "each further one more again");
  assert.equal(RABBIT_GREENINGS.length, RABBIT_GRASS.length);
  const meadow = lushMeadow(7, { greenings: 3 });
  const rabbits = createRabbits(meadow, { seed: 1 });
  run(meadow, rabbits, 10 * MINUTE, () => assert.ok(rabbits.count <= 1, "never a second"), GRASS_MOST);
  assert.equal(rabbits.count, 1, "the first came, and stays alone, however lush and wet");
  for (let k = 3; k < RABBIT_GREENINGS[1]; k += 1) meadow.green(4 + k, 4);
  let arrived = -1;
  run(meadow, rabbits, (SECOND_AFTER + 1) * SECOND, (tick) => {
    if (arrived < 0 && rabbits.count > 1) arrived = tick;
  }, GRASS_MOST);
  assert.ok(arrived >= 0, `she greened ${RABBIT_GREENINGS[1]} times in all, and a second came`);
});

// The third round's play (increment_ab6418b4bcf6, capture-round-three.ts; Mick, voice.note_cddf0e712b5a): the game's
// own forest, seed 7, its hollows; three greenings off to one side, one small hole dug and one short rain.
test("ADR-0038 D4 three greenings, one hole and one short rain bring one rabbit, and no second within five minutes", () => {
  const meadow = createMeadow({ seed: 7 });
  const rabbits = createRabbits(meadow, { seed: 7 });
  for (const [x, y] of [[19.5, 24.5], [19.5, 28.5], [20.5, 26.5]] as const) meadow.green(x, y);
  assert.ok(meadow.lower(25.5, 22.5), "dug");
  meadow.switchTo("rain");
  const came = new Map<number, number>();
  const tick = (ticks: number) => {
    const watch = watchArrivals(rabbits, came);
    for (let t = 0; t < ticks; t += 1) {
      if (t === RAINS) meadow.switchTo("clear");
      meadow.tick();
      rabbits.tick();
      watch(meadow.ticks);
    }
  };
  tick(5 * MINUTE);
  assert.equal(came.size, 1, `one rabbit in five minutes (came at ${[...came.values()].map((t) => (t / TICK_HZ).toFixed(0))} s)`);
  // She greens much more of the glade and makes it rain again: a second comes.
  const { min } = meadow.glade;
  for (let k = 0; k < RABBIT_GREENINGS[1]; k += 1) meadow.green(min + 1.2 + ((k * 3.7) % 7.5), min + 1.2 + ((k * 2.3) % 7.5));
  meadow.switchTo("rain");
  tick(3 * MINUTE);
  assert.ok(came.size >= 2, `once she greened and watered much more, a second came (${came.size})`);
});

test("ADR-0038 D4 the second rabbit wants her water too: green and watered", () => {
  const meadow = lushMeadow(7, { hole: false });
  const rabbits = createRabbits(meadow, { seed: 1 });
  run(meadow, rabbits, 45 * SECOND, () => assert.ok(rabbits.count <= 1), GRASS_MOST);
  assert.equal(rabbits.count, 1);
  waterHole(meadow, meadow.glade.min + 2, meadow.glade.min + 2);
  run(meadow, rabbits, (SECOND_AFTER + 1) * SECOND, () => {}, GRASS_MOST);
  assert.equal(rabbits.count, 2, "with water, a second comes");
});

test("ADR-0038 D4 never a horde: the lushest glade there is draws a few, one by one, a good while apart", () => {
  const few = RABBIT_GRASS.length;
  assert.ok(few <= 4 && few < RABBITS_MOST, `a few at the most (${few})`);
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 2 });
  const came = new Map<number, number>();
  const watch = watchArrivals(rabbits, came);
  run(meadow, rabbits, 10 * MINUTE, (tick) => {
    watch(tick);
    unbred(rabbits);
  }, GRASS_MOST);
  assert.ok(Math.max(rabbits.count, came.size) <= few, `never past the few (${came.size} came)`);
  assert.equal(rabbits.count, few, "held at the lushest, they come up to it");
  const times = [...came.values()].sort((a, b) => a - b);
  for (let k = 1; k < times.length; k += 1) assert.ok((times[k]! - times[k - 1]!) * TICK_SECONDS >= (k === 1 ? SECOND_AFTER : k * LATER_AFTER) - TICK_SECONDS, "each a good while after the last, and longer each time");
});

test("1.3 3.1 lushness that comes and goes too quickly brings no rabbit", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 1 });
  for (let flicker = 0; flicker < 30; flicker += 1) {
    run(meadow, rabbits, Math.round((ARRIVE_AFTER * SECOND) / 2), () => {}, levelFor(meadow, flicker % 2 === 0 ? RABBIT_GRASS[0] + 10 : RABBIT_GRASS[0] - 5));
  }
  assert.equal(rabbits.count, 0, "the line must hold, not merely be touched");
});

test("ADR-0036 D1 a rabbit walks in from a random spot along the edge, out of the wider forest, into the glade", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 3 });
  const edge = forestEdge(meadow.size);
  const { min, max } = meadow.glade;
  const firsts = new Map<number, [number, number]>();
  const grazedInside = new Set<number>();
  run(meadow, rabbits, 7 * MINUTE, () => {
    unbred(rabbits);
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
  }, GRASS_MOST);
  assert.ok(firsts.size >= RABBIT_GRASS.length, `rabbits came (${firsts.size})`);
  assert.ok(grazedInside.size >= 3, "and made their way in to graze");
  // From all round, not one way in: the spots they came from are spread over the edge.
  const spots = [...firsts.values()];
  let widest = 0;
  for (const [ax, ay] of spots) for (const [bx, by] of spots) widest = Math.max(widest, Math.hypot(ax - bx, ay - by));
  assert.ok(widest > 10, `they came from far apart along the edge (${widest.toFixed(1)} cells)`);
});

test("3.2 ADR-0051 D7 a rabbit hops to the best grass nearby and munches it down, and the grass it eats is left short, with no dirt", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 4 });
  const { min, max } = meadow.glade;
  const eaten = new Set<number>();
  const greenAt = new Map<number, number>();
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
        if (!eaten.has(cell)) greenAt.set(cell, meadow.ground[cell]!);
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
  assert.ok([...greenAt.values()].every((ground) => ground > 0.95), "each was green when it was first munched");
  assert.ok([...eaten].every((cell) => meadow.ground[cell]! > 0.95), "and green it stays");
  // Those by the water hole have had longest to mend.
  const short = [...eaten].filter((cell) => meadow.grass[cell]! < 0.5);
  assert.ok(short.length >= eaten.size / 2, `the grass they ate is short (${short.length} of ${eaten.size} cells)`);

  // A cell eaten to its floor stays green too; healthy grass grows back from the floor.
  const cell = [...eaten][0]!;
  meadow.graze((cell % meadow.size) + 0.5, Math.floor(cell / meadow.size) + 0.5, 10);
  assert.equal(meadow.grass[cell], GRASS_FLOOR, "never below the floor");
  assert.ok(meadow.ground[cell]! > 0.95, "and no dirt");
  const alone = lushMeadow();
  alone.grass[cell] = GRASS_FLOOR;
  for (let tick = 0; tick < MINUTE; tick += 1) alone.tick();
  assert.ok(alone.grass[cell]! > 0.6, `it regrows from the floor (${alone.grass[cell]!.toFixed(2)})`);
});

test("ADR-0051 D7 a lone rabbit eats each lush cell it munches down short before it moves on, wet green round it or not, and leaves no dirt", () => {
  // The capture's forest (seed 7): three greenings off to one side, a hole and a short rain bring one rabbit, alone.
  const meadow = createMeadow({ seed: 7 });
  const rabbits = createRabbits(meadow, { seed: 7 });
  for (const [x, y] of [[19.5, 24.5], [19.5, 28.5], [20.5, 26.5]] as const) meadow.green(x, y);
  assert.ok(meadow.lower(25.5, 22.5), "dug");
  meadow.switchTo("rain");
  const lush = new Set<number>();
  const left: { ground: number; grass: number }[] = [];
  const munched = new Int32Array(RABBITS_MOST).fill(-1);
  for (let t = 0; t < 5 * MINUTE; t += 1) {
    if (t === RAINS) meadow.switchTo("clear");
    meadow.tick();
    rabbits.tick();
    assert.ok(rabbits.count <= 1, "alone");
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
      const cell = rabbits.munching[rabbit] === 1 ? rabbits.target[rabbit]! : -1;
      if (cell >= 0 && munched[rabbit] !== cell && meadow.ground[cell]! >= 0.9) lush.add(cell);
      // It moved on from a cell it had found lush: how did it leave it?
      if (munched[rabbit]! >= 0 && cell !== munched[rabbit] && lush.has(munched[rabbit]!)) left.push({ ground: meadow.ground[munched[rabbit]!]!, grass: meadow.grass[munched[rabbit]!]! });
      munched[rabbit] = cell;
    }
  }
  assert.ok(left.length >= 3, `it munched a few lush cells (${left.length})`);
  assert.ok(left.every(({ grass }) => grass < 0.3), `each eaten short (${left.map(({ grass }) => grass.toFixed(2)).join(", ")})`);
  assert.ok(left.every(({ ground }) => ground >= 0.9), `and green (${left.map(({ ground }) => ground.toFixed(2)).join(", ")})`);
});

test("3.2 rabbits eat grass, never her flowers", () => {
  const meadow = lushMeadow();
  for (let k = 0; k < 20; k += 1) meadow.flowerGrowth[meadow.plant(meadow.glade.min + 0.7 + (k % 5) * 2, meadow.glade.min + 0.7 + Math.floor(k / 5) * 2.4)] = 1;
  const rabbits = createRabbits(meadow, { seed: 5 });
  // But for those in her water hole and its shower, which drown (Meadow's contract 3.2).
  const hole = meadow.glade.min + 2;
  const dry = (): number[] => Array.from({ length: meadow.flowerCount }, (_, flower) => flower).filter((flower) => Math.hypot(meadow.flowerX[flower]! - hole, meadow.flowerY[flower]! - hole) > 3);
  const flowers = dry().length;
  run(meadow, rabbits, 3 * MINUTE);
  assert.ok(rabbits.count >= 2);
  assert.ok(flowers >= 14 && dry().length >= flowers, "no flower lost");
  for (const flower of dry()) assert.equal(meadow.flowerHealth[flower], 1);
});

test("3.2 ADR-0051 D7 ten minutes of grazing in ordinary weather leaves the grass shorter, and no dirt inside it", () => {
  // The same glade twice, rained on now and then: one grazed by rabbits, one by none.
  const [grazed, left] = [lushMeadow(), lushMeadow()];
  const rabbits = createRabbits(grazed, { seed: 4 });
  const { min, max } = grazed.glade;
  for (let k = 0; k < 4; k += 1) rabbits.crowdIn(min + 2 + k * 1.5, min + 5);
  const mean = (meadow: Meadow): number => gladeGreen(meadow) / (max - min - NEAR_SIDE) ** 2;
  let shortest = 1;
  for (let tick = 0; tick < 10 * MINUTE; tick += 1) {
    for (const meadow of [grazed, left]) {
      if (tick % (3 * MINUTE) === 2 * MINUTE) meadow.switchTo("rain");
      if (tick % (3 * MINUTE) === 2 * MINUTE + RAINS) meadow.switchTo("clear");
      meadow.tick();
    }
    rabbits.tick();
    if (tick % SECOND !== 0) continue;
    shortest = Math.min(shortest, mean(grazed) / mean(left));
    for (let y = min; y < max; y += 1) for (let x = min; x < max; x += 1) {
      const cell = y * grazed.size + x;
      assert.ok(grazed.ground[cell]! >= left.ground[cell]! - 1e-6, `no dirt where they graze (${tick / SECOND} s)`);
    }
  }
  assert.ok(rabbits.count >= 4, "they stay");
  assert.ok(shortest < 0.9, `the glade they graze is shorter (${shortest.toFixed(2)} of the other at the least)`);
});

test("3.2 ADR-0051 D7 ADR-0014 too many overgraze it: left to them, the glade's grass is eaten short and they wander off one by one; she greens it and one comes again", () => {
  // Her water hole well off in the forest, so its water greens none of the glade.
  const meadow = lushMeadow(9, { hole: false, drying: false });
  const { min, max } = meadow.glade;
  waterHole(meadow, min - 8, (min + max) / 2);
  const rabbits = createRabbits(meadow, { seed: 6 });
  run(meadow, rabbits, 4 * MINUTE, () => {}, GRASS_MOST);
  const came = rabbits.count;
  assert.ok(came >= 3, `rabbits came (${came})`);
  const [shortCells, dirtCells] = [() => count(meadow.grass, 0.3), () => count(meadow.ground, 0.8)];
  const count = (column: Float32Array, under: number): number => {
    let n = 0;
    for (let y = min; y < max; y += 1) for (let x = min; x < max; x += 1) n += column[y * meadow.size + x]! < under ? 1 : 0;
    return n;
  };
  const counts: number[] = [];
  const greens: number[] = [];
  let [short, dirt] = [0, 0];
  const watch = watchLeaving(rabbits);
  let gone = 0;
  const all = new Set<number>();
  run(meadow, rabbits, 15 * MINUTE, (tick) => {
    watch(() => (gone += 1));
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) all.add(rabbits.id[rabbit]!);
    if (tick % SECOND !== 0) return;
    counts.push(rabbits.count);
    greens.push(gladeGreen(meadow));
    [short, dirt] = [Math.max(short, shortCells()), Math.max(dirt, dirtCells())];
  });
  assert.ok(short >= 40, `the glade they grazed is short (${short} cells at the most)`);
  assert.equal(dirt, 0, "but no dirt");
  assert.ok(Math.min(...greens) < HUNGRY_GRASS * came, `till little green was left (${Math.min(...greens).toFixed(1)})`);
  assert.ok(rabbits.count < came && gone === all.size - rabbits.count, `they wandered off, none died (${rabbits.count} of ${all.size} left)`);
  // Any babies came while it was still green (ADR-0040 D8).
  for (let k = counts.lastIndexOf(Math.max(...counts)) + 1; k < counts.length; k += 1) assert.ok(counts[k]! <= counts[k - 1]!, "while it is bare, none comes");
  // She greens the glade again, and a rabbit comes back to it.
  const before = rabbits.count;
  for (let y = min + 1; y < max; y += 2.5) for (let x = min + 1; x < max; x += 2.5) meadow.green(x, y);
  run(meadow, rabbits, MINUTE);
  assert.ok(rabbits.count > before, `greened again, a rabbit came back (${before} to ${rabbits.count})`);
});

test("ADR-0041 D5 rabbits leave land gone to desert as they leave bare ground: hungry, one by one, none dying", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 5 });
  let [most, sandy] = [0, 0];
  const { min, max } = meadow.glade;
  const glade = [...meadow.desert.keys()].filter((at) => at % meadow.size >= min && at % meadow.size < max && Math.floor(at / meadow.size) >= min && Math.floor(at / meadow.size) < max);
  for (let t = 0; t < 20 * MINUTE && (sandy < 1 || rabbits.count > 0); t += 1) {
    meadow.tick();
    rabbits.tick();
    most = Math.max(most, rabbits.count);
    // Her water hole dries up too.
    if (t === 4 * MINUTE) meadow.depth.fill(0);
    sandy = glade.reduce((sum, at) => sum + meadow.desert[at]!, 0) / glade.length;
  }
  assert.ok(most >= 1, "they came while it was green");
  assert.equal(sandy, 1, "left alone, the glade is all desert");
  assert.equal(rabbits.count, 0, "and every rabbit has wandered off");
});

test("1.2 3.3 a hungry rabbit shows it, sniffing slowly at bare ground, then wanders off by the nearest edge; it never dies", () => {
  assert.ok(HUNGRY_GRASS < FED_GRASS, "it goes hungry well under where it is fed");
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 7 });
  run(meadow, rabbits, 2 * MINUTE, () => {}, 0.9);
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
    levelFor(meadow, HUNGRY_GRASS / 2),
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
  run(meadow, rabbits, 2 * MINUTE, () => {}, 0.9);
  const came = rabbits.count;
  assert.ok(came >= 2);
  const counts = new Set<number>();
  run(meadow, rabbits, 3 * MINUTE, () => counts.add(rabbits.count), levelFor(meadow, ((HUNGRY_GRASS + FED_GRASS) / 2) * came));
  assert.deepEqual([...counts], [came], "no rabbit leaves, and none comes");
});

test("3.3 a hungry rabbit whose meadow comes back grazes again", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 9 });
  run(meadow, rabbits, (ARRIVE_AFTER + 2) * SECOND, () => {}, 0.9);
  assert.equal(rabbits.count, 1);
  run(meadow, rabbits, 10 * SECOND, () => {}, 0.45);
  run(meadow, rabbits, (HUNGRY_AFTER + 1) * SECOND, () => {}, levelFor(meadow, HUNGRY_GRASS / 2));
  assert.equal(rabbits.state[0], HUNGRY);
  run(meadow, rabbits, 2 * SECOND, () => {}, 0.9);
  assert.equal(rabbits.state[0], GRAZING, "it eats again rather than leaving");
});

// ADR-0052 D7: what a rabbit wants is seen in what it does. How often it stopped, each stop a place of its own.
function stopsOf(rabbits: Rabbits, id: number): { note: () => void; stops: [number, number][] } {
  const stops: [number, number][] = [];
  let still = 0;
  return {
    stops,
    note() {
      const rabbit = rabbits.indexOf(id);
      if (rabbit < 0) return;
      const [x, y] = [rabbits.x[rabbit]!, rabbits.y[rabbit]!];
      still = x === rabbits.lastX[rabbit] && y === rabbits.lastY[rabbit] ? still + 1 : 0;
      if (still === 5 && !stops.some(([sx, sy]) => Math.hypot(sx - x, sy - y) < 0.3)) stops.push([x, y]);
    },
  };
}

test("ADR-0052 D7 a hungry rabbit searches the ground: from one patch to the next, stopping to sniff at each", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 9 });
  run(meadow, rabbits, (ARRIVE_AFTER + 2) * SECOND, () => {}, 0.9);
  run(meadow, rabbits, 10 * SECOND, () => {}, 0.45);
  const { note, stops } = stopsOf(rabbits, rabbits.id[0]!);
  run(meadow, rabbits, (HUNGRY_AFTER + HUNGRY_SECONDS) * SECOND, () => (rabbits.state[0] === HUNGRY ? note() : undefined), levelFor(meadow, HUNGRY_GRASS / 2));
  assert.ok(stops.length >= 2, `it sniffed at ${stops.length} places before it gave up`);
});

test("ADR-0052 D7 a thirsty rabbit with no water to drink goes looking for it, from hollow to hollow, where rain would lie", () => {
  const meadow = lushMeadow(7, { hole: false });
  const rabbits = createRabbits(meadow, { seed: 12 });
  run(meadow, rabbits, (ARRIVE_AFTER + 10) * SECOND, () => {}, 0.9);
  assert.equal(rabbits.count, 1);
  rabbits.thirst[0] = THIRSTY_AFTER;
  while (rabbits.state[0] !== THIRSTY) run(meadow, rabbits, 1, () => {}, 0.9);
  const [x, y] = [rabbits.x[0]!, rabbits.y[0]!];
  const { note, stops } = stopsOf(rabbits, rabbits.id[0]!);
  let looking = 0;
  run(meadow, rabbits, 40 * SECOND, () => (note(), (looking += rabbits.x[0] === rabbits.lastX[0] && rabbits.y[0] === rabbits.lastY[0] ? 1 : 0)), 0.9);
  assert.ok(looking > 16 * SECOND, `most of the time it is stopped, looking (${looking / SECOND} s of 40)`);
  assert.equal(rabbits.state[0], THIRSTY);
  assert.ok(stops.length >= 3, `it looked in ${stops.length} places`);
  // Lower than the land round where it began.
  const round: number[] = [];
  for (let j = -3; j <= 3; j += 1) for (let i = -3; i <= 3; i += 1) round.push(meadow.heightAt(x + i, y + j));
  const mean = (all: number[]): number => all.reduce((sum, one) => sum + one, 0) / all.length;
  assert.ok(mean(stops.map(([sx, sy]) => meadow.heightAt(sx, sy))) < mean(round), "low ground");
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
    levelFor(meadow, HUNGRY_GRASS / 2),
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
  const meadow = lushMeadow(7, { hole: false });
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
    5 * MINUTE,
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
  assert.ok(lastLeft >= 0 && 5 * MINUTE - lastLeft > MINUTE, "and, gone, none came back while there was none");
  // She digs a water hole and it rains on it: rabbits come again.
  waterHole(meadow, meadow.glade.min + 2, meadow.glade.min + 2);
  run(meadow, rabbits, (ARRIVE_AFTER + 2) * SECOND, () => {}, 0.9);
  assert.ok(rabbits.count > 0, "with water, rabbits come again");
  // ...and a thirsty rabbit's wait is a slow warning (ADR-0008), long enough for her to see it and dance for rain.
  assert.ok(THIRSTY_SECONDS >= 60 && THIRSTY_SECONDS <= 150);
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
  run(meadow, rabbits, 4 * MINUTE, () => {}, levelFor(meadow, HUNGRY_GRASS / 2));
  assert.equal(rabbits.count, 0, "they wandered off");
  assert.equal(meadow.burrows.length, burrows, "the burrow stays");
  let movedIn = false;
  run(meadow, rabbits, 5 * MINUTE, () => {
    for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) if (rabbits.home[rabbit]! >= 0 && rabbits.home[rabbit]! < burrows) movedIn = true;
  }, 0.9);
  assert.ok(movedIn, "rabbits that came again made it their home");
});

test("the burrow: no rabbit digs one while it goes thirsty or hungry", () => {
  const dry = lushMeadow(7, { hole: false });
  const thirsty = createRabbits(dry, { seed: 13 });
  run(dry, thirsty, 5 * MINUTE, () => {}, 0.9);
  assert.equal(dry.burrows.length, 0, "never watered, never happy");
  const bare = lushMeadow();
  const hungry = createRabbits(bare, { seed: 13 });
  run(bare, hungry, (ARRIVE_AFTER + 1) * SECOND, () => {}, 0.9);
  run(bare, hungry, 4 * MINUTE, () => {}, levelFor(bare, HUNGRY_GRASS / 2));
  assert.equal(bare.burrows.length, 0, "never well fed, never happy");
});

test("the burrow: in a forest left to the rabbits' own grazing beside her water hole, they still dig one", () => {
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 14 });
  run(meadow, rabbits, 6 * MINUTE);
  assert.ok(meadow.burrows.length > 0, "a burrow is dug");
});

test("sleep: at night a rabbit goes down into its burrow out of sight, sleeps, and comes back up", () => {
  assert.ok(DOWN_SECONDS > 0 && DOWN_SECONDS <= 1.5, "going down and coming up are quick, but seen");
  const meadow = lushMeadow();
  const rabbits = createRabbits(meadow, { seed: 13 });
  // By id: ticks asleep out of sight in a row, the sleeps it slept, and the ticks it has stood at its burrow showing.
  const hidden = new Map<number, number>();
  const sleeps = new Map<number, number>();
  const showing = new Map<number, number>();
  let cameUp = 0;
  run(
    meadow,
    rabbits,
    12 * MINUTE,
    () => {
      for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
        const id = rabbits.id[rabbit]!;
        const under = rabbits.under[rabbit]!;
        assert.ok(under >= 0 && under <= 1);
        if (under > 0) assert.ok(rabbits.home[rabbit]! >= 0, "only a rabbit with a burrow goes down into one");
        if (under > 0) {
          const burrow = meadow.burrows[rabbits.home[rabbit]!]!;
          assert.ok(Math.hypot(burrow.x - rabbits.x[rabbit]!, burrow.y - rabbits.y[rabbit]!) < 0.05, "down its own burrow");
        }
        if (under === 1 && rabbits.state[rabbit] === SLEEPING) hidden.set(id, (hidden.get(id) ?? 0) + 1);
        else if ((hidden.get(id) ?? 0) > 0) {
          // A sleep the water hole's shower cut short, its water rising near the burrow, is no sleep: it ran from it.
          if (rabbits.flooded[rabbit] === 0) {
            assert.ok(hidden.get(id)! * TICK_SECONDS >= NIGHT_SECONDS, `it slept a good while out of sight (${hidden.get(id)! * TICK_SECONDS} s)`);
            sleeps.set(id, (sleeps.get(id) ?? 0) + 1);
          }
          hidden.set(id, 0);
        }
        if (rabbits.state[rabbit] === GRAZING && (sleeps.get(id) ?? 0) > 0 && rabbits.under[rabbit] === 0) cameUp += 1;
        // Never sitting on top of its burrow: at it and not hopping, it is going down, down, or coming up.
        const home = rabbits.home[rabbit]!;
        const at = home >= 0 && Math.hypot(meadow.burrows[home]!.x - rabbits.x[rabbit]!, meadow.burrows[home]!.y - rabbits.y[rabbit]!) < 0.05;
        const resting = rabbits.state[rabbit] === SLEEPING || rabbits.state[rabbit] === RESTING;
        if (at && resting && rabbits.hop[rabbit] === 0 && under === 0) showing.set(id, (showing.get(id) ?? 0) + 1);
        else showing.set(id, 0);
        assert.ok((showing.get(id) ?? 0) <= 2, `rabbit ${id} never sits on top of its burrow`);
      }
    },
    0.9,
  );
  assert.ok(sleeps.size >= 1, "rabbits slept down in their burrows");
  assert.ok(cameUp > 0, "and came back up to graze");
});

// Water rising round a rabbit: each second a pour of rain at (x, y) beside it, as her rain kept up floods the low ground.
function floodBeside(meadow: Meadow, x: number, y: number): (tick: number) => void {
  return (tick) => {
    if (tick % SECOND === 0) meadow.rain(x, y);
  };
}

test("the flood: water rising beside a rabbit sends it hopping away from it, gently, to dry and higher ground", () => {
  const meadow = lushMeadow(7, { hole: false });
  const rabbits = createRabbits(meadow, { seed: 14 });
  // A little hill a few cells off on the far side from the water.
  for (let k = 0; k < 3; k += 1) assert.ok(meadow.raise(28.5, 24.5), "raised");
  const rabbit = rabbits.crowdIn(24.5, 24.5);
  const id = rabbits.id[rabbit]!;
  const [fromX, fromY] = [22.5, 24.5];
  const startAway = Math.hypot(rabbits.x[rabbit]! - fromX, rabbits.y[rabbit]! - fromY);
  const startHeight = meadow.heightAt(rabbits.x[rabbit]!, rabbits.y[rabbit]!);
  const flood = floodBeside(meadow, fromX, fromY);
  let fled = 0;
  let settledAt: [number, number] | undefined;
  let wet = 0;
  run(meadow, rabbits, 40 * SECOND, (tick) => {
    flood(tick);
    assert.equal(rabbits.count, 1, "it stays in the forest: there is dry ground to run to");
    assert.equal(rabbits.id[0], id);
    rabbits.thirst[0] = 0;
    const [x, y] = [rabbits.x[0]!, rabbits.y[0]!];
    if (rabbits.state[0] === FLEEING) {
      fled += 1;
      const step = Math.hypot(x - rabbits.lastX[0]!, y - rabbits.lastY[0]!) / TICK_SECONDS;
      assert.ok(step <= HOP_SPEED + 1e-3, "it hops, gently, no faster than it ever does");
    } else if (fled > 0 && settledAt === undefined) settledAt = [x, y];
    const shore = meadow.nearestWater(x, y);
    wet = shore !== undefined && shore.distance < 0 ? wet + 1 : 0;
    assert.ok(wet <= 2 * SECOND, "never left standing in the water");
  }, 0.9);
  assert.ok(meadow.pools.length > 0, "the water rose");
  assert.ok(fled > 0, "it ran from the rising water");
  assert.ok(settledAt !== undefined, "and stopped once out of its way");
  const [x, y] = settledAt;
  assert.ok(Math.hypot(x - fromX, y - fromY) > startAway + 1.5, `away from the water (${startAway.toFixed(1)} to ${Math.hypot(x - fromX, y - fromY).toFixed(1)} cells)`);
  assert.ok(meadow.depth[Math.floor(y) * meadow.size + Math.floor(x)]! < 0.04, "on dry ground");
  assert.ok(meadow.heightAt(x, y) > startHeight, `on higher ground (${startHeight.toFixed(2)} to ${meadow.heightAt(x, y).toFixed(2)})`);
  assert.notEqual(rabbits.state[0], LEAVING, "it never left: unharmed, it grazes on");
});

test("the flood: a rabbit asleep in its burrow comes up and runs from water rising round it", () => {
  const meadow = lushMeadow(7, { hole: false });
  while (meadow.ticks < (DAY_SECONDS + DUSK_SECONDS) * SECOND) meadow.tick();
  const rabbits = createRabbits(meadow, { seed: 15 });
  assert.ok(meadow.dig(24.5, 24.5), "a burrow");
  const rabbit = rabbits.crowdIn(24.5, 24.5);
  rabbits.home[rabbit] = 0;
  run(meadow, rabbits, 3 * SECOND, () => {}, 0.9);
  assert.equal(rabbits.state[0], SLEEPING, "asleep");
  assert.equal(rabbits.under[0], 1, "down in its burrow");
  const flood = floodBeside(meadow, 22.5, 24.5);
  let fled = false;
  run(meadow, rabbits, 15 * SECOND, (tick) => {
    flood(tick);
    if (rabbits.state[0] === FLEEING) {
      fled = true;
      assert.equal(rabbits.under[0], 0, "up out of its burrow");
    }
  }, 0.9);
  assert.ok(fled, "it ran from the water");
});

test("the flood: with no dry ground left in reach, a rabbit runs off by the edge of the forest, unharmed", () => {
  const meadow = lushMeadow(7, { hole: false });
  const rabbits = createRabbits(meadow, { seed: 16 });
  const edge = forestEdge(meadow.size);
  const watch = watchLeaving(rabbits);
  rabbits.crowdIn(24.5, 24.5);
  let setOff: [number, number] | undefined;
  let left = false;
  const trail: number[] = [];
  run(meadow, rabbits, 60 * SECOND, () => {
    // Rain kept up floods all the land.
    for (let cell = 0; cell < meadow.depth.length; cell += 1) meadow.depth[cell] = meadow.depth[cell]! + 0.05 * TICK_SECONDS;
    if (rabbits.count > 0) {
      rabbits.thirst[0] = 0;
      if (trail.at(-1) !== rabbits.state[0]) trail.push(rabbits.state[0]!);
      if (rabbits.state[0] === LEAVING && setOff === undefined) {
        setOff = [rabbits.x[0]!, rabbits.y[0]!];
        assert.equal(rabbits.flooded[0], 1, `run out by the flood (${trail})`);
      }
    }
    watch((_id, x, y) => {
      left = true;
      assert.ok(setOff !== undefined, "it set off before it went");
      const near = edge.nearest(x, y);
      assert.ok(Math.hypot(near.x - x, near.y - y) <= LEAVE_SPEED * TICK_SECONDS + 0.01, "out by the edge, its last hop from it");
    });
  }, 0.9);
  assert.equal(rabbits.hungry, 0, "a rabbit run out by a flood is not a hungry one");
  assert.ok(left, "it ran out of the flooded forest");
  assert.equal(rabbits.count, 0);
});

test("the flood: still water is no flood: a rabbit grazes beside a settled pool and never runs from it", () => {
  const meadow = lushMeadow(7, { hole: false });
  const rabbits = createRabbits(meadow, { seed: 17 });
  waterHole(meadow, 22.5, 24.5);
  run(meadow, rabbits, 30 * SECOND);
  assert.ok(meadow.pools.length > 0, "a pool");
  rabbits.crowdIn(24.3, 24.5);
  run(meadow, rabbits, 30 * SECOND, () => {
    rabbits.thirst[0] = 0;
    assert.notEqual(rabbits.state[0], FLEEING, "the still pool scares no one");
  }, 0.9);
});

test("ADR-0039 D5 a happy rabbit digs its burrow on the hill beside it, not the flat ground", () => {
  const meadow = lushMeadow();
  const { min, max } = meadow.glade;
  const [hillX, hillY] = [(min + max) / 2 + 1.5, (min + max) / 2 + 1.5];
  for (let tap = 0; tap < 3; tap += 1) meadow.raise(hillX, hillY);
  const rabbits = createRabbits(meadow, { seed: 13 });
  run(meadow, rabbits, 5 * MINUTE, () => {}, 0.9);
  assert.ok(meadow.burrows.length > 0, "a burrow was dug");
  const first = meadow.burrows[0]!;
  assert.ok(Math.hypot(first.x - hillX, first.y - hillY) < 1.5, `on the hill (${first.x.toFixed(2)}, ${first.y.toFixed(2)})`);
});

// The fourth round's capture (increment_d1f69972fc8d): with no hill raised, the burrow still goes on higher ground, the
// glade's own natural rise, wherever in the glade the rabbit was when it grew happy.
test("ADR-0039 D5 on her own forest, no hill raised, a happy rabbit digs its burrow on the glade's natural rise", () => {
  for (const seed of [7, 8]) {
    const meadow = lushMeadow(seed, { hole: false });
    const { min, max } = meadow.glade;
    waterHole(meadow, max - 3, min + 2);
    const heights: number[] = [];
    for (let y = min + 0.5; y < max; y += 1) for (let x = min + 0.5; x < max; x += 1) heights.push(meadow.heightAt(x, y));
    heights.sort((a, b) => a - b);
    const median = heights[Math.floor(heights.length / 2)]!;
    const rabbits = createRabbits(meadow, { seed: 13 });
    run(meadow, rabbits, 5 * MINUTE, () => {}, 0.9);
    assert.ok(meadow.burrows.length > 0, `seed ${seed}: a burrow was dug`);
    for (const burrow of meadow.burrows) {
      const at = meadow.heightAt(burrow.x, burrow.y);
      assert.ok(at >= median + 0.25, `seed ${seed}: the burrow at (${burrow.x.toFixed(1)}, ${burrow.y.toFixed(1)}) is on the rise (${at.toFixed(2)} against the glade's middling ${median.toFixed(2)})`);
    }
  }
});

// ADR-0046 D1: the river is there from the start, in reach of where she starts, so however late in an ordinary game she first
// switches the rain on, no rabbit goes thirsty.
test("ADR-0046 D1 by the river: a first rabbit comes in good time and drinks from it before any rain, none goes thirsty, and more come and breed", () => {
  for (const seed of [1, 7, 9]) {
    const meadow = createMeadow({ seed, size: FOREST_SIZE });
    const rabbits = createRabbits(meadow, { seed });
    const { min } = meadow.glade;
    const seen = new Set<number>();
    let [first, greenings, waited, drank, born] = [-1, 0, 0, 0, 0];
    let river = 0;
    for (let tick = 0; tick < 8 * MINUTE; tick += 1) {
      const seconds = tick / SECOND;
      if (seconds >= 5 + greenings * 20) {
        meadow.green(min + 1.2 + ((greenings * 3.7) % 7.5), min + 1.2 + ((greenings * 2.3) % 7.5));
        greenings += 1;
      }
      if (seconds >= 150 && (seconds - 150) % 120 === 0) meadow.switchTo("rain");
      if (seconds >= 150 && (seconds - 150) % 120 === 45) meadow.switchTo("clear");
      meadow.tick();
      rabbits.tick();
      for (let rabbit = 0; rabbit < rabbits.count; rabbit += 1) {
        if (first < 0) first = seconds;
        if (!seen.has(rabbits.id[rabbit]!) && rabbits.grown[rabbit]! < 1) born += 1;
        seen.add(rabbits.id[rabbit]!);
        assert.notEqual(rabbits.state[rabbit], LEAVING, `seed ${seed}: none wanders off (rabbit ${rabbits.id[rabbit]} at ${seconds} s)`);
        if (rabbits.state[rabbit] === THIRSTY) waited += 1;
        if (rabbits.state[rabbit] === DRINKING) drank += 1;
        const { away, half } = meadow.river!.near(rabbits.x[rabbit]!, rabbits.y[rabbit]!);
        if (rabbits.state[rabbit] === DRINKING && rabbits.drinking[rabbit] === 1 && seconds < 150) river = Math.max(river, away < half + 1.5 ? 1 : 0);
      }
    }
    assert.ok(first >= 0 && first < 30, `seed ${seed}: the first comes soon after she first greens (${first} s)`);
    assert.ok(river === 1, `seed ${seed}: it drinks at the river, before any rain`);
    assert.ok(waited === 0 && drank > 0, `seed ${seed}: and none goes thirsty (${waited})`);
    assert.ok(born > 0, `seed ${seed}: and they have babies`);
  }
});
