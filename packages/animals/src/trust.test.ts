import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { DAY_SECONDS, DUSK_SECONDS } from "@little-forest/meadow/day";
import { createMeadow, GRASS_FLOOR, type Meadow } from "@little-forest/meadow/meadow";

import {
  BONDED,
  CAUGHT,
  COMING,
  createRabbits,
  CURIOUS,
  FLEEING,
  GRAZING,
  HOP_SPEED,
  HUNGRY,
  FLOPS,
  LEAPS,
  LEAVING,
  NEARBY,
  NOTICES,
  type Rabbits,
  RESTING,
  RUBS,
  SHELTERING,
  SLEEPING,
  SNIFFS,
  STANDS_UP,
  STARTLED,
  THIRSTY,
  TRUST_STEPS,
  TRUSTING,
  WARY,
  WATCHING,
  WITH_HER,
} from "./rabbits.ts";

// How the rabbits behave toward her (contracts 3.7 to 3.11; ADR-0047 D4 to D7; Mick, voice.note_47696c70c71d: "I imagine the
// rabbits run away from her to start with as that would be natural").

const SECOND = TICK_HZ;
const MINUTE = 60 * SECOND;
// About as fast as she goes, in cells a second.
const WALK = 5;

interface Glade {
  meadow: Meadow;
  rabbits: Rabbits;
  her: { x: number; y: number };
  middle: number;
}

// A lush glade, no water of the land's own, with rabbits at these places from its middle, and her standing at `from`.
function glade(at: readonly (readonly [number, number])[], from: readonly [number, number] = [0, 0], trust = 0): Glade {
  const meadow = createMeadow({ seed: 7, growing: false, flowering: false, landWater: false });
  meadow.ground.fill(1);
  for (let cell = 0; cell < meadow.grass.length; cell += 1) meadow.grass[cell] = meadow.capacity(cell);
  const middle = meadow.size / 2;
  const her = { x: middle + from[0], y: middle + from[1] };
  const rabbits = createRabbits(meadow, { seed: 3, her: () => her, trust });
  for (const [x, y] of at) rabbits.crowdIn(middle + x, middle + y);
  return { meadow, rabbits, her, middle };
}

// Runs on, the rabbits watered and the grass kept by hand, until `watch` says to stop: the ticks it took, or -1.
function run({ meadow, rabbits }: Glade, ticks: number, watch: (tick: number) => boolean | void = () => {}, dry = false): number {
  for (let tick = 0; tick < ticks; tick += 1) {
    meadow.tick();
    if (!dry) rabbits.thirst.fill(0);
    rabbits.tick();
    if (watch(tick) === true) return tick;
  }
  return -1;
}

// She walks to this place from the middle, and the rabbits see her come.
function walk(g: Glade, x: number, y: number, watch: () => void = () => {}): void {
  const [toX, toY] = [g.middle + x, g.middle + y];
  for (let away = Infinity; away > 0; ) {
    away = Math.hypot(toX - g.her.x, toY - g.her.y);
    const share = away === 0 ? 0 : Math.min(1, (WALK * TICK_SECONDS) / away);
    [g.her.x, g.her.y] = [g.her.x + (toX - g.her.x) * share, g.her.y + (toY - g.her.y) * share];
    if (away === 0) break;
    run(g, 1, watch);
  }
}

const all = (rabbits: Rabbits): number[] => Array.from({ length: rabbits.count }, (_, k) => k);
const off = (g: Glade, k: number): number => Math.hypot(g.rabbits.x[k]! - g.her.x, g.rabbits.y[k]! - g.her.y);
const states = (rabbits: Rabbits): number[] => Array.from(rabbits.state.slice(0, rabbits.count));
const speed = (rabbits: Rabbits, k: number): number => Math.hypot(rabbits.x[k]! - rabbits.lastX[k]!, rabbits.y[k]! - rabbits.lastY[k]!) / TICK_SECONDS;
const wary = TRUST_STEPS[CURIOUS]!;
const facesHer = (g: Glade, k: number): boolean => Math.cos(g.rabbits.heading[k]! - Math.atan2(g.her.y - g.rabbits.y[k]!, g.her.x - g.rabbits.x[k]!)) > 0.99;

