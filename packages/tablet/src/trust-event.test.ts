import { test } from "node:test";
import assert from "node:assert/strict";

import { BONDED, COMING, createRabbits, FLOPS, LEAPS, NEARBY, RUBS, SNIFFS, TRUST_STEPS, TRUSTING, WITH_HER } from "@little-forest/animals/rabbits";
import { CLOSES, createEvents } from "@little-forest/hands/events";
import { createPlay } from "@little-forest/hands/play";
import { createSpirit } from "@little-forest/hands/spirit";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { DAY_SECONDS, DUSK_SECONDS, timeOfDay } from "@little-forest/meadow/day";
import { createMeadow } from "@little-forest/meadow/meadow";

import { HEADS_HOME } from "./home-event.ts";
import { createFirstTrust, type TrustEvent } from "./trust-event.ts";

const FRAMES = 3;

// A lush glade with rabbits round her, trusting her this much, she standing in its middle, run frame by frame as the game does.
function glade(trust: number, hour = 100, at: readonly (readonly [number, number])[] = [[3.5, 0], [-4, 2], [1, -4.5], [-2, -4]]) {
  const base = createMeadow({ seed: 7, growing: false, flowering: false, landWater: false });
  const start = Math.round(hour * TICK_HZ);
  const meadow = Object.create(base, { time: { get: () => timeOfDay(start + base.ticks) } }) as typeof base;
  const middle = meadow.size / 2;
  const spirit = createSpirit(middle, middle);
  const play = createPlay(meadow, spirit, () => {});
  const events = createEvents(() => {
    spirit.stand(spirit.x, spirit.y);
    play.pause();
  }, () => (scene = undefined));
  let scene: TrustEvent | undefined;
  const rabbits = createRabbits(meadow, { seed: 3, her: () => (events.locked && scene === undefined ? undefined : spirit), trust });
  for (const [x, y] of at) rabbits.crowdIn(middle + x, middle + y);
  const first = createFirstTrust(meadow, rabbits, spirit);
  const g = {
    meadow, rabbits, spirit, play, events, first,
    begun: 0,
    get scene() {
      return scene;
    },
    // One tick, and its frames.
    tick(each: () => void = () => {}) {
      base.ground.fill(1);
      for (let cell = 0; cell < base.grass.length; cell += 1) base.grass[cell] = base.capacity(cell);
      base.tick();
      rabbits.thirst.fill(0);
      rabbits.tick();
      for (let frame = 0; frame < FRAMES; frame += 1) {
        if (!events.locked) {
          const due = first.due();
          if (due !== undefined) {
            assert.ok(events.begin((scene = due)));
            g.begun += 1;
          }
        }
        events.step(1 / TICK_HZ / FRAMES);
        spirit.step(1 / TICK_HZ / FRAMES);
        if (!events.locked) play.step(1 / TICK_HZ / FRAMES);
        each();
      }
    },
    till(done: () => boolean, seconds: number, each?: () => void) {
      for (let t = 0; t < seconds * TICK_HZ; t += 1) {
        if (done()) return t / TICK_HZ;
        g.tick(each);
      }
      return done() ? seconds : -1;
    },
  };
  return g;
}
const from = (step: number): number => TRUST_STEPS[step]!.from;

test("2.5 the first rabbit to come right up to her is an event: she holds out a hand, it sniffs her and rubs its chin, and she walks again", () => {
  const g = glade(from(TRUSTING));
  assert.ok(g.till(() => g.events.locked, 30) >= 0, "it begins by itself as one comes");
  const shows: number[] = [];
  let held = 0;
  const lasted = g.till(() => !g.events.locked, 30, () => {
    if (!g.events.shown) return;
    const { rabbits } = g;
    const k = Array.from({ length: rabbits.count }, (_, at) => at).filter((at) => rabbits.state[at] === COMING || rabbits.state[at] === WITH_HER).sort((a, b) => Math.hypot(rabbits.x[a]! - g.spirit.x, rabbits.y[a]! - g.spirit.y) - Math.hypot(rabbits.x[b]! - g.spirit.x, rabbits.y[b]! - g.spirit.y))[0]!;
    if (rabbits.showing[k] !== 0 && shows.at(-1) !== rabbits.showing[k]) shows.push(rabbits.showing[k]!);
    const { x, y } = g.events.look!;
    assert.ok(Math.hypot(x - g.spirit.x, y - g.spirit.y) < 1.2, "the camera is on the two of them");
    const now = g.scene!.idling;
    if (now?.doing === "offers") held = Math.max(held, Math.min(now.seconds, now.left));
  });
  assert.ok(lasted >= 5 && lasted <= 9, `short (${lasted} s)`);
  assert.deepEqual(shows, [SNIFFS, RUBS]);
  assert.ok(held > 2, "she crouches, a hand out");
  assert.ok(g.rabbits.state.slice(0, g.rabbits.count).includes(WITH_HER), "and it stays by her after");
});

