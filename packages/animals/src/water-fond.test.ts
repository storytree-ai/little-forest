import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";

import { FISH_FOND_STEPS, SWIMMING } from "./fish.ts";
import { BESIDE, FROG_FOND_STEPS, HOME } from "./frogs.ts";
import { COMING, GOING, HERON_FOND_STEPS, STANDING, STRIKING, SWALLOWING } from "./herons.ts";
import { BANK, byThePond, FAR, POND_X, POND_Y, type PondLife } from "./pond-life.ts";

// How the frogs, the fish and the herons grow fond of her, each kind in its own steps (contract 5.1; ADR-0052 D1 to D3, D5).

const MINUTE = 60;
const [SHY, EASY, FOND] = [0, 1, 2];

test("5.1 frogs new to her dive at her step, away from her, stay under a while, and are back on their lilies", () => {
  const { frogs, run, walk, off, her } = byThePond({ at: { x: BANK.x + 3, y: BANK.y } });
  // One sits on a lily near that bank, and she steps up to it.
  const near = (): boolean => frogs.frogs.some(({ x, y, pad, hop }) => pad !== undefined && hop === 0 && Math.hypot(x - BANK.x, y - BANK.y) < 2.6);
  her.x = FAR.x;
  for (let k = 0; k < 3 * MINUTE && !near(); k += 1) run(1);
  assert.ok(near());
  her.x = BANK.x + 1.2;
  run(TICK_SECONDS);
  const ids = frogs.frogs.map(({ id }) => id);
  const dived = new Set<number>();
  walk(BANK.x, BANK.y, () => {
    for (const frog of frogs.frogs) if (frog.under > 0) dived.add(frog.id);
  });
  run(2, () => {
    for (const frog of frogs.frogs) if (frog.under > 0.9) {
      dived.add(frog.id);
      assert.equal(frog.pad, undefined, "off its lily");
    }
  });
  assert.ok(dived.size >= 1, `${dived.size} dived`);
  assert.ok(frogs.frogs.every((frog) => frog.under > 0 || frog.hop > 0 || off(frog) > FROG_FOND_STEPS[SHY]!.shies - 0.3), "none sits on by her");
  run(20);
  assert.ok(ids.every((id) => frogs.frogs.some((frog) => frog.id === id && frog.state === HOME && frog.under === 0)), "all up again, and none lost by it");
});

test("5.1 frogs at ease with her stay on their lilies at her step, and none comes out to her yet", () => {
  const { frogs, run, walk } = byThePond();
  frogs.growFond(FROG_FOND_STEPS[EASY]!.from);
  const all = (): void => assert.ok(frogs.frogs.every(({ state, under }) => state !== BESIDE && under === 0));
  walk(BANK.x, BANK.y, all);
  run(MINUTE, all);
});

test("5.1 fonder, one frog at a time hops out and sits beside her, they take turns, and as she walks it goes back to the water", () => {
  const { meadow, frogs, her, run, walk, off } = byThePond();
  frogs.growFond(FROG_FOND_STEPS[FOND]!.from);
  walk(BANK.x, BANK.y);
  const came = new Set<number>();
  let sat = 0;
  run(5 * MINUTE, () => {
    const beside = frogs.frogs.filter(({ state }) => state === BESIDE);
    assert.ok(beside.length <= 1, "one at a time");
    for (const frog of beside) {
      // Not one still on its way.
      if (frog.hop > 0 || off(frog) > 0.95) continue;
      came.add(frog.id);
      sat += TICK_SECONDS;
      assert.ok(off(frog) > 0.5, "beside her, not on her");
      assert.ok(Math.cos(Math.atan2(her.y - frog.y, her.x - frog.x) - frog.heading) > 0.9, "looking at her");
      assert.equal(meadow.open[Math.floor(frog.y) * meadow.size + Math.floor(frog.x)], 0, "out of the water");
    }
  });
  assert.ok(came.size >= 2 && sat > 15 && sat < 2.5 * MINUTE, `${came.size} came, and sat ${sat.toFixed(0)} s in five minutes`);
  for (let k = 0; k < MINUTE && !frogs.frogs.some((frog) => frog.state === BESIDE && off(frog) < 1.3); k += 1) run(1);
  const out = frogs.frogs.find(({ state }) => state === BESIDE);
  assert.ok(out !== undefined);
  walk(her.x + 1, her.y);
  assert.ok(!frogs.frogs.some(({ state }) => state === BESIDE));
    let back = false;
  run(25, () => (back ||= frogs.frogs.some(({ id, pad, hop }) => id === out.id && pad !== undefined && hop === 0)));
  assert.ok(back, "back on a lily");
});

const nearest = ({ fish, off }: ReturnType<typeof byThePond>): number => Math.min(...fish.fish.map(off));
// The mean, over this long, of how many of the fish are this near her.
function gathered(life: ReturnType<typeof byThePond>, seconds: number, within: number): number {
  let sum = 0;
  life.run(seconds, () => (sum += life.fish.fish.filter((one) => life.off(one) < within).length / life.fish.fish.length));
  return sum / (seconds * TICK_HZ);
}

