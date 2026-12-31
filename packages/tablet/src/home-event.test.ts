import { test } from "node:test";
import assert from "node:assert/strict";

import { createEvents, type Events } from "@little-forest/hands/events";
import { createPlay, type Play } from "@little-forest/hands/play";
import { createSpirit, type Spirit } from "@little-forest/hands/spirit";
import { MOMENTS } from "@little-forest/look-and-sound/forest-spirit";
import { TICK_HZ } from "@little-forest/meadow/clock";
import { CYCLE_SECONDS, DAY_SECONDS, DUSK_SECONDS, NIGHT_SECONDS, timeOfDay as timeAt } from "@little-forest/meadow/day";
import { createMeadow, type Meadow } from "@little-forest/meadow/meadow";

import { BED, createHome, FAR, GROWS_AT, HEADS_HOME, HOME_MOST, type HerHome, type HomeEvent, HOUSE, ROOF } from "./home-event.ts";

const FPS = 20;
const FALLS = DAY_SECONDS + DUSK_SECONDS;
interface Place {
  readonly x: number;
  readonly y: number;
}
const near = (a: Place, b: Place): number => Math.hypot(a.x - b.x, a.y - b.y);

interface Told {
  readonly meadow: Meadow;
  readonly spirit: Spirit;
  readonly events: Events;
  readonly play: Play;
  readonly home: HerHome;
  readonly cuts: Place[];
  clock(seconds: number): void;
  // The event that is due, from its beginning till she has her walking again: how long, what she did, and when the sky was which.
  watch(tapping?: boolean, each?: () => void): { seconds: number; moments: string[]; asleep: Set<string>; walked: number; leaf: number[] };
  // Her own walking, for this long.
  walk(seconds: number): void;
}

// The game's own way with it, frame by frame, over a meadow whose clock alone is run, so that a night takes no time to test.
function told(at: Place = { x: 24, y: 24 }, stopped = false): Told {
  const base = createMeadow({ seed: 4, growing: false, flowering: false });
  let ticks = 0;
  const meadow = Object.create(base, {
    ticks: { get: () => ticks },
    time: { get: () => timeAt(ticks) },
  }) as Meadow;
  const spirit = createSpirit(at.x, at.y);
  const play = createPlay(meadow, spirit, () => {});
  const cuts: Place[] = [];
  const home = createHome(meadow, spirit, () => play.called, (x, y) => cuts.push({ x, y }));
  const events = createEvents(() => {
    spirit.stand(spirit.x, spirit.y);
    play.pause();
    home.forget();
  }, () => spirit.stand(spirit.x, spirit.y));
  return {
    meadow, spirit, events, play, home, cuts,
    clock: (seconds) => (ticks = Math.round(seconds * TICK_HZ)),
    walk(seconds) {
      for (let frame = 0; frame < seconds * FPS; frame += 1) {
        spirit.step(1 / FPS);
        play.step(1 / FPS);
      }
    },
    watch(tapping = false, each = () => {}) {
      const event = home.due() as HomeEvent;
      assert.ok(event !== undefined, "it is time");
      assert.ok(events.begin(event));
      const moments: string[] = [];
      const asleep = new Set<string>();
      const leaf: number[] = [];
      let [frames, walked, owed, sized] = [0, 0, 0, 1];
      while (events.locked) {
        frames += 1;
        assert.ok(frames < (HOME_MOST + 25) * FPS, "it always ends");
        if (tapping) {
          const was = { x: spirit.x, y: spirit.y, weather: meadow.weather };
          assert.equal(events.tap({ x: 30, y: 12 }), true, "her tap is taken, and does nothing");
          assert.equal(events.tap(undefined), true, "nor on the weather's switch");
          assert.deepEqual({ x: spirit.x, y: spirit.y, weather: meadow.weather }, was);
        }
        const from = { x: spirit.x, y: spirit.y };
        const cut = cuts.length;
        each();
        events.step(1 / FPS);
        leaf.push(home.leaf);
        spirit.step(1 / FPS);
        if (cuts.length === cut) walked = Math.max(walked, near(spirit, from));
        if (!stopped) for (owed += TICK_HZ / FPS; owed >= 1; owed -= 1) ticks += 1;
        const pose = event.moment === undefined ? undefined : MOMENTS[event.moment](event.through);
        const size = pose === undefined ? 1 : pose.shown === 0 ? 0 : pose.size;
        assert.ok(Math.abs(size - sized) < 0.35 || (Math.min(size, sized) === 0 && Math.max(size, sized) < 0.75), `she never flashes from one size to another (${sized} to ${size})`);
        sized = size;
        if (event.moment !== undefined && moments.at(-1) !== event.moment) moments.push(event.moment);
        if (event.moment === "abed" || event.moment === "sleeps") asleep.add(meadow.time.phase);
      }
      return { seconds: frames / FPS, moments, asleep, walked, leaf };
    },
  };
}

