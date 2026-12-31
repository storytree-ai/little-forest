import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { createMeadow, FLOWER, type Meadow } from "@little-forest/meadow/meadow";

import { BEE, BUTTERFLY, CIRCLING, createBees, FOND_STEPS, FORAGING, SETTLED, type BeeKind, type Bees } from "./bees.ts";
import { type Her, IDLES_AFTER } from "./fondness.ts";

// How the bees and the butterflies grow fond of her, each kind in its own steps (contract 2.4; ADR-0052 D1 to D3, D5).

const [AWAY, EASY, CIRCLES, SETTLES] = [0, 1, 2, 3];
const KINDS = [["bees", BEE], ["butterflies", BUTTERFLY]] as const;
const SECOND = TICK_HZ;
const MINUTE = 60 * SECOND;

// A glade in bloom with her in the middle of it, and four of one kind at work round her.
function among(kind: BeeKind, count = 4): { meadow: Meadow; bees: Bees; her: { x: number; y: number; works?: boolean }; tick: () => void; off: (bee: number) => number } {
  const meadow = createMeadow({ seed: 7, growing: false, flowering: false, landWater: false, drying: false });
  const middle = meadow.size / 2;
  const her = { x: middle, y: middle };
  for (let k = 0; k < 40; k += 1) {
    const [away, turn] = [0.8 + (k / 40) * 5.4, k * 2.4];
    const flower = meadow.plant(middle + away * Math.cos(turn), middle + away * Math.sin(turn), FLOWER);
    if (flower >= 0) meadow.flowerGrowth[flower] = 1;
  }
  const bees = createBees(meadow, { seed: 3, most: count, her: (): Her => her });
  for (let k = 0; k < count; k += 1) bees.kind[bees.crowdIn(middle + 4.5 * Math.cos(k * 1.6), middle + 4.5 * Math.sin(k * 1.6))] = kind;
  const off = (bee: number): number => Math.hypot(bees.x[bee]! - her.x, bees.y[bee]! - her.y);
  return { meadow, bees, her, tick: () => bees.tick(), off };
}