test("3.7 as she walks up, a rabbit runs a little way, then freezes and watches her", () => {
  const g = glade([[0, 0]], [-7, 0]);
  const { rabbits } = g;
  run(g, 1);
  let [fastest, ran] = [0, false];
  walk(g, -1, 0, () => {
    fastest = Math.max(fastest, speed(rabbits, 0));
    ran ||= rabbits.state[0] === STARTLED;
  });
  assert.ok(ran, "it runs");
  assert.ok(fastest > 1.5 * HOP_SPEED, `faster than it grazes (${fastest})`);
  assert.ok(run(g, 3 * SECOND, () => rabbits.state[0] === WATCHING) >= 0, "and stops");
  assert.ok(off(g, 0) > 1.5 && off(g, 0) < 7, `a little way off (${off(g, 0)})`);
  const [x, y] = [rabbits.x[0], rabbits.y[0]];
  run(g, Math.floor((wary.watches - 0.3) * SECOND), () => {
    assert.equal(rabbits.state[0], WATCHING);
    assert.deepEqual([rabbits.x[0], rabbits.y[0]], [x, y], "still");
    assert.ok(facesHer(g, 0), "watching her");
  });
});

test("3.7 one far from her takes no notice, and a young one lets her nearer", () => {
  const far = glade([[4, 4]], [-7, -4]);
  walk(far, -4, -4, () => assert.notEqual(far.rabbits.state[0], STARTLED));
  const near = (grown: number): number => {
    const g = glade([[2, 0]], [-6, 0]);
    g.rabbits.grown[0] = grown;
    let at = Infinity;
    walk(g, 1.8, 0, () => {
      if (at === Infinity && g.rabbits.state[0] === STARTLED) at = off(g, 0);
    });
    return at;
  };
  assert.ok(near(0) < near(1) - 0.5, `the young one bolts later (${near(0)}, ${near(1)})`);
});

test("3.8 the first time she stands still, one creeps up within several seconds: nearer, a stop, and nearer again", () => {
  for (const at of [[[3, 1], [-4, 3], [2, -4]], [[5, 5]]] as const) {
    const g = glade(at, [-6, -6]);
    const { rabbits } = g;
    run(g, 1);
    walk(g, 0, 0);
    let [stops, before] = [0, 0];
    const took = run(g, 20 * SECOND, () => {
      assert.ok(states(rabbits).filter((state) => state === COMING || state === WITH_HER).length <= 1, "one at a time");
      const comer = states(rabbits).indexOf(COMING);
      if (comer >= 0) {
        const now = speed(rabbits, comer);
        if (now === 0 && before > 0) stops += 1;
        if (now === 0) assert.ok(facesHer(g, comer), "it watches her as it stops");
        before = now;
      }
      return states(rabbits).includes(WITH_HER);
    });
    assert.ok(took >= 0 && took <= 10 * SECOND, `there in ${took / SECOND} s`);
    assert.ok(stops >= 1, "it stopped on its way");
    const k = states(rabbits).indexOf(WITH_HER);
    assert.ok(off(g, k) <= wary.near + 0.3 && off(g, k) > 1, `near her, not yet right up to her (${off(g, k)})`);
    assert.ok(run(g, MINUTE, () => rabbits.state[k] === GRAZING) >= 0, "and by and by it goes back to its grass");
  }
});

test("3.8 a young one comes first", () => {
  const g = glade([[2.5, 0], [-3.5, 0]]);
  g.rabbits.grown[1] = 0;
  run(g, 5 * SECOND, () => states(g.rabbits).includes(COMING));
  assert.equal(g.rabbits.state[1], COMING);
});

