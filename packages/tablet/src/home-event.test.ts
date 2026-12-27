import { test } from "node:test";
import assert from "node:assert/strict";

import { createEvents, type Events } from "@little-forest/hands/events";
import { createPlay } from "@little-forest/hands/play";
import { createSpirit, type Spirit } from "@little-forest/hands/spirit";
import { emblemAt } from "@little-forest/look-and-sound/emblem-tree";
import { MOMENTS } from "@little-forest/look-and-sound/forest-spirit";
import { sceneryRound } from "@little-forest/look-and-sound/scenery";
import { CYCLE_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, timeOfDay as timeAt } from "@little-forest/meadow/day";
import { createMeadow, FOREST_SIZE, type Meadow, TREE } from "@little-forest/meadow/meadow";

import { closestTree, createHomeTree, FAR, HEADS_HOME, HOME_MOST, type HomeEvent, type HomeTree, livingTrees, type Tree } from "./home-event.ts";

const FPS = 20;

interface Told {
  readonly meadow: Meadow;
  readonly spirit: Spirit;
  readonly events: Events;
  readonly home: HomeTree;
  readonly cuts: { x: number; y: number }[];
  clock(seconds: number): void;
  // The night from her setting off till she has her walking again: how long, what she did, and when the sky was which.
  night(tapping?: boolean): { seconds: number; moments: string[]; asleep: Set<string>; walked: number };
}

// The game's own way with it, frame by frame, over a meadow whose clock alone is run, so that a night takes no time to test.
function told(trees: readonly Tree[], at: Tree = { x: 24, y: 24 }, stopped = false): Told {
  const base = createMeadow({ seed: 4, growing: false, flowering: false });
  let ticks = 0;
  const meadow = Object.create(base, {
    ticks: { get: () => ticks },
    time: { get: () => timeAt(ticks) },
  }) as Meadow;
  const spirit = createSpirit(at.x, at.y);
  const play = createPlay(meadow, spirit, () => {});
  const events = createEvents(() => {
    spirit.stand(spirit.x, spirit.y);
    play.pause();
  }, () => spirit.stand(spirit.x, spirit.y));
  const cuts: { x: number; y: number }[] = [];
  const home = createHomeTree(meadow, spirit, () => trees, (x, y) => cuts.push({ x, y }));
  return {
    meadow, spirit, events, home, cuts,
    clock: (seconds) => (ticks = Math.round(seconds * 10)),
    night(tapping = false) {
      const event = home.due() as HomeEvent;
      assert.ok(event !== undefined, "it is time");
      assert.ok(events.begin(event));
      const moments: string[] = [];
      const asleep = new Set<string>();
      let [frames, walked, owed, sized] = [0, 0, 0, 1];
      while (events.locked) {
        frames += 1;
        assert.ok(frames < (HOME_MOST + 20) * FPS, "it always ends");
        if (tapping) {
          const was = { x: spirit.x, y: spirit.y, weather: meadow.weather };
          assert.equal(events.tap({ x: 30, y: 12 }), true, "her tap is taken, and does nothing");
          assert.equal(events.tap(undefined), true, "nor on the weather's switch");
          assert.deepEqual({ x: spirit.x, y: spirit.y, weather: meadow.weather }, was);
        }
        const from = { x: spirit.x, y: spirit.y };
        events.step(1 / FPS);
        spirit.step(1 / FPS);
        walked = Math.max(walked, Math.hypot(spirit.x - from.x, spirit.y - from.y));
        if (!stopped) for (owed += 10 / FPS; owed >= 1; owed -= 1) ticks += 1;
        const pose = event.moment === undefined ? undefined : MOMENTS[event.moment as "enters"](event.through);
        const size = pose === undefined ? 1 : pose.shown === 0 ? 0 : pose.size;
        assert.ok(Math.abs(size - sized) < 0.35 || (Math.min(size, sized) === 0 && Math.max(size, sized) < 0.6), `she never flashes from one size to another (${sized} to ${size})`);
        sized = size;
        if (event.moment !== undefined && moments.at(-1) !== event.moment) moments.push(event.moment);
        if (event.moment === "sleeps") asleep.add(meadow.time.phase);
      }
      return { seconds: frames / FPS, moments, asleep, walked };
    },
  };
}

const FALLS = DAY_SECONDS + DUSK_SECONDS;
const WHOLE = ["touches", "enters", "sleeps", "leaves", "stretches"];
const near = (a: Tree, b: Tree): number => Math.hypot(a.x - b.x, a.y - b.y);

test("ADR-0048 D3 on the first night the closest tree becomes her home, and she sleeps in that same tree every night after, never a nearer one", () => {
  const trees = [{ x: 30, y: 24 }, { x: 24, y: 28 }, { x: 14, y: 14 }];
  const { spirit, home, meadow, clock, night } = told(trees);
  clock(FALLS - HEADS_HOME - 0.2);
  assert.equal(home.due(), undefined, "not before dusk is nearly over");
  assert.equal(home.tree, undefined);
  clock(FALLS - HEADS_HOME);
  assert.deepEqual(night().moments, WHOLE);
  assert.deepEqual(home.tree, { x: 24, y: 28 });
  assert.deepEqual(meadow.home, { x: 24, y: 28 });
  assert.equal(home.due(), undefined, "once a night");
  for (let later = 1; later <= 3; later += 1) {
    spirit.stand(29, 24);
    clock(later * CYCLE_SECONDS + FALLS - HEADS_HOME);
    assert.deepEqual(night().moments, WHOLE);
    assert.deepEqual(home.tree, { x: 24, y: 28 });
    assert.ok(near(spirit, home.tree!) < 1, "she comes out at her own door");
  }
});

