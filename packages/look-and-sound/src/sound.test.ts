import { test } from "node:test";
import assert from "node:assert/strict";


import { createFrogs } from "@little-forest/animals/frogs";
import { TICK_HZ, TICK_SECONDS } from "@little-forest/meadow/clock";
import { createMeadow, type Meadow } from "@little-forest/meadow/meadow";

import { createCroaks, createRustles, createTurns, CROAK_GAP, createSoundscape, heardAnimals, heardRain, listenForUnlock, SOUNDS, type AudioLike } from "./sound.ts";

// A Web Audio context the test can see into: every node it made, each param's last target, and its state.
interface FakeParam {
  value: number;
  setTargetAtTime(target: number, at: number, constant: number): void;
  setValueAtTime(value: number, at: number): void;
}
interface FakeContext extends AudioLike {
  state: AudioContextState;
  resumed: number;
  suspended: number;
  gains: { gain: FakeParam }[];
  started: { buffer: unknown; loop: boolean; playbackRate: FakeParam }[];
}
const param = (value = 1): FakeParam => ({
  value,
  setTargetAtTime(target) {
    this.value = target;
  },
  setValueAtTime(target) {
    this.value = target;
  },
});
function fakeContext(): FakeContext {
  const node = () => ({ connect: (to: unknown) => to });
  const context = {
    state: "suspended",
    resumed: 0,
    suspended: 0,
    currentTime: 0,
    gains: [],
    started: [],
    destination: node(),
    resume() {
      context.resumed += 1;
      context.state = "running";
      return Promise.resolve();
    },
    suspend() {
      context.suspended += 1;
      context.state = "suspended";
      return Promise.resolve();
    },
    createGain() {
      const gain = { ...node(), gain: param() };
      context.gains.push(gain);
      return gain;
    },
    createStereoPanner: () => ({ ...node(), pan: param(0) }),
    createDynamicsCompressor: () => ({ ...node(), threshold: param(), knee: param(), ratio: param(), attack: param(), release: param() }),
    createBufferSource() {
      const source = {
        ...node(),
        buffer: null as unknown,
        loop: false,
        loopStart: 0,
        loopEnd: 0,
        playbackRate: param(),
        played: false,
        start() {
          source.played = true;
          context.started.push(source);
        },
        // As real Web Audio: a source cannot be told to stop before it has been started.
        stop() {
          if (!source.played) throw new DOMException("cannot call stop without calling start first", "InvalidStateError");
        },
      };
      return source;
    },
    decodeAudioData: (data: ArrayBuffer) => Promise.resolve({ duration: data.byteLength } as unknown as AudioBuffer),
  } as unknown as FakeContext;
  return context;
}
const fetchNothing = () => Promise.resolve(new ArrayBuffer(8));

test("3.1 no audio context is made or resumed before her first tap is released", async () => {
  const made: FakeContext[] = [];
  const sound = createSoundscape(() => {
    const context = fakeContext();
    made.push(context);
    return context;
  }, fetchNothing);
  sound.hear({ bees: { gain: 1, pan: 0 }, rain: { gain: 1, pan: 0 } });
  sound.rustle(0);
  sound.hidden(true);
  sound.hidden(false);
  assert.equal(made.length, 0, "nothing made before a user activation");
  assert.equal(sound.state, "locked");
  sound.unlock();
  assert.equal(made.length, 1);
  assert.equal(made[0]!.resumed, 1, "resumed inside the activation");
  assert.equal(sound.state, "running");
  sound.unlock();
  assert.equal(made.length, 1, "one audio context, ever");
});

test("3.1 the press of a tap does not unlock audio; its release does", () => {
  const page = new EventTarget();
  let unlocked = 0;
  listenForUnlock(page, { unlock: () => (unlocked += 1) });
  page.dispatchEvent(new Event("pointerdown"));
  page.dispatchEvent(new Event("touchstart"));
  assert.equal(unlocked, 0, "a press is no touch activation");
  page.dispatchEvent(new Event("pointerup"));
  assert.equal(unlocked, 1);
  page.dispatchEvent(new Event("touchend"));
  assert.ok(unlocked >= 1);
});

test("2.2 the audio context is suspended while the page is hidden, and resumes on return", () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  sound.hidden(true);
  assert.equal(context.state, "suspended");
  assert.equal(sound.state, "suspended");
  sound.hidden(false);
  assert.equal(context.state, "running");
});