test("3.8 a sudden move sends it back, and it comes again when she is still", () => {
  const g = glade([[3, 0]]);
  const { rabbits } = g;
  assert.ok(run(g, 20 * SECOND, () => rabbits.state[0] === WITH_HER) >= 0);
  const was = off(g, 0);
  walk(g, -0.5, 0);
  assert.equal(rabbits.state[0], STARTLED);
  run(g, 5 * SECOND, () => rabbits.state[0] === WATCHING);
  assert.ok(off(g, 0) > was + 1, "sent back");
  assert.ok(run(g, 15 * SECOND, () => rabbits.state[0] === WITH_HER) >= 0, "and here again");
});

test("3.9 trust only grows: by her standing still near them, never by a startle, and not with none near", () => {
  const g = glade([[2, 0], [-3, 1], [0, 4]]);
  const { rabbits } = g;
  assert.equal(rabbits.trust, 0, "a new forest starts wary");
  let last = 0;
  let startles = 0;
  const watch = (): void => {
    assert.ok(rabbits.trust >= last, `never less (${last}, ${rabbits.trust})`);
    last = rabbits.trust;
    if (states(rabbits).includes(STARTLED)) startles += 1;
  };
  run(g, 20 * SECOND, watch);
  assert.ok(last > 10, `it has grown (${last})`);
  for (let k = 0; k < 12; k += 1) {
    walk(g, 4 * Math.cos(k * 2), 4 * Math.sin(k * 2), watch);
    run(g, 2 * SECOND, watch);
  }
  assert.ok(startles > 0, "startled again and again");
  const alone = glade([]);
  run(alone, MINUTE);
  assert.equal(alone.rabbits.trust, 0);
  rabbits.reset(4);
  assert.equal(rabbits.trust, 0, "a forest started over is wary again");
});

test("3.9 no trust is held by a single rabbit: those that earned it gone, one newly come trusts her as they did", () => {
  const g = glade([[2, 0], [-2, 1]], [0, 0], TRUST_STEPS[BONDED]!.from - 5);
  const { rabbits } = g;
  assert.ok(run(g, MINUTE, () => rabbits.trust >= TRUST_STEPS[BONDED]!.from) >= 0, "bonded");
  while (rabbits.count > 0) rabbits.take(0);
  rabbits.crowdIn(g.middle + 4, g.middle + 1);
  walk(g, -1, 0, () => assert.notEqual(rabbits.state[0], STARTLED, "it does not run from her"));
  assert.ok(run(g, 8 * SECOND, () => rabbits.state[0] === WITH_HER) >= 0, "but hops over");
  // And by turns: no one of them is always the one by her.
  const h = glade([[2, 0], [-2, 1], [0, 3], [3, 3], [-3, -2]], [0, 0], TRUST_STEPS[BONDED]!.from);
  const came = new Set<number>();
  run(h, 4 * MINUTE, () => all(h.rabbits).forEach((k) => h.rabbits.state[k] === WITH_HER && came.add(h.rabbits.id[k]!)));
  assert.equal(came.size, 5, "each comes to her in its turn");
});

test("3.10 with some trust they graze round her feet", () => {
  const places = [[4, 0], [-4, 1], [0, 5], [5, 4]] as const;
  const eating = (trust: number): number => {
    const g = glade(places, [0, 0], trust);
    let near = 0;
    run(g, 30 * SECOND, () => {
      for (const k of all(g.rabbits)) if (g.rabbits.munching[k] === 1 && off(g, k) < 2.7) near += 1;
    });
    return near / SECOND;
  };
  const [before, after] = [eating(0), eating(TRUST_STEPS[NEARBY]!.from)];
  assert.ok(after > 30 && after > 2 * before, `rabbit-seconds of grazing round her: ${before} wary, ${after} trusting a little`);
  // They eat what is there: with all the grass round her gone they graze elsewhere, none stuck.
  const bare = glade(places, [0, 0], TRUST_STEPS[NEARBY]!.from);
  for (let y = -3; y < 3; y += 1) for (let x = -3; x < 3; x += 1) bare.meadow.grass[(bare.middle + y) * bare.meadow.size + bare.middle + x] = GRASS_FLOOR;
  let fed = 0;
  run(bare, 20 * SECOND, () => {
    for (const k of all(bare.rabbits)) if (bare.rabbits.munching[k] === 1 && off(bare, k) > 2.5) fed += 1;
  });
  assert.ok(fed > 0);
});