// A home grown this far, each on its own day.
function grownTo(stage: number, at?: Place): Told {
  const all = told(at);
  for (let day = 0; day < stage; day += 1) {
    all.clock(day * CYCLE_SECONDS + GROWS_AT);
    all.watch();
  }
  return all;
}

const IN_BED = ["climbs", "abed", "rises"];
const INDOORS = ["touches", "enters", "sleeps", "leaves"];

test("2.4 on the first day she grows a bed by where she starts, by her dancing, the next day a roof over it, and the day after a house, in one place", () => {
  const { home, spirit, clock, watch, cuts } = told();
  clock(GROWS_AT - 0.2);
  assert.equal(home.due(), undefined, "not at once");
  const { at } = home;
  assert.ok(near(at!, { x: 24, y: 24 }) < 7, "by where she starts");
  for (const [day, stage] of [BED, ROOF, HOUSE].entries()) {
    clock(day * CYCLE_SECONDS + GROWS_AT);
    const { moments, seconds, walked } = watch();
    assert.deepEqual(moments, ["raises"]);
    assert.ok(seconds < 16, `a short event (${seconds} s)`);
    assert.ok(walked < 0.7, `she walks, never jumps (${walked})`);
    assert.equal(home.grown, stage);
    assert.deepEqual(home.at, at);
    assert.equal(home.due(), undefined, "once a day");
    spirit.stand(27, 22);
  }
  clock(3 * CYCLE_SECONDS + GROWS_AT);
  assert.equal(home.due(), undefined, "and then it is whole");
  assert.equal(cuts.length, 0);
});

test("2.4 by day she grows it only when she is near and not on her way somewhere; else at dusk, so there is always a bed by the first night", () => {
  const { home, spirit, play, clock, watch } = told({ x: 24, y: 24 });
  clock(GROWS_AT);
  play.tap({ x: 30, y: 24, flower: -1 });
  assert.equal(home.due(), undefined, "a tap has her");
  play.pause();
  spirit.stand(home.at!.x + (home.at!.x > 24 ? -1 : 1) * (FAR + 2), home.at!.y);
  assert.equal(home.due(), undefined, "too far off");
  clock(FALLS - HEADS_HOME - 9);
  const { moments, asleep } = watch();
  assert.deepEqual(moments, ["raises", ...IN_BED, "stretches"]);
  assert.ok(asleep.has("night"));
  assert.equal(home.grown, BED);
});

