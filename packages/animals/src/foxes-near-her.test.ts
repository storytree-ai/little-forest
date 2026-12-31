import { test } from "node:test";
import assert from "node:assert/strict";

import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { createMeadow, type Meadow } from "@little-forest/meadow/meadow";

import { CARRYING, COMING_OUT, createFoxes, DASHING, FOX_FOND_STEPS, type Fox, type Foxes, GIVE_AFTER, HOLDING, POUNCING, SAFE_WITHIN, SHOOED, STALKING, TRIES_EVERY, VISITING, WATCHING } from "./foxes.ts";
import type { Her } from "./fondness.ts";
import { createRabbits, GATHERED, GRAZING, type Rabbits, WARY } from "./rabbits.ts";

// The foxes and her (ADR-0052 D6): none hunts close to her but in the first fox's scene, one that tries is shooed off, the rabbits near
// her gather round her, and the foxes slowly grow fond of her too.
const SECOND = TICK_HZ;
const MINUTE = 60 * SECOND;

interface Den {
  readonly meadow: Meadow;
  readonly rabbits: Rabbits;
  readonly foxes: Foxes;
  // Where she is; she may be moved.
  readonly she: { x: number; y: number };
  // An event has her: the animals take no notice of her.
  away: boolean;
}

// An open glade, all lush, with this many rabbits grazing in it, and her so far from their middle.
function open(many: number, { from = { x: 0, y: 0 }, story = false, seed = 7 } = {}): Den {
  const meadow = createMeadow({ seed, growing: false, flowering: false, landWater: false, drying: false });
  const { min } = meadow.glade;
  const she = { x: min + 4.9 + from.x, y: min + 4.1 + from.y };
  const den: { away: boolean } = { away: false };
  const her = (): Her | undefined => (den.away ? undefined : { ...she });
  const rabbits = createRabbits(meadow, { seed: 3, her });
  const foxes = createFoxes(meadow, rabbits, { seed: 3, story, her });
  for (let k = 0; k < many; k += 1) rabbits.crowdIn(min + 2.5 + (k % 4) * 1.6, min + 2.5 + Math.floor(k / 4) * 1.6);
  return Object.assign(den, { meadow, rabbits, foxes, she });
}

// The glade kept lush and the rabbits watered by hand; till `watch` says it is done.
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

const off = (den: Den, at: { x: number; y: number }): number => Math.hypot(at.x - den.she.x, at.y - den.she.y);
const HUNTS: readonly number[] = [WATCHING, DASHING, POUNCING, HOLDING];
const states = (rabbits: Rabbits): number[] => Array.from(rabbits.state.slice(0, rabbits.count));

test("4.10 no fox hunts close to her, with all the rabbits round her: none is warned of one, run at or caught", () => {
  const den = open(12);
  let came = false;
  run(den, 20 * MINUTE, () => {
    for (const fox of den.foxes.foxes) {
      came = true;
      if (HUNTS.includes(fox.state)) assert.ok(off(den, fox) > SAFE_WITHIN, `a hunt ${off(den, fox).toFixed(1)} cells from her`);
      if (fox.state === HOLDING) assert.ok(off(den, fox) > SAFE_WITHIN);
    }
  });
  assert.ok(came, "a family denned there");
});

test("4.10 away from her she does nothing, and hunts go on, and now and then catch", () => {
  const den = open(12, { from: { x: 13, y: 13 } });
  let hunts = 0;
  let before = -1;
  run(den, 25 * MINUTE, () => {
    const fox = den.foxes.foxes[0];
    if (fox === undefined) return;
    if (fox.state === DASHING && before !== DASHING) {
      hunts += 1;
      assert.ok(off(den, fox) > SAFE_WITHIN);
    }
    assert.notEqual(fox.state, SHOOED, "she shoos none away from her");
    before = fox.state;
  });
  assert.ok(hunts >= 2 && den.foxes.taken >= 2, `${hunts} hunts, ${den.foxes.taken} caught`);
});

test("4.10 a hunt ends as she comes up to it, or as the rabbit runs up to her", () => {
  for (const at of [STALKING, WATCHING, DASHING]) {
    const den = open(12, { from: { x: 13, y: 13 } });
    assert.ok(run(den, 6 * MINUTE, () => den.foxes.foxes[0]?.state === at), `it comes to ${at}`);
    const fox = den.foxes.foxes[0]!;
    [den.she.x, den.she.y] = [fox.x + 2, fox.y];
    run(den, 3);
    assert.ok(![STALKING, ...HUNTS].includes(den.foxes.foxes[0]!.state), "it goes home");
    run(den, 20 * SECOND);
    assert.ok(!states(den.rabbits).includes(WARY), "and they are safe again");
    assert.equal(den.rabbits.count, 12);
  }
});