test("ADR-0048 D4 she is in before night falls, sleeps the whole of it, and comes out at dawn to flowers by her door", () => {
  for (const at of [{ x: 24, y: 24 }, { x: 32, y: 32 }, { x: 24.1, y: 23.5 }]) {
    const { home, meadow, clock, night } = told([{ x: 25, y: 25 }], at);
    clock(FALLS - HEADS_HOME);
    const before = meadow.flowerCount;
    const { asleep, seconds, walked } = night();
    assert.ok(asleep.has("dusk") && asleep.has("night"), [...asleep].join());
    assert.ok(seconds > NIGHT_SECONDS && seconds < 32, `${seconds} s`);
    assert.ok(walked < 0.7, `she walks, never jumps (${walked})`);
    assert.ok(meadow.flowerCount > before, "something has changed");
    assert.deepEqual([home.grown, home.open, home.inside, home.dim], [1, 0, 0, 0]);
  }
});

test("ADR-0047 D3 her taps do nothing on the way home or asleep, the weather's switch among them, and none is kept", () => {
  const { events, spirit, clock, night, meadow } = told([{ x: 27, y: 27 }]);
  clock(FALLS - HEADS_HOME);
  night(true);
  assert.equal(events.locked, false);
  assert.equal(events.tap({ x: 30, y: 12 }), false, "her taps are hers again");
  for (let frame = 0; frame < 10; frame += 1) spirit.step(1 / FPS);
  assert.equal(spirit.travelling, false);
  assert.equal(meadow.weather, "clear");
});

test("ADR-0048 far from home at dusk the way back is short: it cuts to her nearly there", () => {
  const { spirit, home, cuts, clock, night } = told([{ x: 10, y: 10 }, { x: 40, y: 40 }], { x: 12, y: 12 });
  clock(FALLS - HEADS_HOME);
  night();
  assert.equal(cuts.length, 0);
  spirit.stand(40, 38);
  assert.ok(near(spirit, home.tree!) > FAR);
  clock(CYCLE_SECONDS + FALLS - HEADS_HOME);
  const { asleep, seconds } = night();
  assert.equal(cuts.length, 1);
  assert.ok(near(cuts[0]!, { x: 10, y: 10 }) < 1);
  assert.ok(asleep.has("dusk") && seconds < 32);
});

test("ADR-0047 D3 her walking always comes back: begun late in the night, or with the forest's own clock stopped", () => {
  const late = told([{ x: 27, y: 27 }]);
  late.clock(FALLS + 4);
  assert.deepEqual(late.night().moments, WHOLE);
  const stopped = told([{ x: 27, y: 27 }], undefined, true);
  stopped.clock(FALLS - HEADS_HOME);
  assert.deepEqual(stopped.night().moments, WHOLE);
  assert.equal(stopped.home.due(), undefined, "and not at once again");
});

test("ADR-0048 a forest started over has no home till its own first night", () => {
  const { home, clock, night } = told([{ x: 27, y: 27 }]);
  clock(FALLS - HEADS_HOME);
  night();
  home.startOver();
  assert.deepEqual([home.tree, home.grown, home.dooryard], [undefined, 0, undefined]);
  clock(FALLS - HEADS_HOME);
  assert.ok(home.due() !== undefined);
});

test("ADR-0048 D6 wherever she is, a tree she can walk to stands near: none is ever made up", () => {
  let furthest = 0;
  for (const seed of [1, 2, 7]) {
    const meadow = createMeadow({ seed, size: FOREST_SIZE, desert: true });
    const round = sceneryRound(FOREST_SIZE, seed, meadow.river);
    const { min, max } = meadow.reach;
    for (let y = min; y <= max; y += 12) {
      for (let x = min; x <= max; x += 12) {
        const pines = round({ minX: x - 24, minY: y - 24, maxX: x + 24, maxY: y + 24 }).filter(({ kind }) => kind === "pine");
        const tree = closestTree({ x, y }, pines, meadow.reach);
        assert.ok(tree !== undefined, `at ${x}, ${y} on ${seed}`);
        furthest = Math.max(furthest, near(tree, { x, y }));
      }
    }
  }
  assert.ok(furthest < 24, `${furthest.toFixed(1)} cells at the furthest`);
});

test("ADR-0048 D3 any standing tree counts: a pine, the emblem tree, or a living one", () => {
  const meadow = createMeadow({ seed: 4, growing: false, flowering: false });
  const plant = meadow.plant(24.5, 24.5, TREE);
  const living = livingTrees(meadow);
  assert.deepEqual(living, [{ x: meadow.flowerX[plant], y: meadow.flowerY[plant] }]);
  const all = [{ x: 30, y: 30 }, emblemAt(meadow.size), ...living];
  assert.deepEqual(closestTree({ x: 24, y: 24 }, all, meadow.reach), living[0]);
  assert.deepEqual(closestTree({ x: 22, y: 30 }, all, meadow.reach), emblemAt(meadow.size));
  assert.deepEqual(closestTree({ x: 31, y: 30 }, all, meadow.reach), { x: 30, y: 30 });
});