for (const [name, kind] of KINDS) {
  const steps = FOND_STEPS[kind];

  test(`2.4 ${name} new to her keep off her: they work the flowers further off, fly round her, and make way as she comes`, () => {
    const { bees, her, tick, off } = among(kind);
    for (let k = 0; k < 40 * SECOND; k += 1) {
      tick();
      for (let bee = 0; bee < bees.count; bee += 1) {
        assert.ok(off(bee) > steps[AWAY]!.keeps - 0.3, `${off(bee)} cells from her`);
        assert.equal(bees.state[bee], FORAGING);
      }
    }
    // She walks in among them, and stands.
    for (let k = 0; k < 2 * SECOND; k += 1) {
      her.x += 1.5 * TICK_SECONDS;
      tick();
    }
    for (let k = 0; k < 4 * SECOND; k += 1) tick();
    for (let bee = 0; bee < bees.count; bee += 1) assert.ok(off(bee) > steps[AWAY]!.keeps - 0.3, `${off(bee)} cells from her once she has come`);
  });

  test(`2.4 ${name} at ease with her go about the flowers close by her, and none comes to her yet`, () => {
    const { bees, tick, off } = among(kind);
    bees.growFond(kind, steps[EASY]!.from);
    let nearest = Infinity;
    for (let k = 0; k < 60 * SECOND; k += 1) {
      tick();
      for (let bee = 0; bee < bees.count; bee += 1) {
        nearest = Math.min(nearest, off(bee));
        assert.equal(bees.state[bee], FORAGING);
      }
    }
    assert.ok(nearest < 1.6, `${nearest}`);
  });

  test(`2.4 fonder, one of the ${name} at a time circles her and goes back to its flowers, and they take turns; as she walks it lets her be`, () => {
    const { bees, her, tick, off } = among(kind);
    bees.growFond(kind, steps[CIRCLES]!.from);
    const came = new Set<number>();
    const sides = new Set<number>();
    let circled = 0;
    for (let k = 0; k < 90 * SECOND; k += 1) {
      tick();
      const round = [...Array(bees.count).keys()].filter((bee) => bees.state[bee] === CIRCLING);
      assert.ok(round.length <= 1, "one at a time");
      assert.ok(!bees.state.includes(SETTLED), "none settles on her yet");
      for (const bee of round) {
        came.add(bees.id[bee]!);
        if (off(bee) > steps[CIRCLES]!.round + 0.3) continue;
        circled += TICK_SECONDS;
        sides.add(Math.floor((Math.atan2(bees.y[bee]! - her.y, bees.x[bee]! - her.x) + Math.PI) / (Math.PI / 2)));
      }
    }
    assert.ok(came.size >= 2, `${came.size} of them came`);
    assert.ok(sides.size >= 4 && circled < 60, `all round her, and not all the while (${circled.toFixed(0)} s)`);
    while (!bees.state.includes(CIRCLING)) tick();
    her.x += 2 * TICK_SECONDS;
    tick();
    assert.ok(!bees.state.includes(CIRCLING));
  });

  test(`2.4 fondest, one of the ${name} settles on her for a while, and goes back`, () => {
    const { bees, tick } = among(kind);
    assert.equal(bees.settles(kind), false);
    bees.growFond(kind, steps[SETTLES]!.from);
    assert.equal(bees.settles(kind), true);
    let [settled, longest, now] = [0, 0, 0];
    for (let k = 0; k < 2 * MINUTE; k += 1) {
      tick();
      const on = bees.state.subarray(0, bees.count).includes(SETTLED);
      now = on ? now + TICK_SECONDS : 0;
      if (now === TICK_SECONDS) settled += 1;
      longest = Math.max(longest, now);
    }
    // A butterfly settles on her hand, held out as she sits (hands' idles.ts): it is not theirs to say when.
    if (kind === BUTTERFLY) assert.equal(settled, 0);
    else assert.ok(settled >= 2 && longest > 5 && longest < 15, `${settled} times, ${longest.toFixed(0)} s at most`);
  });

  test(`2.4 ${name} go through every step in its order, slowly, as she idles among them; and none while taps keep her walking`, () => {
    const { bees, her, tick } = among(kind);
    const other = kind === BEE ? BUTTERFLY : BEE;
    const at = (): number => steps.findLastIndex(({ from }) => bees.fondness(kind) >= from);
    const reached = [0];
    for (let k = 1; k <= 40 * MINUTE && reached.length < steps.length; k += 1) {
      const [was, before] = [bees.fondness(kind), at()];
      tick();
      assert.ok(bees.fondness(kind) >= was, "it never falls");
      if (at() !== before) reached.push(k / MINUTE);
      assert.ok(at() - before <= 1);
    }
    assert.equal(reached.length, steps.length);
    assert.ok(reached.every((minute, k) => k === 0 || minute > reached[k - 1]! + 1.5), `minutes: ${reached}`);
    assert.equal(bees.fondness(other), 0, "one count for each kind");

    bees.reset(3);
    assert.equal(bees.fondness(kind), 0, "a forest started over begins again");
    for (let k = 0; k < 4; k += 1) bees.kind[bees.crowdIn(her.x + 4, her.y + k - 2)] = kind;
    // A tap every few seconds, to and fro among them, never as long still as idling takes.
    for (let k = 0; k < 10 * MINUTE; k += 1) {
      const through = (k % ((IDLES_AFTER - 2) * SECOND)) / SECOND;
      if (through < 2) her.x += (Math.floor(k / ((IDLES_AFTER - 2) * SECOND)) % 2 === 0 ? 1.5 : -1.5) * TICK_SECONDS;
      tick();
    }
    assert.equal(bees.fondness(kind), 0);
  });
}

test("2.4 with an event having her, or none told where she is, they mind her not at all, and one at her goes back to its flowers", () => {
  const { meadow } = among(BEE);
  let there = true;
  const middle = meadow.size / 2;
  const bees = createBees(meadow, { seed: 3, most: 4, her: () => (there ? { x: middle, y: middle } : undefined) });
  for (let k = 0; k < 4; k += 1) bees.kind[bees.crowdIn(middle + 2, middle + k - 2)] = BEE;
  bees.growFond(BEE, FOND_STEPS[BEE][SETTLES]!.from);
  for (let k = 0; k < MINUTE && !bees.state.includes(SETTLED); k += 1) bees.tick();
  assert.ok(bees.state.includes(SETTLED));
  there = false;
  bees.tick();
  assert.ok([...bees.state].every((state) => state === FORAGING));
});