test("3.10 trusting, one comes right up to her", () => {
  const g = glade([[4, 0]], [0, 0], TRUST_STEPS[TRUSTING]!.from);
  assert.ok(run(g, 10 * SECOND, () => g.rabbits.state[0] === WITH_HER) >= 0);
  assert.ok(off(g, 0) < 0.9 && off(g, 0) > 0.3, `beside her (${off(g, 0)})`);
});

test("3.10 bonded, they hop over when she arrives, not one runs, and they stay by her", () => {
  const g = glade([[3, 0], [4, 3], [2, -4], [5, 1]], [-7, 0], TRUST_STEPS[BONDED]!.from);
  const { rabbits } = g;
  const calm = (): void => assert.ok(!states(rabbits).includes(STARTLED), "none runs from her");
  run(g, 1);
  walk(g, 1, 0, calm);
  const took = run(g, 8 * SECOND, () => states(rabbits).filter((state) => state === WITH_HER).length >= 2);
  assert.ok(took >= 0, "two or more by her soon after she stops");
  const by = all(rabbits).filter((k) => rabbits.state[k] === WITH_HER);
  for (const k of by) for (const j of by) if (j !== k) assert.ok(Math.hypot(rabbits.x[k]! - rabbits.x[j]!, rabbits.y[k]! - rabbits.y[j]!) > 0.4, "side by side, never in one another");
  let stayed = 0;
  run(g, 10 * SECOND, () => {
    calm();
    if (by.some((k) => rabbits.state[k] === WITH_HER)) stayed += 1;
  });
  assert.equal(stayed, 10 * SECOND, "and stay");
  walk(g, -3, 3, calm);
  assert.ok(run(g, 8 * SECOND, () => states(rabbits).includes(WITH_HER)) >= 0, "and over again where she stops next");
});

test("3.10 every step is reached by standing still near them, in minutes, each after the last", () => {
  const g = glade([[2, 0], [-3, 1], [1, 4]]);
  const reached: number[] = [];
  run(g, 10 * MINUTE, (tick) => {
    g.meadow.grass.fill(0.9);
    while (reached.length < TRUST_STEPS.length && g.rabbits.trust >= TRUST_STEPS[reached.length]!.from) reached.push(tick / SECOND);
    return reached.length === TRUST_STEPS.length;
  });
  assert.equal(reached.length, TRUST_STEPS.length, `${reached}`);
  assert.ok(reached.every((at, k) => k === 0 || at > reached[k - 1]! + 10));
  assert.ok(reached.at(-1)! > 2 * 60 && reached.at(-1)! < 8 * 60, `bonded in ${reached.at(-1)} s`);
});

test("3.11 startled over and over, none grows hungry or thirsty for it, or leaves", () => {
  const g = glade([[2, 0], [-3, 1], [1, 4], [4, -3]]);
  const { rabbits } = g;
  const thirst = new Map<number, number>();
  let startled = 0;
  for (let k = 0; k < 90; k += 1) {
    walk(g, 5 * Math.cos(k * 2.4), 5 * Math.sin(k * 2.4), () => {
      g.meadow.grass.fill(0.9);
      assert.equal(rabbits.count, 4);
      for (const j of all(rabbits)) assert.ok(![HUNGRY, THIRSTY, LEAVING].includes(rabbits.state[j]! as 2));
      if (states(rabbits).includes(STARTLED)) startled += 1;
    });
  }
  assert.ok(startled > 10 * SECOND, `startled for ${startled / SECOND} s`);
  // And its thirst holds while it runs, watches, comes and sits with her.
  const h = glade([[3, 0]]);
  h.rabbits.thirst[0] = 30;
  run(h, 40 * SECOND, () => {
    const now = h.rabbits.thirst[0]!;
    if ([STARTLED, WATCHING, COMING, WITH_HER].includes(h.rabbits.state[0]! as 13)) assert.equal(now, thirst.get(0) ?? now);
    thirst.set(0, now);
  }, true);
});