test("2.4 she goes home each night, sleeps it through, in bed and then in the house, and comes out at dawn to flowers by it", () => {
  for (const [stage, during] of [[BED, IN_BED], [ROOF, IN_BED], [HOUSE, INDOORS]] as const) {
    const { home, meadow, clock, watch, spirit } = grownTo(stage);
    clock((stage - 1) * CYCLE_SECONDS + FALLS - HEADS_HOME - 0.2);
    assert.equal(home.due(), undefined, "not before dusk is nearly over");
    clock((stage - 1) * CYCLE_SECONDS + FALLS - HEADS_HOME);
    const before = meadow.flowerCount;
    const { moments, asleep, seconds, walked } = watch();
    assert.deepEqual(moments, [...during, "stretches"]);
    assert.ok(asleep.has("dusk") && asleep.has("night"), "in before night falls");
    assert.ok(seconds > NIGHT_SECONDS && seconds < 20, `her taps are not hers for ${seconds} s`);
    assert.ok(walked < 0.7, `she walks, never jumps (${walked})`);
    assert.ok(meadow.flowerCount > before, "something has changed");
    assert.deepEqual([home.open, home.inside, home.covered, home.dim], [0, 0, 0, 0]);
    assert.ok(near(spirit, home.at!) < 2);
    assert.equal(home.due(), undefined, "once a night");
  }
});

test("2.4 by day a tap on her home brings her over, and she goes in for a moment and comes out, as often as it is tapped", () => {
  for (const [stage, during] of [[BED, IN_BED], [ROOF, IN_BED], [HOUSE, INDOORS]] as const) {
    const { home, play, spirit, clock, walk, watch } = grownTo(stage);
    clock((stage - 1) * CYCLE_SECONDS + GROWS_AT + 60);
    for (const from of [{ x: 26, y: 20 }, { x: home.at!.x - 2, y: home.at!.y - 2 }]) {
      spirit.stand(from.x, from.y);
      play.tap(home.tapped());
      assert.equal(home.due(), undefined, "she comes first");
      walk(5);
      const { moments, seconds } = watch();
      assert.deepEqual(moments, during);
      assert.ok(seconds < 14, `a moment (${seconds} s)`);
      assert.equal(home.due(), undefined, "once a tap");
    }
  }
});

test("2.4 a tap elsewhere, or an event, before she is there and she does not go in", () => {
  const { home, play, clock, walk } = grownTo(BED);
  clock(GROWS_AT + 60);
  play.tap(home.tapped());
  walk(0.8);
  home.forget();
  play.tap({ x: 30, y: 30, flower: -1 });
  walk(5);
  assert.equal(home.due(), undefined);
});

test("ADR-0047 D3 her taps do nothing on the way home or asleep, the weather's switch among them, and none is kept", () => {
  const { events, spirit, clock, watch, walk, meadow } = grownTo(BED);
  clock(FALLS - HEADS_HOME);
  watch(true);
  assert.equal(events.locked, false);
  assert.equal(events.tap({ x: 30, y: 12 }), false, "her taps are hers again");
  walk(0.5);
  assert.equal(spirit.travelling, false);
  assert.equal(meadow.weather, "clear");
});

test("ADR-0048 far from home at dusk the way back is short: it cuts to her nearly there", () => {
  const { spirit, home, cuts, clock, watch } = grownTo(BED);
  spirit.stand(home.at!.x > 24 ? 10 : 38, 24);
  assert.ok(near(spirit, home.at!) > FAR);
  clock(FALLS - HEADS_HOME);
  const { asleep, seconds } = watch();
  assert.equal(cuts.length, 1);
  assert.ok(near(cuts[0]!, home.at!) < 1);
  assert.ok(asleep.has("dusk") && seconds < 20);
});

test("ADR-0047 D3 her walking always comes back: begun late in the night, or with the forest's own clock stopped", () => {
  const late = grownTo(BED);
  late.clock(FALLS + NIGHT_SECONDS - 1.5);
  assert.deepEqual(late.watch().moments, [...IN_BED, "stretches"]);
  const stopped = told(undefined, true);
  stopped.clock(FALLS - HEADS_HOME);
  assert.deepEqual(stopped.watch().moments, ["raises", ...IN_BED, "stretches"]);
  assert.equal(stopped.home.due(), undefined, "and not at once again");
});

const bends = (leaf: number[]): boolean => Math.max(...leaf) === 1;
const none = (leaf: number[]): boolean => leaf.every((share) => share === 0);