test("5.1 fish new to her dart off as she comes and keep off from where she stands", () => {
  const life = byThePond({ at: { x: BANK.x + 3, y: BANK.y } });
  const { fish, run, walk } = life;
  // One right by where she will stand.
  fish.crowdIn(POND_X + 3.2, POND_Y);
  let fastest = 0;
  walk(BANK.x, BANK.y, () => {
    for (const one of fish.fish) fastest = Math.max(fastest, Math.hypot(one.x - one.lastX, one.y - one.lastY) / TICK_SECONDS);
  });
  assert.ok(fastest > 1.5, `${fastest} cells a second`);
  run(3);
  run(MINUTE, () => assert.ok(nearest(life) > FISH_FOND_STEPS[SHY]!.keeps - 0.4, `${nearest(life)} cells from her`));
});

test("5.1 fish at ease with her swim on as they were; and fond of her, they gather in the water by her as she sits, and spread again when she goes", () => {
  const life = byThePond();
  const { fish, walk, run } = life;
  fish.growFond(FISH_FOND_STEPS[EASY]!.from);
  let fastest = 0;
  walk(BANK.x, BANK.y, () => {
    for (const one of fish.fish) if (one.leap === 0) fastest = Math.max(fastest, Math.hypot(one.x - one.lastX, one.y - one.lastY) / TICK_SECONDS);
  });
  assert.ok(fastest < 1, "none darts");
  const easy = gathered(life, 3 * MINUTE, 3);
  fish.growFond(FISH_FOND_STEPS[FOND]!.from);
  run(20);
  const fond = gathered(life, 3 * MINUTE, 3);
  assert.ok(fond > 0.4 && fond > 2 * easy, `${fond.toFixed(2)} of them by her, ${easy.toFixed(2)} before`);
  assert.ok(fish.fish.every(({ state }) => state === SWIMMING), "in their water still");
  walk(FAR.x, FAR.y);
  run(30);
  const { x, y } = BANK;
  let left = 0;
  run(2 * MINUTE, () => (left += fish.fish.filter((one) => Math.hypot(one.x - x, one.y - y) < 3).length / fish.fish.length));
  assert.ok(left / (2 * MINUTE * TICK_HZ) < 0.6 * fond);
});

// Runs on till the heron is standing.
function till(life: PondLife, state: number): void {
  for (let k = 0; k < 8 * MINUTE * TICK_HZ && life.herons.heron?.state !== state; k += 1) life.run(TICK_SECONDS);
  assert.equal(life.herons.heron?.state, state);
}

test("5.1 a heron new to her comes down away from her, and flies off as she comes, to come down further off or be gone", () => {
  const life = byThePond({ herons: true, at: BANK });
  const { herons, walk, off, run } = life;
  till(life, STANDING);
  const { keeps } = HERON_FOND_STEPS[SHY]!;
  assert.ok(off(herons.heron!) > keeps, `down ${off(herons.heron!)} cells from her`);
  let [flew, longest, highest] = [false, 0, 0];
  const { x, y } = herons.heron!;
  walk(x, y + 1, () => {
    const { heron } = herons;
    flew ||= heron === undefined || heron.state === COMING || heron.state === GOING;
    highest = Math.max(highest, heron?.high ?? 0);
    if (heron !== undefined) longest = Math.max(longest, Math.hypot(heron.x - heron.lastX, heron.y - heron.lastY), Math.abs(heron.high - heron.lastHigh));
  });
  run(6, () => (highest = Math.max(highest, herons.heron?.high ?? 0)));
  assert.ok(flew && longest < 0.5 && highest > 1, `on the wing, ${highest} high, no jump (${longest})`);
  run(5);
  assert.ok(herons.heron === undefined || off(herons.heron) > keeps, "well away from her");
});

test("5.1 a heron used to her stands its ground as she comes; and one fond of her comes down and fishes near her", () => {
  const life = byThePond({ herons: true });
  const { herons, walk, off, her } = life;
  herons.growFond(HERON_FOND_STEPS[EASY]!.from);
  till(life, STANDING);
  const at = { x: herons.heron!.x, y: herons.heron!.y };
  const from = { x: at.x + (at.x - POND_X) * 0.8, y: at.y + (at.y - POND_Y) * 0.8 };
  Object.assign(her, { x: from.x + 3 * Math.sign(from.x - POND_X), y: from.y });
  walk(from.x, from.y, () => assert.ok(herons.heron !== undefined && herons.heron.state !== COMING && herons.heron.state !== GOING));

  const landings = (step: number): number => {
    const distances: number[] = [];
    for (let seed = 1; seed <= 6; seed += 1) {
      const own = byThePond({ herons: true, at: BANK });
      own.herons.reset(seed);
      own.herons.growFond(HERON_FOND_STEPS[step]!.from);
      till(own, STANDING);
      distances.push(own.off(own.herons.heron!));
      assert.ok(distances.at(-1)! > 1, "clear of her");
      if (step === FOND && seed === 1) {
        let ate = false;
        own.run(2 * MINUTE, () => (ate ||= own.herons.heron?.state === STRIKING || own.herons.heron?.state === SWALLOWING));
        assert.ok(ate, "and hunts there as ever");
      }
    }
    return distances.reduce((sum, one) => sum + one, 0) / distances.length;
  };
  const [easy, fond] = [landings(EASY), landings(FOND)];
  assert.ok(fond < 4 && fond < easy - 1, `${fond.toFixed(1)} cells from her, ${easy.toFixed(1)} before`);
  assert.ok(off(her) === 0);
});