test("3.11 rain comes first: one by her bolts for shelter, and none comes to her while it rains", () => {
  const g = glade([[2, 0], [-3, 1]], [0, 0], TRUST_STEPS[BONDED]!.from);
  assert.ok(run(g, 10 * SECOND, () => states(g.rabbits).includes(WITH_HER)) >= 0);
  g.meadow.switchTo("rain");
  const { trust } = g.rabbits;
  run(g, 20 * SECOND, () => assert.ok(states(g.rabbits).every((state) => state === SHELTERING)));
  assert.equal(g.rabbits.trust, trust, "nor does trust grow in it");
});

test("3.11 a flood comes first, and a fox: she cannot call them back from either", () => {
  const g = glade([[2, 0]], [0, 0], TRUST_STEPS[BONDED]!.from);
  const { rabbits, meadow } = g;
  assert.ok(run(g, 10 * SECOND, () => rabbits.state[0] === WITH_HER) >= 0);
  rabbits.beware(g.middle + 5, g.middle, 7);
  assert.equal(rabbits.state[0], WARY, "it stares at the fox");
  rabbits.bolt(g.middle + 5, g.middle);
  run(g, 5 * SECOND, () => assert.equal(rabbits.state[0], SHELTERING));
  rabbits.allClear();
  assert.ok(run(g, 30 * SECOND, () => rabbits.state[0] === WITH_HER) >= 0, "the fox gone, it comes to her again");
  assert.ok(rabbits.outside(0), "a fox may take one by her as any other");
  rabbits.caught(0);
  run(g, SECOND, () => assert.equal(rabbits.state[0], CAUGHT));

  const h = glade([[2, 0]], [0, 0], TRUST_STEPS[BONDED]!.from);
  assert.ok(run(h, 10 * SECOND, () => h.rabbits.state[0] === WITH_HER) >= 0);
  // The water rises round her feet.
  const cell = Math.floor(h.rabbits.y[0]!) * h.meadow.size + Math.floor(h.rabbits.x[0]!);
  let deep = 0;
  assert.ok(run(h, 3 * SECOND, () => {
    deep += 0.02;
    h.meadow.depth[cell] = deep;
    return h.rabbits.state[0] === FLEEING || h.rabbits.state[0] === LEAVING;
  }) >= 0, "it flees");
  assert.ok(meadow !== h.meadow);
});

test("3.11 at bedtime they go home from her to sleep, and none comes to her by night", () => {
  const g = glade([[2, 0], [-3, 1]], [0, 0], TRUST_STEPS[BONDED]!.from);
  g.meadow.dig(g.middle + 3, g.middle + 3);
  g.rabbits.home.fill(0);
  run(g, Math.ceil((DAY_SECONDS + DUSK_SECONDS) * SECOND));
  assert.deepEqual(states(g.rabbits), [SLEEPING, SLEEPING]);
});