test("2.8 on a rainy night before she has a roof, a leaf bends slowly over her as she lies in bed, and is gone by the time she walks again", () => {
  const { home, meadow, clock, watch } = grownTo(BED);
  meadow.switchTo("rain");
  clock(FALLS - HEADS_HOME);
  const { leaf, moments, asleep, seconds } = watch();
  assert.ok(bends(leaf), "all the way over her");
  assert.deepEqual(moments, [...IN_BED, "stretches"], "she sleeps as on any night");
  assert.ok(asleep.has("night") && seconds < 24, `${seconds} s`);
  assert.ok(leaf.every((share, k) => Math.abs(share - (leaf[k - 1] ?? 0)) < 0.02), "slowly, never all at once");
  assert.ok(leaf.filter((share) => share === 1).length > 3 * FPS, "and stays a while");
  assert.equal(home.leaf, 0);
});

test("2.8 it comes only in rain, and never makes it rain", () => {
  const { meadow, clock, watch } = grownTo(BED);
  clock(FALLS - HEADS_HOME);
  assert.ok(none(watch().leaf));
  assert.equal(meadow.weather, "clear");
});

test("2.8 it comes only without a roof, and only at night", () => {
  for (const stage of [ROOF, HOUSE]) {
    const { meadow, clock, watch } = grownTo(stage);
    meadow.switchTo("rain");
    clock((stage - 1) * CYCLE_SECONDS + FALLS - HEADS_HOME);
    assert.ok(none(watch().leaf), `not over ${stage}`);
  }
  // Nor with the roof grown only that dusk.
  const dusk = grownTo(BED);
  dusk.meadow.switchTo("rain");
  dusk.clock(CYCLE_SECONDS + FALLS - HEADS_HOME - 9);
  assert.ok(none(dusk.watch().leaf));
  assert.equal(dusk.home.grown, ROOF);
  const day = grownTo(BED);
  day.meadow.switchTo("rain");
  day.clock(GROWS_AT + 60);
  day.play.tap(day.home.tapped());
  day.walk(5);
  assert.ok(none(day.watch().leaf), "not as she lies down for a moment by day");
});

test("2.8 it comes once in a forest, and once again in the next", () => {
  // Her bed grown a day late, and then the clock put back a day: the one way to a second night without a roof.
  const { home, meadow, spirit, clock, watch } = told();
  meadow.switchTo("rain");
  clock(CYCLE_SECONDS + GROWS_AT);
  watch();
  clock(CYCLE_SECONDS + FALLS - HEADS_HOME);
  assert.ok(bends(watch().leaf));
  clock(FALLS - HEADS_HOME);
  assert.ok(none(watch().leaf));
  assert.equal(home.grown, BED);
  home.startOver();
  spirit.stand(24, 24);
  clock(FALLS - HEADS_HOME - 9);
  assert.ok(bends(watch().leaf));
});

test("2.8 rain that comes only late in the night still has it seen whole, her sleep held a little for it; and rain that stops leaves it over her", () => {
  const late = grownTo(BED);
  late.clock(FALLS - HEADS_HOME);
  const { leaf, seconds } = late.watch(false, () => {
    if (late.meadow.time.seconds >= FALLS + NIGHT_SECONDS - 1) late.meadow.switchTo("rain");
  });
  assert.ok(bends(leaf) && seconds < 28, `${seconds} s`);
  const stops = grownTo(BED);
  stops.meadow.switchTo("rain");
  stops.clock(FALLS - HEADS_HOME);
  assert.ok(bends(stops.watch(false, () => {
    if (stops.home.leaf > 0.2) stops.meadow.switchTo("clear");
  }).leaf));
});

test("2.4 a forest started over has no home till she grows one there", () => {
  const { home, clock } = grownTo(HOUSE);
  home.startOver();
  assert.deepEqual([home.at, home.grown, home.clear], [undefined, 0, []]);
  clock(GROWS_AT);
  assert.ok(home.due() !== undefined);
});
