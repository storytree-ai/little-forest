import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ } from "@little-forest/meadow/clock";
import { DAY_SECONDS } from "@little-forest/meadow/day";
import { createMeadow, type Meadow, TREE } from "@little-forest/meadow/meadow";

import { CARRYING, CUBS, DASH_SPEED, DASHING, DENNED, FOX_COMES, FOX_LEAVES, type Foxes, createFoxes, GIVE_AFTER, HOLDING, HUNGRY_AFTER, POUNCING, SEARCHING, STALK_SPEED, TROT_SPEED, WARN_SECONDS, WATCHING } from "./foxes.ts";
import { CAUGHT, createRabbits, GRAZING, type Rabbits, SHELTERING, WARY } from "./rabbits.ts";

const SECOND = TICK_HZ;
const MINUTE = 60 * SECOND;

interface Den {
  meadow: Meadow;
  rabbits: Rabbits;
  foxes: Foxes;
}

// An open glade, all lush and nothing to hide in, with this many grown rabbits grazing in it.
function open(many: number, { story = true, seed = 7, spread = 1.6 } = {}): Den {
  const meadow = createMeadow({ seed, growing: false, flowering: false, landWater: false, drying: false });
  const rabbits = createRabbits(meadow, { seed: 3 });
  const foxes = createFoxes(meadow, rabbits, { seed: 3, story });
  const { min } = meadow.glade;
  for (let k = 0; k < many; k += 1) rabbits.crowdIn(min + 2.5 + (k % 4) * spread, min + 2.5 + Math.floor(k / 4) * spread);
  return { meadow, rabbits, foxes };
}

// The glade kept lush and the rabbits watered by hand, so only the foxes change their numbers.
function run({ meadow, rabbits, foxes }: Den, ticks: number, watch: (tick: number) => void | boolean = () => {}): boolean {
  for (let tick = 0; tick < ticks; tick += 1) {
    meadow.tick();
    meadow.ground.fill(1);
    meadow.grass.fill(0.9);
    rabbits.thirst.fill(0);
    rabbits.tick();
    foxes.tick();
    if (watch(tick) === true) return true;
  }
  return false;
}

const states = (rabbits: Rabbits): number[] => Array.from(rabbits.state.slice(0, rabbits.count));

test("ADR-0051 D3 a fox's ordinary pace is slower, but its chase stays quick", () => {
  assert.equal(STALK_SPEED, 1.2, "was 1.5 cells a second");
  assert.equal(TROT_SPEED, 1.75, "was 2.2 cells a second");
  assert.equal(DASH_SPEED, 5.6, "the frightened chase stays 5.6 cells a second");
  assert.ok(DASH_SPEED > 3 * TROT_SPEED);
});

test("4.1 no fox comes while the rabbits are few, and a family dens near them, out of her sight, once there are many", () => {
  const few = open(FOX_COMES - 1);
  run(few, 5 * MINUTE, () => assert.equal(few.foxes.foxes.length, 0));
  const many = open(FOX_COMES);
  assert.ok(run(many, MINUTE, () => many.foxes.foxes.length > 0), "they come");
  const [fox] = many.foxes.foxes;
  const { x, y } = fox!.den;
  const { focus } = many.meadow;
  const [across, down] = [Math.abs(x - focus.x - (y - focus.y)) * Math.SQRT1_2, Math.abs(x - focus.x + (y - focus.y)) * Math.SQRT1_2];
  assert.ok(across > 12 || down > 10, `the den was made out of her sight (${across.toFixed(1)}, ${down.toFixed(1)})`);
  assert.ok(Math.hypot(x - focus.x, y - focus.y) < 18, "and near where the food is");
  assert.equal(fox!.cubs.length, CUBS);
  assert.ok(FOX_COMES >= 6 && FOX_COMES <= 8);
});