test("3.11 told nothing of her, or while an event has her, they go about their day", () => {
  let her: { x: number; y: number } | undefined;
  const { meadow, middle } = glade([]);
  const rabbits = createRabbits(meadow, { seed: 3, her: () => her });
  rabbits.crowdIn(middle + 2, middle);
  const g = { meadow, rabbits, middle, her: { x: middle, y: middle } };
  const aside = (): void => assert.ok(states(rabbits).every((state) => state === GRAZING || state === RESTING));
  run(g, 10 * SECOND, aside);
  her = g.her;
  assert.ok(run(g, 10 * SECOND, () => rabbits.state[0] === COMING || rabbits.state[0] === WITH_HER) >= 0);
  her = undefined;
  run(g, 10 * SECOND, aside);
  assert.ok(NOTICES > 6);
});

// What each showed, tick by tick, one after another without repeats, and for how many ticks each.
function shown(g: Glade, seconds: number): Map<number, { order: number[]; ticks: Map<number, number> }> {
  const seen = new Map<number, { order: number[]; ticks: Map<number, number> }>();
  run(g, seconds * SECOND, () => {
    for (const k of all(g.rabbits)) {
      const id = g.rabbits.id[k]!;
      if (!seen.has(id)) seen.set(id, { order: [], ticks: new Map() });
      const { order, ticks } = seen.get(id)!;
      const now = g.rabbits.showing[k]!;
      if (now === 0) continue;
      assert.ok([COMING, WITH_HER].includes(g.rabbits.state[k]! as 15), "only on its way to her or by her");
      if (g.rabbits.state[k] === WITH_HER) assert.ok(facesHer(g, k));
      if (order.at(-1) !== now) order.push(now);
      ticks.set(now, (ticks.get(now) ?? 0) + 1);
    }
  });
  return seen;
}

test("3.12 curious, it stops and stands up on its back legs, on its way to her and there, and does nothing bolder", () => {
  for (const step of [CURIOUS, NEARBY]) {
    const g = glade([[4, 0]], [0, 0], TRUST_STEPS[step]!.from);
    let [onItsWay, there] = [0, 0];
    run(g, 12 * SECOND, () => {
      const { showing, state } = g.rabbits;
      assert.ok(showing[0] === 0 || showing[0] === STANDS_UP);
      if (showing[0] !== STANDS_UP) return;
      assert.equal(speed(g.rabbits, 0), 0, "standing still");
      if (state[0] === COMING) onItsWay += 1;
      else there += 1;
    });
    assert.ok(onItsWay >= 0.8 * SECOND && there >= SECOND, `up long enough to be seen (${onItsWay}, ${there} ticks)`);
  }
});

test("3.12 trusting, it sniffs her, then rubs its chin on her", () => {
  const g = glade([[4, 0]], [0, 0], TRUST_STEPS[TRUSTING]!.from);
  const { order, ticks } = shown(g, 14).get(g.rabbits.id[0]!)!;
  assert.deepEqual(order.slice(0, 2), [SNIFFS, RUBS]);
  assert.ok([...ticks.keys()].every((what) => what === SNIFFS || what === RUBS), "it neither flops nor leaps yet");
  assert.ok(ticks.get(SNIFFS)! >= 1.5 * SECOND && ticks.get(RUBS)! >= 1.5 * SECOND);
});

test("3.12 bonded, some flop on their side by her and some leap, and which does which is no rabbit's own", () => {
  const g = glade([[2, 0], [-2, 1], [0, 3], [3, 3], [-3, -2]], [0, 0], TRUST_STEPS[BONDED]!.from);
  const first = shown(g, 12);
  const did = [...first.values()].flatMap(({ order }) => order);
  assert.ok(did.includes(FLOPS) && did.includes(LEAPS), `${did}`);
  assert.ok(did.every((what) => what === FLOPS || what === LEAPS));
  const later = shown(g, 3 * 60);
  const both = [...later.values()].filter(({ order }) => order.includes(FLOPS) && order.includes(LEAPS)).length;
  assert.ok(both >= 3, `${both} of 5 did both in their turns`);
});

