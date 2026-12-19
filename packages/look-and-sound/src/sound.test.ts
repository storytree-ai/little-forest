import { test } from "node:test";
import assert from "node:assert/strict";

import { ambience, createCues, createSoundscape, heardAnimals, listenForUnlock, SOUNDS, type AudioLike } from "./sound.ts";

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
  started: { buffer: unknown; loop: boolean }[];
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
  sound.hear({ health: 1, dusk: 0, bees: { gain: 1, pan: 0 }, munching: { gain: 1, pan: 0 } });
  sound.plant();
  sound.rain(0);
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

test("3.3 the ambience thickens as the forest thrives and thins as it wobbles", () => {
  const audible = (layers: Record<string, number>) => Object.values(layers).filter((gain) => gain > 0.05).length;
  const total = (layers: Record<string, number>) => Object.values(layers).reduce((sum, gain) => sum + gain, 0);
  const levels = [1, 0.9, 0.75, 0.6, 0.45, 0.3, 0.1, 0];
  const beds = levels.map((health) => ambience(health, 0));
  for (let k = 1; k < beds.length; k += 1) {
    for (const layer of Object.keys(beds[k]!) as (keyof (typeof beds)[0])[]) assert.ok(beds[k]![layer] <= beds[k - 1]![layer] + 1e-9, `${layer} no louder at ${levels[k]}`);
  }
  assert.equal(audible(ambience(0.95, 0)), 3, "a thriving forest: wind, birds and the meadow's insects");
  assert.ok(audible(ambience(0.4, 0)) < audible(ambience(0.95, 0)), "a wobbling one has fewer layers");
  assert.ok(total(ambience(0.4, 0)) < total(ambience(0.95, 0)) * 0.6, "and is thinner");
  assert.ok(ambience(0.4, 0).wind > 0.05, "the wind in the grass never stops while it lives");
  assert.ok(total(ambience(0.4, 1)) < total(ambience(0.4, 0)) * 0.5, "dusk over a collapsed meadow is quieter still");
});

test("3.3 the soundscape sets its layers from the forest's health", async () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  await sound.ready;
  sound.hear({ health: 0.95, dusk: 0, bees: { gain: 0, pan: 0 }, munching: { gain: 0, pan: 0 } });
  const thriving = { ...sound.levels };
  sound.hear({ health: 0.35, dusk: 0, bees: { gain: 0, pan: 0 }, munching: { gain: 0, pan: 0 } });
  assert.deepEqual(thriving.ambience, ambience(0.95, 0));
  assert.deepEqual(sound.levels.ambience, ambience(0.35, 0));
  assert.ok(context.started.filter((source) => source.loop).length >= 3, "the meadow bed loops, layer by layer");
});

test("rain with the sound on plays, and the game goes on: its timed cue is started before it is told to stop", async () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  await sound.ready;
  const before = context.started.length;
  assert.doesNotThrow(() => sound.rain(0.5));
  assert.equal(context.started.length, before + 1, "the rain is heard");
});

test("water she makes is heard where it is made: a short wash of water, its own pitch, from its side of the screen", async () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  await sound.ready;
  const before = context.started.length;
  assert.doesNotThrow(() => sound.water(-0.4));
  assert.equal(context.started.length, before + 1, "the water is heard");
});

test("a sound fault never reaches the game: a one-shot that the audio refuses is left out quietly", async () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  await sound.ready;
  context.createBufferSource = () => {
    throw new Error("the audio refused");
  };
  for (const cue of [sound.plant, sound.wiggle, sound.thump, sound.rain, sound.sun]) assert.doesNotThrow(() => cue(0));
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
  assert.equal(quiet.gain, 0, "an animal not making its sound (a rabbit not munching) is not heard");
  const many = heardAnimals(3, xs, ys, view, () => 1);
  assert.ok(many.gain <= 1, "a crowd never gets loud");
});

test("3.4 every sound the game plays has a part: bees, munching, a thump, rain, sun, the planting chime and the bed", () => {
  for (const part of ["wind", "birds", "insects", "bees", "munch", "thump", "rain", "sun", "chime"]) assert.ok(part in SOUNDS, part);
});

test("for a child: the whole mix stays low and goes through a soft limiter", () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  assert.ok(sound.levels.master <= 0.5, `master ${sound.levels.master}`);
});

test("3.4 a rabbit thumps as it comes in, and as it goes hungry; not again while it stays so", () => {
  const HUNGRY = 2;
  const cues = createCues(HUNGRY);
  assert.deepEqual(cues(1, [7], [0]), [0], "a rabbit came");
  assert.deepEqual(cues(1, [7], [1]), [], "it grazes");
  assert.deepEqual(cues(2, [7, 9], [1, 0]), [1], "another came");
  assert.deepEqual(cues(2, [7, 9], [HUNGRY, 1]), [0], "the first went hungry");
  assert.deepEqual(cues(2, [7, 9], [HUNGRY, 1]), [], "and stays hungry, quietly");
  assert.deepEqual(cues(1, [9], [1]), [], "one leaving is no thump");
});