test("2.2 a tap released while hidden does not start the sound; it waits for the page to show", () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.hidden(true);
  sound.unlock();
  assert.notEqual(context.state, "running");
  sound.hidden(false);
  assert.equal(context.state, "running");
});

const quiet = { bees: { gain: 0, pan: 0 }, rain: { gain: 0, pan: 0 } };

test("a quiet forest: a fresh game is silent, with no bed of wind, birds or insects, nor any music", async () => {
  for (const part of ["wind", "birds", "insects", "sun", "chime"]) assert.ok(!(part in SOUNDS), `no ${part}`);
  for (const file of Object.values(SOUNDS)) assert.doesNotMatch(file, /wind|bird|insect|bell|chime|music/, file);
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  await sound.ready;
  sound.hear(quiet);
  for (const [part, gain] of sound.graph!.layers) assert.equal(gain.gain.value, 0, `${part} is silent with nothing in the forest`);
});

test("a quiet forest: each looped voice is heard only while what makes it is there, and falls silent when it goes", async () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  await sound.ready;
  const layers = sound.graph!.layers;
  sound.hear({ ...quiet, bees: { gain: 0.6, pan: 0.2 } });
  assert.ok(layers.get("bees")!.gain.value > 0, "bees in view hum");
  sound.hear({ ...quiet, rain: { gain: 1, pan: 0 } });
  assert.equal(layers.get("bees")!.gain.value, 0, "the bees gone, their hum goes");
  assert.ok(layers.get("rain")!.gain.value > 0, "rain is heard while it rains");
  sound.hear(quiet);
  assert.equal(layers.get("rain")!.gain.value, 0, "and stops with it");
});

test("a quiet forest: planting, a wiggle and the sun make no sound of their own", () => {
  const sound = createSoundscape(fakeContext, fetchNothing) as unknown as Record<string, unknown>;
  for (const cue of ["plant", "wiggle", "sun", "rain"]) assert.equal(sound[cue], undefined, cue);
});

test("a rabbit running through grass rustles very softly, from its side, at a gentle pitch", async () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  await sound.ready;
  const before = context.started.length;
  sound.rustle(0.3);
  assert.equal(context.started.length, before + 1, "the rustle is heard");
  const rate = context.started.at(-1)!.playbackRate.value;
  assert.ok(rate <= 1 && rate >= 0.8, `slow, never sped up (${rate})`);
  assert.ok(context.gains.at(-1)!.gain.value <= 0.2, `very soft (${context.gains.at(-1)!.gain.value})`);
});

test("a rabbit rustles only while it runs through grass, and slowly: never more than once in a while each", () => {
  const rustles = createRustles();
  const ids = [1, 2, 3];
  // Rabbit 0 runs through long grass, 1 runs over bare dirt, 2 sits still in the grass.
  const moved = [0.05, 0.05, 0];
  const grass = [0.8, 0.05, 0.8];
  const heard = new Map<number, number>();
  for (let tick = 0; tick < 100; tick += 1) {
    for (const k of rustles(3, ids, (k) => moved[k]!, (k) => grass[k]!, tick * 0.1)) heard.set(k, (heard.get(k) ?? 0) + 1);
  }
  assert.ok((heard.get(0) ?? 0) >= 2, "the one running through grass rustles");
  assert.ok((heard.get(0) ?? 0) <= 8, `gently and slowly: ${heard.get(0)} in ten seconds`);
  assert.equal(heard.get(1), undefined, "on bare dirt there is nothing to rustle");
  assert.equal(heard.get(2), undefined, "a rabbit sitting still makes no sound");
});

test("a sound fault never reaches the game: a one-shot that the audio refuses is left out quietly", async () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  await sound.ready;
  context.createBufferSource = () => {
    throw new Error("the audio refused");
  };
  for (const cue of [sound.rustle, sound.croak]) assert.doesNotThrow(() => cue(0));
});

// The camera's view: a point in the meadow to screen x and y, -1 to 1 across the view.
const view = (x: number, y: number) => ({ x: (x - 12) / 7, y: (y - 12) / 7 });