test("3.12 a sudden move, the rain or a fox ends what it shows at once", () => {
  const by = (trust: number, what: number): Glade => {
    const g = glade([[3, 0]], [0, 0], TRUST_STEPS[trust]!.from);
    assert.ok(run(g, 20 * SECOND, () => g.rabbits.showing[0] === what) >= 0);
    return g;
  };
  const moved = by(TRUSTING, SNIFFS);
  walk(moved, -1, 0);
  assert.deepEqual([moved.rabbits.showing[0], moved.rabbits.state[0]], [0, STARTLED]);
  const rained = by(BONDED, LEAPS);
  rained.meadow.switchTo("rain");
  run(rained, 1);
  assert.deepEqual([rained.rabbits.showing[0], rained.rabbits.state[0]], [0, SHELTERING]);
  const hunted = by(BONDED, LEAPS);
  hunted.rabbits.beware(hunted.middle + 5, hunted.middle, 7);
  run(hunted, 1);
  assert.deepEqual([hunted.rabbits.showing[0], hunted.rabbits.state[0]], [0, WARY]);
});

test("3.12 it sniffs and rubs only what it can reach: their trust growing while one is by her, it does what it came to do", () => {
  for (const step of [TRUSTING, BONDED]) {
    const g = glade([[3, 0]], [0, 0], TRUST_STEPS[step]!.from - 7);
    const seen: number[] = [];
    run(g, 40 * SECOND, () => {
      const { rabbits } = g;
      const now = rabbits.showing[0]!;
      if (now !== 0) seen.push(now);
      if (now === SNIFFS || now === RUBS) assert.ok(off(g, 0) < 0.9, `it can reach her (${off(g, 0)})`);
    });
    assert.ok(seen.includes(SNIFFS) || seen.includes(LEAPS) || seen.includes(FLOPS), "and by and by what it now trusts her to");
  }
});

test("ADR-0047 D7 one she runs after in play runs from her, however fond they are, and only that one; it loses nothing by it, and comes back", () => {
  const g = glade([[2, 0], [-2, 1]], [0, 0], TRUST_STEPS[BONDED]!.from);
  const { rabbits, her } = g;
  const [chased, other] = [rabbits.id[0]!, 1];
  const play = her as { x: number; y: number; plays?: number; works?: boolean };
  run(g, 1);
  Object.assign(play, { plays: chased, works: true });
  let [ran, otherRan] = [false, false];
  for (let tick = 0; tick < 4 * SECOND; tick += 1) {
    const away = Math.hypot(rabbits.x[0]! - her.x, rabbits.y[0]! - her.y);
    if (away > 1.2) {
      her.x += ((rabbits.x[0]! - her.x) / away) * 2.4 * TICK_SECONDS;
      her.y += ((rabbits.y[0]! - her.y) / away) * 2.4 * TICK_SECONDS;
    }
    run(g, 1);
    ran ||= rabbits.state[0] === STARTLED;
    otherRan ||= rabbits.state[other] === STARTLED;
  }
  assert.deepEqual([ran, otherRan], [true, false]);
  assert.equal(rabbits.count, 2);
  assert.equal(rabbits.id[0], chased);
  Object.assign(play, { plays: undefined, works: false });
  assert.ok(run(g, 40 * SECOND, () => rabbits.state[0] === COMING || rabbits.state[0] === WITH_HER) >= 0, "it comes to her again of its own accord");
});

test("ADR-0051 D1 their trust goes on growing while she goes about her own work near them, and not while she walks to a tap", () => {
  for (const works of [true, false]) {
    const g = glade([[4, 0], [-4, 0]], [0, -3], TRUST_STEPS[TRUSTING]!.from);
    Object.assign(g.her, { works });
    run(g, 1);
    const before = g.rabbits.trust;
    for (let tick = 0; tick < 5 * SECOND; tick += 1) {
      g.her.y += 1.2 * TICK_SECONDS;
      run(g, 1);
    }
    if (works) assert.ok(g.rabbits.trust > before + 4, `${g.rabbits.trust}`);
    else assert.equal(g.rabbits.trust, before);
  }
});