test("4.2 the rabbits warn before every hunt: they stop and stare at the fox, and only then does it run", () => {
  const den = open(9, { story: false });
  const { rabbits, foxes } = den;
  let [warned, hunts, wary] = [0, 0, new Set<number>()];
  run(den, 16 * MINUTE, () => {
    const fox = foxes.foxes[0];
    if (fox === undefined) return;
    if (fox.state === WATCHING) {
      warned += 1;
      for (let k = 0; k < rabbits.count; k += 1) {
        if (rabbits.state[k] !== WARY) continue;
        // One noticing it now has stopped where its last hop left it.
        if (wary.has(rabbits.id[k]!)) assert.deepEqual([rabbits.x[k], rabbits.y[k]], [rabbits.lastX[k], rabbits.lastY[k]], "it freezes");
        wary.add(rabbits.id[k]!);
        const to = Math.atan2(fox.y - rabbits.y[k]!, fox.x - rabbits.x[k]!);
        assert.ok(Math.cos(to - rabbits.heading[k]!) > 0.99, "and stares at the fox");
      }
    } else if (fox.state === DASHING) {
      if (warned > 0) {
        hunts += 1;
        assert.ok(wary.size > 0 && warned >= WARN_SECONDS * SECOND - 1, `a warning first (${warned} ticks)`);
      }
      [warned, wary] = [0, new Set()];
    }
  });
  assert.ok(hunts >= 2, `more than one hunt (${hunts})`);
});

test("4.3 a rabbit in the open is caught, lies still, and is carried off to the den", () => {
  const den = open(9, { story: false });
  const { rabbits, foxes } = den;
  let prey = -1;
  let carried = 0;
  run(den, 4 * MINUTE, () => {
    const k = states(rabbits).indexOf(CAUGHT);
    if (k < 0) return prey >= 0;
    if (prey < 0) prey = rabbits.id[k]!;
    assert.equal(rabbits.id[k], prey);
    assert.equal(rabbits.hop[k], 0, "it is still");
    const fox = foxes.foxes[0]!;
    if (fox.state === CARRYING) {
      carried += 1;
      assert.ok(Math.hypot(rabbits.x[k]! - fox.x, rabbits.y[k]! - fox.y) < 0.8 && rabbits.aloft[k]! > 0, "in its mouth");
    }
  });
  assert.ok(carried > SECOND, "carried off");
  assert.equal(rabbits.count, 8, "one fewer");
  assert.ok(!rabbits.id.slice(0, rabbits.count).includes(prey));
});

// Trees all over the glade, so every rabbit has cover near.
function wooded(den: Den): Den {
  const { min } = den.meadow.glade;
  for (let j = 0; j < 4; j += 1) for (let i = 0; i < 4; i += 1) den.meadow.plant(min + 1.6 + i * 2.2, min + 1.6 + j * 2.2, TREE);
  return den;
}

test("4.4 cover near by saves most rabbits: they reach a bush, a tree or a burrow, and the fox goes home with nothing; now and then one freezes, and is caught", () => {
  const den = wooded(open(12, { story: false }));
  const { rabbits, foxes } = den;
  let [hidden, before, frozen] = [0, DENNED as number, false];
  // How each hunt that ran at a rabbit ended, in turn.
  const caught: boolean[] = [];
  run(den, 25 * MINUTE, () => {
    const fox = foxes.foxes[0];
    if (fox === undefined) return;
    if (fox.state === DASHING) {
      const prey = rabbits.indexOf(fox.prey);
      if (before !== DASHING) frozen = rabbits.state[prey] === WARY;
      if (frozen) assert.deepEqual([rabbits.x[prey], rabbits.y[prey]], [rabbits.lastX[prey], rabbits.lastY[prey]], "one frozen stays where it is");
      hidden = Math.max(hidden, Array.from(rabbits.covered.slice(0, rabbits.count)).reduce((a, b) => a + b, 0));
    }
    if (fox.state !== before && (fox.state === SEARCHING || fox.state === HOLDING)) {
      caught.push(fox.state === HOLDING);
      assert.equal(fox.state === HOLDING, frozen, "only one frozen is caught");
    }
    before = fox.state;
  });
  const took = caught.filter(Boolean).length;
  assert.ok(hidden >= 3, "they hid");
  assert.ok(took >= 1, `one is caught now and then (${took} of ${caught.length})`);
  assert.ok(took <= caught.length / 2, `and most hunts catch nothing (${took} of ${caught.length})`);
  assert.equal(caught[0], false, "nor does the first");
  assert.ok(caught.every((catches, k) => !catches || !caught[k - 1]), "nor two in a row");
  assert.equal(rabbits.count, 12 - took);
});