test("4.10 with her by its den a fox does not set out to hunt, and does once she has gone", () => {
  const den = open(12, { from: { x: 13, y: 13 } });
  assert.ok(run(den, 2 * MINUTE, () => den.foxes.foxes.length > 0));
  const { den: home } = den.foxes.foxes[0]!;
  [den.she.x, den.she.y] = [home.x + 2, home.y + 2];
  run(den, 6 * MINUTE, () => assert.ok(den.foxes.foxes.every((fox) => fox.state !== STALKING && !HUNTS.includes(fox.state))));
  [den.she.x, den.she.y] = [home.x + 30, home.y + 30];
  assert.ok(run(den, 8 * MINUTE, () => den.foxes.foxes[0]?.state === DASHING));
});

test("4.10 the first fox's scene is the one hunt near her, and the safe space starts after it", () => {
  const den = open(12, { story: true });
  let near = Infinity;
  assert.ok(run(den, 6 * MINUTE, () => {
    const { scene } = den.foxes;
    den.away = scene !== undefined;
    if (scene?.phase === "caught") near = Math.min(near, off(den, scene.rabbit));
    return scene?.phase === "ask";
  }), "the scene");
  assert.ok(near < 9, `she sees it (${near.toFixed(1)} cells off)`);
  assert.ok(run(den, (GIVE_AFTER + 30) * SECOND, () => den.foxes.scene === undefined));
  den.away = false;
  const { taken } = den.foxes;
  run(den, 12 * MINUTE, () => den.foxes.foxes.forEach((fox) => HUNTS.includes(fox.state) && assert.ok(off(den, fox) > SAFE_WITHIN)));
  assert.ok(den.foxes.taken >= taken);
});

test("4.11 now and then a fox tries near her, and is shooed: it stops, then runs home with nothing, and no rabbit is lost or frightened", () => {
  const den = open(12);
  const { foxes, rabbits } = den;
  const shooed: number[] = [];
  let before = -1;
  run(den, 25 * MINUTE, (tick) => {
    const fox = foxes.foxes[0];
    if (fox === undefined) return;
    if (fox.state === SHOOED) {
      if (before !== SHOOED) shooed.push(tick);
      assert.equal(foxes.shooing?.id, fox.id, "for her to run at");
      assert.ok(Math.cos(Math.atan2(den.she.y - fox.y, den.she.x - fox.x) - fox.heading) > 0.95, "it looks at her");
      assert.ok(!states(rabbits).includes(WARY), "none is frightened");
    }
    before = fox.state;
  });
  assert.ok(shooed.length >= 2, `it tried (${shooed.length})`);
  for (let k = 1; k < shooed.length; k += 1) assert.ok(shooed[k]! - shooed[k - 1]! >= TRIES_EVERY * SECOND, "only now and then");
  assert.equal(rabbits.count, 12);
  assert.equal(foxes.shooing, undefined);
});

test("4.11 one shooed runs off quicker than it trots, and hunts away from her after it", () => {
  const den = open(12);
  assert.ok(run(den, 8 * MINUTE, () => den.foxes.foxes[0]?.state === SHOOED));
  const fox = (): Fox => den.foxes.foxes[0]!;
  let fastest = 0;
  const from = off(den, fox());
  run(den, 5 * SECOND, () => {
    fastest = Math.max(fastest, Math.hypot(fox().x - fox().lastX, fox().y - fox().lastY) / TICK_SECONDS);
  });
  assert.ok(fastest > 2.2 && fastest < 4.5, `${fastest.toFixed(1)} cells a second`);
  assert.ok(off(den, fox()) > from, "away from her");
  den.she.x += 13;
  den.she.y += 13;
  assert.ok(run(den, 12 * MINUTE, () => den.foxes.taken > 0), "it feeds, away from her");
});

test("4.12 when a fox comes near her, the rabbits near enough gather round her and keep an eye on it; gone, they graze again, none the worse", () => {
  const den = open(12);
  const { rabbits, foxes } = den;
  assert.ok(run(den, 8 * MINUTE, () => foxes.foxes[0]?.state === SHOOED));
  const gathered = states(rabbits).flatMap((state, k) => (state === GATHERED ? [k] : []));
  assert.ok(gathered.length >= 3, `${gathered.length} gathered`);
  const near = gathered.filter((k) => off(den, { x: rabbits.x[k]!, y: rabbits.y[k]! }) < 3).length;
  assert.ok(near >= 3, `${near} are round her`);
  const still = gathered.find((k) => rabbits.hop[k] === 0 && rabbits.x[k] === rabbits.lastX[k]);
  if (still !== undefined) {
    const fox = foxes.foxes[0]!;
    assert.ok(Math.cos(Math.atan2(fox.y - rabbits.y[still]!, fox.x - rabbits.x[still]!) - rabbits.heading[still]!) > 0.9, "watching the fox");
  }
  run(den, 30 * SECOND);
  assert.ok(!states(rabbits).includes(GATHERED) && states(rabbits).includes(GRAZING));
  assert.equal(rabbits.hungry, 0);
});