test("2.5 from wherever it comes it ends beside her on the screen, never hidden behind her, and she is turned to it", () => {
  for (let k = 0; k < 8; k += 1) {
    const angle = (k * Math.PI) / 4;
    const g = glade(from(TRUSTING), 100, [[4 * Math.cos(angle), 4 * Math.sin(angle)]]);
    assert.ok(g.till(() => g.events.locked, 30) >= 0);
    assert.ok(g.till(() => g.rabbits.state[0] === WITH_HER, 6) >= 0);
    const [dx, dy] = [g.rabbits.x[0]! - g.spirit.x, g.rabbits.y[0]! - g.spirit.y];
    // The camera looks along the meadow's diagonal: across the screen is this way.
    const across = (dx - dy) * Math.SQRT1_2;
    assert.ok(Math.abs(across) > 0.55, `from ${k * 45} degrees: ${across.toFixed(2)} across`);
    assert.equal(g.scene!.idling!.side, Math.sign(across));
  }
});

test("2.5 it comes once in a forest, and again in one started over", () => {
  const g = glade(from(TRUSTING));
  g.till(() => g.begun === 1 && !g.events.locked, 40);
  g.till(() => false, 180);
  assert.equal(g.begun, 1);
  g.first.startOver();
  assert.ok(g.till(() => g.begun === 2, 60) >= 0);
});

test("2.5 not before they trust her so far, and with those that hop straight over it is one too", () => {
  const wary = glade(from(NEARBY));
  wary.till(() => wary.rabbits.trust >= from(TRUSTING) - 1, 100, () => assert.equal(wary.begun, 0));
  const bonded = glade(from(BONDED));
  assert.ok(bonded.till(() => bonded.events.locked, 30) >= 0);
  let showed = false;
  const lasted = bonded.till(() => !bonded.events.locked, 30, () => (showed ||= [FLOPS, LEAPS].includes(bonded.rabbits.showing[0]!) || bonded.rabbits.showing.some((what) => what === FLOPS || what === LEAPS)));
  assert.ok(showed && lasted >= 5 && lasted <= 9, `${lasted}`);
});

test("2.2 her taps in it do nothing and none is kept", () => {
  const g = glade(from(TRUSTING));
  g.till(() => g.events.locked, 30);
  const was = { x: g.spirit.x, y: g.spirit.y };
  g.till(() => !g.events.locked, 30, () => {
    if (g.events.locked) assert.equal(g.events.tap({ x: was.x + 5, y: was.y }), true);
    assert.deepEqual({ x: g.spirit.x, y: g.spirit.y }, was);
  });
  g.till(() => false, 2);
  assert.deepEqual({ x: g.spirit.x, y: g.spirit.y }, was, "none kept");
  assert.equal(g.events.tap({ x: was.x, y: was.y }), false, "and the next is hers");
});

test("2.5 a fox or its rabbit taken ends it at once, she has her walking again, and the next to come is the first", () => {
  for (const ends of ["fox", "taken", "held"] as const) {
    const g = glade(from(TRUSTING));
    g.till(() => g.events.locked, 30);
    g.till(() => false, 0.5);
    if (ends === "fox") g.rabbits.beware(g.spirit.x + 6, g.spirit.y, 20);
    else if (ends === "taken") while (g.rabbits.count > 0) g.rabbits.take(0);
    // Its rabbit never gets there: its own clock ends it.
    else g.rabbits.tick = () => {};
    const over = g.till(() => !g.events.locked, 30);
    assert.ok(over >= 0 && over <= (ends === "held" ? 14 : CLOSES + 0.3), `${ends}: ${over}`);
    if (ends !== "fox") continue;
    g.rabbits.allClear();
    assert.ok(g.till(() => g.begun === 2, 90) >= 0, "seen whole, once");
  }
});

test("2.5 it never begins so late in the day that her going home would wait for it", () => {
  const g = glade(from(TRUSTING), DAY_SECONDS + DUSK_SECONDS - HEADS_HOME - 10);
  g.till(() => false, 10);
  assert.equal(g.begun, 0);
});