test("3.4 a bee or a rabbit in view is heard, panned to its side; one out of view is not", () => {
  const xs = Float32Array.of(18, 12, 40);
  const ys = Float32Array.of(12, 12, 40);
  const right = heardAnimals(1, xs, ys, view, () => 1);
  assert.ok(right.gain > 0.5, "the bee on screen buzzes");
  assert.ok(right.pan > 0.3, "from the right, where it is");
  const away = heardAnimals(1, Float32Array.of(40), Float32Array.of(40), view, () => 1);
  assert.equal(away.gain, 0, "one far outside the view is silent");
  const none = heardAnimals(0, xs, ys, view, () => 1);
  assert.equal(none.gain, 0, "no animals, no sound");
  const quiet = heardAnimals(1, xs, ys, view, () => 0);
  assert.equal(quiet.gain, 0, "an animal not making its sound is not heard");
  const many = heardAnimals(3, xs, ys, view, () => 1);
  assert.ok(many.gain <= 1, "a crowd never gets loud");
});

test("3.4 a frog's croak is heard as its throat begins to puff, from its side, only while the frog is in view near her", () => {
  const croaks = createCroaks();
  const frog = { id: 1, x: 17, y: 12, croak: 0 };
  assert.equal(croaks([frog], view, 0), undefined, "its throat still, it is silent");
  const heard = croaks([{ ...frog, croak: 0.1 }], view, 1);
  assert.ok(heard !== undefined && heard > 0.3, `heard from the right, where it is (${heard})`);
  const far = createCroaks();
  assert.equal(far([{ ...frog, x: 40, croak: 0.1 }], view, 0), undefined, "one out of view is not heard");
  assert.equal(far([{ ...frog, croak: 0.2 }], view, 0.1), undefined, "nor from the middle of its puff, as it comes into view");
  assert.equal(far([{ ...frog, id: 3, x: 18.9, croak: 0.1 }], view, 0.1), undefined, "nor one at the screen's very edge, whose throat she would not see");
  assert.ok(far([{ ...frog, id: 2, croak: 0.1 }], view, 0.2) !== undefined, "and one unheard keeps no other quiet");
});

test("ADR-0051 D4 croaks are rare: a full pond is heard at most once in a long while, and most puffs stay silent", () => {
  // The frogs sit at home on pads of their own, all in view.
  const lilies = Array.from({ length: 12 }, (_, k) => ({ id: k + 1, x: 21 + (k % 4), y: 21 + Math.floor(k / 4), growth: 1, health: 1, flower: 0 }));
  const meadow: Meadow = Object.create(createMeadow({ seed: 7, landWater: false, growing: false, flowering: false, drying: false }), { lilies: { value: lilies } });
  const frogs = createFrogs(meadow, { seed: 3 });
  for (let k = 0; k < 5; k += 1) frogs.crowdIn(21 + (k % 4), 21 + Math.floor(k / 4));
  const inView = (x: number, y: number) => ({ x: (x - 23) / 7, y: (y - 23) / 7 });
  const croaks = createCroaks();
  const puffing = new Set<number>();
  const heard: number[] = [];
  let puffs = 0;
  for (let tick = 0; tick < 600 * TICK_HZ; tick += 1) {
    frogs.tick();
    for (const { id, croak } of frogs.frogs) {
      if (croak > 0 && !puffing.has(id)) puffs += 1;
      if (croak > 0) puffing.add(id);
      else puffing.delete(id);
    }
    if (croaks(frogs.frogs, inView, tick * TICK_SECONDS) !== undefined) heard.push(tick * TICK_SECONDS);
  }
  assert.ok(CROAK_GAP >= 40, `rare: ${CROAK_GAP} s apart at least`);
  assert.ok(heard.length >= 3, `they are heard: ${heard.length} in ten minutes`);
  for (let k = 1; k < heard.length; k += 1) assert.ok(heard[k]! - heard[k - 1]! >= CROAK_GAP, "never a chorus");
  assert.ok(heard.length < puffs / 4, `${heard.length} heard of ${puffs} puffs`);
});

test("a start-over, its clock back at nothing, does not leave the frogs silent", () => {
  const croaks = createCroaks();
  const puff = { x: 12, y: 12, croak: 0.1 };
  assert.notEqual(croaks([{ ...puff, id: 1 }], view, 900), undefined);
  croaks([], view, 0);
  assert.notEqual(croaks([{ ...puff, id: 1 }], view, 200), undefined);
});

test("a croak is faint: set lower than a rustle by half or more, as it is the denser sound, at the recording's own pitch or lower", async () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  await sound.ready;
  const before = context.started.length;
  sound.croak(0.3);
  assert.equal(context.started.length, before + 1, "the croak is heard");
  const croak = context.gains.at(-1)!.gain.value;
  sound.rustle(0.3);
  assert.ok(croak > 0 && croak <= context.gains.at(-1)!.gain.value / 2, `fainter than a rustle (${croak})`);
  assert.ok(context.started[before]!.playbackRate.value <= 1);
});