test("4.12 far from her they do as they ever did, and gather round no one", () => {
  const den = open(12, { from: { x: 13, y: 13 } });
  run(den, 10 * MINUTE, () => assert.ok(!states(den.rabbits).includes(GATHERED)));
});

// How near her a fox comes to sit, visiting, and for how long, at this much fondness.
function visits(fondness: number, minutes = 6): { nearest: number; sat: number; hunted: boolean; den: Den } {
  const den = open(12);
  assert.ok(run(den, 2 * MINUTE, () => den.foxes.foxes.length > 0));
  den.foxes.growFond(fondness);
  let [nearest, sat] = [Infinity, 0];
  let hunted = false;
  run(den, minutes * MINUTE, () => {
    for (const fox of den.foxes.foxes) {
      if (fox.state !== VISITING) continue;
      nearest = Math.min(nearest, off(den, fox));
      if (fox.x === fox.lastX && fox.y === fox.lastY) sat += TICK_SECONDS;
      hunted ||= fox.prey >= 0 || states(den.rabbits).includes(WARY);
    }
  });
  return { nearest, sat, hunted, den };
}

test("4.13 foxes grow fond of her in steps: they look on from far off, then sit nearer, then close by her, never hunting as they do", () => {
  const steps = FOX_FOND_STEPS.map(({ from }) => visits(from));
  steps.forEach(({ nearest, sat, hunted }, k) => {
    const { keeps } = FOX_FOND_STEPS[k]!;
    assert.ok(sat > 5, `step ${k}: it sat a while (${sat.toFixed(0)} s)`);
    assert.ok(Math.abs(nearest - keeps) < 1.2, `step ${k}: ${nearest.toFixed(1)} cells from her`);
    assert.equal(hunted, false);
  });
  assert.ok(steps[0]!.nearest > SAFE_WITHIN && steps.at(-1)!.nearest < 3);
});

test("4.13 their fondness grows only as she idles with one about, and never falls; a new forest's foxes start wary again", () => {
  const den = open(12);
  run(den, MINUTE / 6, () => assert.equal(den.foxes.fondness, 0, "none here yet"));
  let last = 0;
  run(den, 12 * MINUTE, () => {
    assert.ok(den.foxes.fondness >= last);
    last = den.foxes.fondness;
  });
  assert.ok(last > 15, `it grew (${last.toFixed(0)} s)`);
  den.foxes.reset(4);
  assert.equal(den.foxes.fondness, 0);
});

test("4.13 wary, one that sits looking on goes home as she walks up to it; fond, it stays", () => {
  const stays = (fondness: number): boolean => {
    const { den } = visits(fondness, 0);
    const sitting = (): Fox | undefined => den.foxes.foxes.find((fox) => fox.state === VISITING && fox.x === fox.lastX);
    assert.ok(run(den, 6 * MINUTE, () => sitting() !== undefined));
    const fox = sitting()!;
    // Up to 1.2 cells from it, at a walk.
    run(den, 8 * SECOND, () => {
      const away = off(den, fox);
      if (away <= 1.2) return true;
      den.she.x += ((fox.x - den.she.x) / away) * 1.3 * TICK_SECONDS;
      den.she.y += ((fox.y - den.she.y) / away) * 1.3 * TICK_SECONDS;
      return fox.state !== VISITING;
    });
    return fox.state === VISITING;
  };
  assert.equal(stays(0), false);
  assert.equal(stays(FOX_FOND_STEPS.at(-1)!.from), true);
});

test("4.13 none visits in the rain, and rain sends one home", () => {
  const { den } = visits(FOX_FOND_STEPS.at(-1)!.from, 0);
  assert.ok(run(den, 6 * MINUTE, () => den.foxes.foxes.some(({ state }) => state === VISITING)));
  den.meadow.switchTo("rain");
  run(den, 3);
  run(den, 5 * MINUTE, () => assert.ok(den.foxes.foxes.every(({ state }) => state !== VISITING && state !== COMING_OUT && state !== CARRYING)));
});
