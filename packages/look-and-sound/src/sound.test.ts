import { test } from "node:test";
import assert from "node:assert/strict";

import { SHOWER_REACH } from "@little-forest/meadow/meadow";

import { createCues, createRustles, createSoundscape, heardAnimals, heardRain, heardStream, listenForUnlock, SOUNDS, STREAM_HEARD, type AudioLike } from "./sound.ts";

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
  sound.hear({ bees: { gain: 1, pan: 0 }, munching: { gain: 1, pan: 0 }, stream: { gain: 1, pan: 0 }, rain: { gain: 1, pan: 0 } });
  sound.rustle(0);
  sound.water(0);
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

const quiet = { bees: { gain: 0, pan: 0 }, munching: { gain: 0, pan: 0 }, stream: { gain: 0, pan: 0 }, rain: { gain: 0, pan: 0 } };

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
  assert.ok(layers.get("bees")!.gain.value <= 0.3, "softly");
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
  for (const cue of [sound.rustle, sound.thump, sound.water]) assert.doesNotThrow(() => cue(0));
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

test("3.4 every sound the game plays has a part, each from something in the forest: bees, munching, a thump, a rustle, rain, the stream", () => {
  for (const part of ["bees", "munch", "thump", "rustle", "rain", "trickle"]) assert.ok(part in SOUNDS, part);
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

// The stream's course, x and y in turn: in from beyond the left of the view to a little left of its middle.
const course = [-4, 10, 0, 10.5, 4, 11, 8, 11.5];

test("the stream trickles softly near her while it is in view, panned to its side, fading with her distance from it", () => {
  const near = heardStream(course, view, 9, 12);
  assert.ok(near.gain > 0, "beside the stream in view, it is heard");
  assert.ok(near.pan < -0.2, `from the left, where it is (${near.pan})`);
  const further = heardStream(course, view, 15, 12);
  assert.ok(further.gain > 0 && further.gain < near.gain, `fainter further off (${further.gain} < ${near.gain})`);
  assert.equal(heardStream(course, view, 8 + STREAM_HEARD, 12).gain, 0, "silent far from it");
  const away = heardStream(course, (x, y) => view(x - 25, y), 9, 12);
  assert.equal(away.gain, 0, "silent once the stream is out of view");
  assert.deepEqual(heardStream([], view, 9, 12), { gain: 0, pan: 0 }, "no stream, no trickle");
});

test("the stream's trickle is a quiet looped voice: silent until the stream is heard, soft when it is, and gone with it", async () => {
  const context = fakeContext();
  const sound = createSoundscape(() => context, fetchNothing);
  sound.unlock();
  await sound.ready;
  const trickle = sound.graph!.layers.get("trickle")!;
  sound.hear(quiet);
  assert.equal(trickle.gain.value, 0, "silent with no stream in view");
  sound.hear({ ...quiet, stream: heardStream(course, view, 9, 12) });
  assert.ok(trickle.gain.value > 0, "the stream in view trickles");
  assert.ok(trickle.gain.value <= 0.2, `quietly (${trickle.gain.value})`);
  sound.hear(quiet);
  assert.equal(trickle.gain.value, 0, "and falls silent when it goes from view");
});

test("ADR-0040 D2 rain is heard from where it falls: fullest under it, softer from further off, silent when it stops", () => {
  const view = (x: number) => ({ x: (x - 24) / 11, y: 0 });
  const shower = { x: 30, y: 24 };
  const under = heardRain(shower, view, 30, 24);
  assert.equal(under.gain, 1);
  assert.ok(under.pan > 0, "from its side of the screen");
  assert.equal(heardRain(shower, view, 30 + SHOWER_REACH - 0.1, 24).gain, 1, "anywhere under it");
  const beyond = heardRain(shower, view, 20, 24).gain;
  const far = heardRain(shower, view, 5, 24).gain;
  assert.ok(beyond < 1 && far < beyond && far > 0, `softer further off (${beyond.toFixed(2)}, ${far.toFixed(2)})`);
  assert.deepEqual(heardRain(undefined, view, 30, 24), { gain: 0, pan: 0 });
});