test("4.5 a fox hunts only when it is hungry, which is not often", () => {
  const den = open(12, { story: false });
  const { rabbits, foxes } = den;
  const caught: number[] = [];
  let last = rabbits.count;
  run(den, 25 * MINUTE, (tick) => {
    const fox = foxes.foxes[0];
    if (fox !== undefined && [WATCHING, DASHING, POUNCING].includes(fox.state as 3)) assert.ok(fox.hunger >= HUNGRY_AFTER, "hungry");
    if (rabbits.count < last) caught.push(tick);
    last = rabbits.count;
  });
  assert.ok(caught.length >= 2, `it caught some (${caught.length})`);
  for (let k = 1; k < caught.length; k += 1) assert.ok(caught[k]! - caught[k - 1]! >= HUNGRY_AFTER * SECOND, "a long while apart");
});

test("4.6 when the rabbits are few the foxes leave, cubs and all, and never take the last of them", () => {
  const den = open(FOX_COMES, { story: false });
  const { rabbits, foxes } = den;
  let came = false;
  assert.ok(run(den, 40 * MINUTE, () => ((came ||= foxes.foxes.length > 0), came && foxes.foxes.length === 0)), "they left");
  assert.equal(rabbits.count, FOX_LEAVES);
  run(den, 10 * MINUTE, () => assert.equal(foxes.foxes.length, 0, "and stay away"));
  assert.equal(rabbits.count, FOX_LEAVES);
});

test("4.7 a fox never starts a hunt in the rain, and rain calls one off", () => {
  const den = open(9, { story: false });
  den.meadow.switchTo("rain");
  run(den, 6 * MINUTE, () => assert.ok(den.foxes.foxes.every((fox) => fox.state === DENNED)));
  assert.equal(den.rabbits.count, 9);
  const other = open(9, { story: false });
  assert.ok(run(other, 5 * MINUTE, () => other.foxes.foxes[0]?.state === WATCHING));
  other.meadow.switchTo("rain");
  run(other, 40 * SECOND);
  assert.equal(other.foxes.foxes[0]!.state, DENNED);
  assert.equal(other.rabbits.count, 9);
});

// The first hunt of a forest, up to where it waits for her tap; the phases it went through.
function toAsking(den: Den): string[] {
  const phases: string[] = [];
  assert.ok(
    run(den, 5 * MINUTE, () => {
      const phase = den.foxes.scene?.phase;
      if (phase !== undefined && phases.at(-1) !== phase) phases.push(phase);
      return phase === "ask";
    }),
    `it comes to the asking (${phases.join(" ")})`,
  );
  return phases;
}

function toEnd(den: Den, phases: string[] = []): string[] {
  assert.ok(
    run(den, MINUTE, () => {
      const phase = den.foxes.scene?.phase;
      if (phase !== undefined && phases.at(-1) !== phase) phases.push(phase);
      return phase === undefined;
    }),
    "it ends",
  );
  return phases;
}

const WHOLE = ["warning", "hunt", "caught", "carry", "drop", "cubs", "ask", "give", "take", "thanks", "others"];