test("3.4 every sound the game plays has a part, each from something in the forest, and none of them knocks: no thump, no munching", () => {
  assert.deepEqual(Object.keys(SOUNDS).sort(), ["bees", "croak", "rain", "rustle"], "and none for a stream: there is none (ADR-0043 D2)");
});

test("ADR-0051 D4 the bees are barely there: their hum is set far under the rain, itself soft", async () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  await sound.ready;
  // The two files are of one loudness, so their gains are their levels.
  sound.hear({ bees: { gain: 1, pan: 0 }, rain: { gain: 1, pan: 0 } });
  const level = (part: "bees" | "rain") => sound.graph!.layers.get(part)!.gain.value;
  assert.ok(level("bees") > 0 && level("bees") <= level("rain") / 2, `bees ${level("bees")}, rain ${level("rain")}`);
  assert.ok(level("rain") <= 0.15, `a third of what it was, or less (${level("rain")})`);
});

// Ten minutes with bees in view all along, a rabbit running through grass every second and a frog puffing every three.
test("3.3 the forest is mostly quiet however much lives in it: its sounds take turns, each with a long quiet after it", () => {
  const turns = createTurns();
  const sounding: boolean[] = [];
  const heard = { hum: 0, rustle: 0, croak: 0 };
  let humming = false;
  for (let tick = 0; tick < 600 * TICK_HZ; tick += 1) {
    const now = tick * TICK_SECONDS;
    const hums = turns.hum({ gain: 0.6, pan: 0.2 }, now).gain > 0;
    if (hums && !humming) heard.hum += 1;
    humming = hums;
    let shot = false;
    for (const [kind, every] of [["rustle", 1], ["croak", 3]] as const) {
      if (tick % (every * TICK_HZ) !== 0 || !turns.free(kind, now)) continue;
      turns.took(kind, now);
      heard[kind] += 1;
      shot = true;
    }
    assert.ok(!(hums && shot), "one at a time");
    sounding.push(hums || shot);
  }
  assert.ok(heard.hum >= 2 && heard.rustle + heard.croak >= 2, `all have their turn: ${JSON.stringify(heard)}`);
  assert.ok(sounding.filter(Boolean).length < 0.15 * sounding.length, "nothing is heard most of the time");
  let quiet = Infinity;
  for (const sounds of sounding) {
    if (sounds && quiet > 0) assert.ok(quiet * TICK_SECONDS >= 30, `a long quiet before each (${quiet * TICK_SECONDS} s)`);
    quiet = sounds ? 0 : quiet + 1;
  }
});

test("3.4 the bees' hum is theirs alone: none in view, none heard, and no turn spent", () => {
  const turns = createTurns();
  assert.equal(turns.hum({ gain: 0, pan: 0 }, 0).gain, 0);
  assert.ok(turns.free("rustle", 0), "the quiet is still free to break");
  assert.deepEqual(turns.hum({ gain: 0.6, pan: 0.4 }, 1), { gain: 0.6, pan: 0.4 }, "in view, they are heard from where they are");
  assert.equal(turns.hum({ gain: 0, pan: 0 }, 2).gain, 0, "gone, their hum goes with them");
});

test("a start-over, its clock back at nothing, does not leave the forest's sounds waiting", () => {
  const turns = createTurns();
  turns.took("rustle", 900);
  assert.ok(!turns.free("croak", 901));
  assert.ok(turns.free("croak", 0));
});

test("a frog whose turn it is not puffs in silence, and is not counted as heard", () => {
  const croaks = createCroaks();
  const puff = { x: 12, y: 12, croak: 0.1 };
  assert.equal(croaks([{ ...puff, id: 1 }], view, 0, false), undefined);
  assert.notEqual(croaks([{ ...puff, id: 2 }], view, 1, true), undefined);
});

test("for a child: the whole mix stays low and goes through a soft limiter", () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  assert.ok(sound.levels.master <= 0.5, `master ${sound.levels.master}`);
});

test("ADR-0043 D3 rain is heard all round her while it rains over the map, and is silent when it stops", () => {
  assert.deepEqual(heardRain(true), { gain: 1, pan: 0 });
  assert.deepEqual(heardRain(false), { gain: 0, pan: 0 });
});