test("4.8 the first fox comes with its scene: dropped before the den, given to the cubs at her tap, and play goes on", () => {
  const den = open(9);
  const phases = toAsking(den);
  const { rabbits, foxes } = den;
  const k = states(rabbits).indexOf(CAUGHT);
  const { x, y } = foxes.foxes[0]!.den;
  assert.equal(rabbits.aloft[k], 0, "the rabbit lies on the ground");
  assert.ok(Math.hypot(rabbits.x[k]! - x, rabbits.y[k]! - y) < 4, "just before the den");
  assert.ok(foxes.foxes[0]!.cubs.every((cub) => cub.out === 1), "the cubs are out");
  assert.equal(foxes.give(), true, "her tap");
  assert.equal(foxes.give(), false, "once");
  toEnd(den, phases);
  assert.deepEqual(phases, WHOLE);
  assert.equal(rabbits.count, 8, "the cubs have it");
  run(den, 10 * SECOND);
  assert.ok(states(rabbits).includes(GRAZING) && !states(rabbits).includes(WARY), "the others nibble, safe");
});

test("4.8 the scene comes soon, and is seen through, where every rabbit has cover near", () => {
  const den = wooded(open(9));
  assert.deepEqual(toEnd(den, toAsking(den)), WHOLE);
  assert.equal(den.rabbits.count, 8);
});

test("4.8 with no tap the scene waits a while and then ends by itself", () => {
  const den = open(9);
  toAsking(den);
  let waited = 0;
  run(den, MINUTE, () => {
    waited += 1;
    return den.foxes.scene?.phase !== "ask";
  });
  assert.ok(Math.abs(waited - GIVE_AFTER * SECOND) <= 2, `it waited (${waited / SECOND} s)`);
  toEnd(den);
  assert.equal(den.rabbits.count, 8);
});

test("4.8 once per forest: later hunts have none, a start-over has it again; a tap outside the asking does nothing", () => {
  const den = open(12);
  assert.equal(den.foxes.give(), false);
  toAsking(den);
  toEnd(den);
  let took = 0;
  let last = den.rabbits.count;
  run(den, 14 * MINUTE, () => {
    assert.equal(den.foxes.scene, undefined);
    assert.equal(den.foxes.give(), false);
    if (den.rabbits.count < last) took += 1;
    last = den.rabbits.count;
  });
  assert.ok(took >= 1, "it hunted again, with no scene");
  den.foxes.reset(9);
  assert.equal(den.foxes.foxes.length, 0);
  const { min } = den.meadow.glade;
  den.rabbits.reset(9);
  for (let k = 0; k < 9; k += 1) den.rabbits.crowdIn(min + 2.5 + (k % 4) * 1.6, min + 2.5 + Math.floor(k / 4) * 1.6);
  // On to the next morning, if this was the end of the day.
  toAskingLate(den);
});

function toAskingLate(den: Den): void {
  assert.ok(run(den, (DAY_SECONDS + 300) * SECOND, () => den.foxes.scene?.phase === "ask"), "the scene again");
}

test("4.8 the scene waits till she can watch it", () => {
  const meadow = createMeadow({ seed: 7, growing: false, flowering: false, landWater: false, drying: false });
  const rabbits = createRabbits(meadow, { seed: 3 });
  let free = false;
  const foxes = createFoxes(meadow, rabbits, { seed: 3, audience: () => free });
  const { min } = meadow.glade;
  for (let k = 0; k < 9; k += 1) rabbits.crowdIn(min + 2.5 + (k % 4) * 1.6, min + 2.5 + Math.floor(k / 4) * 1.6);
  const den = { meadow, rabbits, foxes };
  run(den, 3 * MINUTE, () => assert.equal(foxes.scene, undefined));
  assert.equal(rabbits.count, 9, "and no fox hunts before it");
  free = true;
  toAsking(den);
});

test("4.9 a frightened rabbit loses nothing by it: it comes out again, no hungrier or thirstier", () => {
  const den = open(9, { story: false });
  const { rabbits, foxes } = den;
  assert.ok(run(den, 4 * MINUTE, () => foxes.foxes[0]?.state === CARRYING));
  assert.ok(states(rabbits).includes(SHELTERING), "they hid");
  run(den, 30 * SECOND);
  assert.ok(states(rabbits).every((state) => state !== WARY && state !== SHELTERING), "out again");
  assert.equal(rabbits.hungry, 0);
});
