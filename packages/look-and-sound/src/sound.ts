/// <reference types="vite/client" />
// How the little forest sounds: quiet, like a real forest, with every sound coming from something in it. A fresh
// forest has no bed of wind, birds or insects, and no music: only its stream, trickling softly from its side, fainter
// the further she is from it. Bees hum softly where they are and rabbits munch, each heard from its side of the screen
// while it is in view; a rabbit running through grass makes a very soft rustle, now and then, never a steady patter; a
// rabbit thumps as it comes in through the gap and when it goes hungry; rain is heard while it rains, and water she
// makes washes in where it is made. Planting and the sun make no sound of their own. Every file is CC0, listed with its
// source in sounds/manifest.json.
//
// One AudioContext, made and resumed only on the release of her first tap (a touch's press is no user activation, its
// release is), suspended while the page is hidden. The whole mix is kept low and runs through a soft limiter, for a
// child's ears.

import { SHOWER_REACH } from "@little-forest/meadow/meadow";

/** Each part of the soundscape, and the file it plays (in packages/look-and-sound/sounds/). */
export const SOUNDS = {
  bees: "bees.mp3",
  munch: "rabbit-munch.mp3",
  thump: "rabbit-thump.mp3",
  rustle: "grass-rustle.mp3",
  rain: "gentle-rain.mp3",
  trickle: "stream-trickle.mp3",
} as const;
export type SoundPart = keyof typeof SOUNDS;

/** A manifest entry: the file, where it came from, who made it, its licence (an SPDX id), and a credit if it needs one. */
export interface SoundEntry {
  file: string;
  title: string;
  source: string;
  author: string;
  licence: string;
  credit?: string;
  edit?: string;
}

// The whole mix, before the limiter: low, for a child.
export const MASTER = 0.5;
// Each part's own level in the mix (the files are loudness-normalised alike, so these are the balance).
// Every voice is soft: the bees a low hum, a rabbit's rustle and the stream's trickle barely there.
const MIX: Record<SoundPart, number> = { bees: 0.3, munch: 0.5, thump: 0.35, rustle: 0.18, rain: 0.45, trickle: 0.2 };
// The parts that play for as long as what makes them is there (each silent until it is), and the rest one-shots.
const LAYERS = ["bees", "munch", "rain", "trickle"] as const;
// How gently a voice follows the animals, the trickle the stream, and the rain the weather, in seconds: slow, so nothing starts sharply.
const VOICE_SECONDS = 0.4;
const RAIN_SECONDS = 1.5;
const WATER_SECONDS = 1.5;
const STREAM_SECONDS = 1;
// A rabbit running through grass rustles at most this often (seconds), and only through grass this long or longer.
export const RUSTLE_GAP = 1.8;
// The stream is heard out to this many meadow cells from her, fading all the way.
export const STREAM_HEARD = 16;
// The rain is heard softer over this many cells beyond its edge, down to its least.
const RAIN_HEARD = 20;
const RAIN_LEAST = 0.2;
export const RUSTLE_GRASS = 0.3;
// Each rustle a little lower than the recording, and never quite the same, so it is slow and soft and no patter.
const RUSTLE_RATES = [0.92, 0.86, 0.97, 0.89, 0.95];

/** An animal voice: how loud (0 to 1) and where across the screen (-1 left to 1 right). */
export interface Voice {
  gain: number;
  pan: number;
}

/** What the soundscape hears each frame: the bees', munching rabbits' and stream's voices, and the rain's. */
export interface Heard {
  bees: Voice;
  munching: Voice;
  stream: Voice;
  rain: Voice;
}

/** How the first count animals (at xs, ys in meadow cells) sound together: each is heard as loud as loud(k) says (0
 * for one not making its sound) while it is in view, fading as it goes past the screen's edge, where view puts a meadow
 * point on screen (-1 to 1 across and down). One is heard plainly, a crowd a little louder, never loud; they pan to
 * the side they are on, gently. */
export function heardAnimals(count: number, xs: ArrayLike<number>, ys: ArrayLike<number>, view: (x: number, y: number) => { x: number; y: number }, loud: (k: number) => number): Voice {
  let sum = 0;
  let side = 0;
  for (let k = 0; k < count; k += 1) {
    const at = view(xs[k]!, ys[k]!);
    const near = clamp((1.25 - Math.max(Math.abs(at.x), Math.abs(at.y))) / 0.35);
    const weight = loud(k) * near;
    sum += weight;
    side += weight * at.x;
  }
  if (sum <= 0) return { gain: 0, pan: 0 };
  return { gain: sum <= 1 ? 0.6 * sum : Math.min(1, 0.6 + 0.1 * (sum - 1)), pan: 0.7 * Math.max(-1, Math.min(1, side / sum)) };
}

/** How the stream sounds (its course, x and y in turn, in meadow cells) to her where she stands (x, y), where view puts a
 * meadow point on screen (-1 to 1 across and down): heard from its point nearest her, softly, fading the further off she
 * is until, STREAM_HEARD cells away, it is silent; silent too once the whole stream is past the screen's edge; panned to
 * the side it is on. */
export function heardStream(course: ArrayLike<number>, view: (x: number, y: number) => { x: number; y: number }, x: number, y: number): Voice {
  let best = 0;
  let pan = 0;
  for (let k = 0; k + 1 < course.length; k += 2) {
    if (Math.hypot(course[k]! - x, course[k + 1]! - y) >= STREAM_HEARD) continue;
    const at = view(course[k]!, course[k + 1]!);
    const inView = clamp((1.25 - Math.max(Math.abs(at.x), Math.abs(at.y))) / 0.35);
    const near = inView * clamp(1 - Math.hypot(course[k]! - x, course[k + 1]! - y) / STREAM_HEARD);
    if (near > best) {
      best = near;
      pan = at.x;
    }
  }
  if (best <= 0) return { gain: 0, pan: 0 };
  return { gain: 0.6 * best, pan: 0.7 * Math.max(-1, Math.min(1, pan)) };
}

/** How her rain sounds from where she is, (x, y): full anywhere under it, softer the further off she goes, never quite gone
 * while it falls, from the side of the screen it falls on (ADR-0040 D2). */
export function heardRain(shower: { readonly x: number; readonly y: number } | undefined, view: (x: number, y: number) => { x: number; y: number }, x: number, y: number): Voice {
  if (shower === undefined) return { gain: 0, pan: 0 };
  const beyond = Math.max(0, Math.hypot(shower.x - x, shower.y - y) - SHOWER_REACH);
  return { gain: Math.max(RAIN_LEAST, 1 - beyond / RAIN_HEARD), pan: 0.5 * Math.max(-1, Math.min(1, view(shower.x, shower.y).x)) };
}

/** Of the animals now (first count of ids and states), which have just come (an id not heard before) or just gone into
 * state cue: the moments a rabbit thumps. */
export function createCues(cue: number): (count: number, ids: ArrayLike<number>, states: ArrayLike<number>) => number[] {
  let before = new Map<number, number>();
  return (count, ids, states) => {
    const now = new Map<number, number>();
    const cued: number[] = [];
    for (let k = 0; k < count; k += 1) {
      const was = before.get(ids[k]!);
      if (was === undefined || (states[k] === cue && was !== cue)) cued.push(k);
      now.set(ids[k]!, states[k]!);
    }
    before = now;
    return cued;
  };
}

/** Of the rabbits now (first count of ids), which rustle: each running (moved(k), how far it went this tick in meadow
 * cells) through grass (grass(k), the grass under it, 0 to 1), at most once every RUSTLE_GAP seconds (now, in seconds). */
export function createRustles(gap = RUSTLE_GAP): (count: number, ids: ArrayLike<number>, moved: (k: number) => number, grass: (k: number) => number, now: number) => number[] {
  let last = new Map<number, number>();
  return (count, ids, moved, grass, now) => {
    const kept = new Map<number, number>();
    const rustling: number[] = [];
    for (let k = 0; k < count; k += 1) {
      const id = ids[k]!;
      let at = last.get(id);
      if (moved(k) > 0.01 && grass(k) >= RUSTLE_GRASS && (at === undefined || now - at >= gap)) {
        rustling.push(k);
        at = now;
      }
      if (at !== undefined) kept.set(id, at);
    }
    last = kept;
    return rustling;
  };
}

// What the soundscape uses of a Web Audio context (a real AudioContext has all of it; a test's fake has just this).
export type AudioLike = Pick<
  AudioContext,
  "currentTime" | "state" | "destination" | "resume" | "suspend" | "createGain" | "createStereoPanner" | "createDynamicsCompressor" | "createBufferSource" | "decodeAudioData"
>;

export interface Soundscape {
  /** "locked" until her first tap's release; then running, or suspended while the page is hidden. */
  readonly state: "locked" | "running" | "suspended";
  /** Resolves once the sounds are decoded and the voices are ready (at once while locked). */
  readonly ready: Promise<void>;
  /** For a check of what is heard: the context, once made, the mix's bus, and each looped voice's own gain. */
  readonly graph: { context: AudioLike; bus: GainNode; layers: ReadonlyMap<SoundPart, GainNode> } | undefined;
  /** The levels last set: the master, the animals', the stream's and the rain's voices. */
  readonly levels: { master: number; bees: Voice; munching: Voice; stream: Voice; rain: Voice };
  /** On the release of a tap (a user activation): makes the one AudioContext, or resumes it. */
  unlock(): void;
  /** The page hid or showed: suspend the sound with the simulation, or resume it. */
  hidden(hidden: boolean): void;
  /** Each frame: the animals and the stream in view, and the weather. */
  hear(heard: Heard): void;
  /** One-shots, each at its place across the screen (-1 to 1). */
  thump(pan?: number): void;
  rustle(pan?: number): void;
  // Water she made: the rain's wash, lower and shorter, from where it was made.
  water(pan?: number): void;
}

/** The soundscape, making its AudioContext with make on her first tap's release, and fetching each file's bytes with
 * fetchSound (begun at once, so the sounds are ready by her first tap). */
export function createSoundscape(make: () => AudioLike, fetchSound: (file: string) => Promise<ArrayBuffer>): Soundscape {
  const parts = Object.keys(SOUNDS) as SoundPart[];
  const bytes = new Map(parts.map((part) => [part, fetchSound(SOUNDS[part]).catch(() => undefined)]));
  const buffers = new Map<SoundPart, AudioBuffer>();
  let context: AudioLike | undefined;
  let bus: GainNode | undefined;
  let ready = Promise.resolve();
  let isHidden = false;
  const layers = new Map<SoundPart, { gain: GainNode; pan: StereoPannerNode }>();
  const levels = { master: MASTER, bees: { gain: 0, pan: 0 }, munching: { gain: 0, pan: 0 }, stream: { gain: 0, pan: 0 }, rain: { gain: 0, pan: 0 } };
  let rustles = 0;

  // The mix: everything into one low gain, then a soft limiter (a compressor with a wide knee and a high ratio), so
  // nothing sudden is ever loud.
  function build(audio: AudioLike): void {
    bus = audio.createGain();
    bus.gain.value = MASTER;
    const limiter = audio.createDynamicsCompressor();
    limiter.threshold.value = -20;
    limiter.knee.value = 24;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.005;
    limiter.release.value = 0.3;
    bus.connect(limiter).connect(audio.destination);
    for (const part of LAYERS) {
      const gain = audio.createGain();
      gain.gain.value = 0;
      const pan = audio.createStereoPanner();
      gain.connect(pan).connect(bus);
      layers.set(part, { gain, pan });
    }
    ready = Promise.all(
      parts.map(async (part) => {
        const data = await bytes.get(part);
        if (data === undefined) return;
        try {
          buffers.set(part, await audio.decodeAudioData(data));
        } catch {
          // A sound that will not decode is left out; the rest still play.
        }
      }),
    ).then(() => {
      for (const [part, layer] of layers) {
        const buffer = buffers.get(part);
        if (buffer === undefined) continue;
        const source = audio.createBufferSource();
        source.buffer = buffer;
        source.loop = true;
        // Past the encoder's silence at either end, so the loop has no gap.
        if (buffer.duration > 0.5) {
          source.loopStart = 0.05;
          source.loopEnd = buffer.duration - 0.05;
        }
        source.connect(layer.gain);
        source.start(audio.currentTime, source.loopStart);
      }
      apply();
    });
  }

  // Each layer's level and pan as last set, so a frame that changes nothing schedules nothing.
  const applied = new Map<SoundPart, { level: number; pan: number }>();
  function apply(): void {
    if (context === undefined) return;
    const now = context.currentTime;
    const set = (part: SoundPart, level: number, seconds: number, pan = 0) => {
      const layer = layers.get(part);
      const last = applied.get(part);
      if (layer === undefined || (last !== undefined && Math.abs(last.level - level) < 0.002 && Math.abs(last.pan - pan) < 0.01)) return;
      applied.set(part, { level, pan });
      layer.gain.gain.setTargetAtTime(level * MIX[part], now, seconds);
      layer.pan.pan.setTargetAtTime(pan, now, seconds);
    };
    set("rain", levels.rain.gain, RAIN_SECONDS, levels.rain.pan);
    set("bees", levels.bees.gain, VOICE_SECONDS, levels.bees.pan);
    set("munch", levels.munching.gain, VOICE_SECONDS, levels.munching.pan);
    set("trickle", levels.stream.gain, STREAM_SECONDS, levels.stream.pan);
  }

  // A one-shot at a place across the screen, at a rate (pitch), lasting its whole length or the seconds given. It is
  // called from inside the game's frame, so a sound the audio refuses is left out, never thrown: a sound fault must
  // never freeze her forest.
  function once(part: SoundPart, pan = 0, rate = 1, level = 1, seconds?: number): void {
    try {
      play(part, pan, rate, level, seconds);
    } catch {
      // Left out; the game goes on.
    }
  }
  function play(part: SoundPart, pan: number, rate: number, level: number, seconds?: number): void {
    if (context === undefined || bus === undefined || isHidden) return;
    const buffer = buffers.get(part);
    if (buffer === undefined) return;
    const now = context.currentTime;
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    const gain = context.createGain();
    const panner = context.createStereoPanner();
    panner.pan.value = Math.max(-0.7, Math.min(0.7, pan * 0.7));
    if (seconds === undefined) gain.gain.value = level * MIX[part];
    else {
      // Fades in, holds and fades out, so it never starts or stops sharply.
      gain.gain.setValueAtTime(0, now);
      gain.gain.setTargetAtTime(level * MIX[part], now, 0.25);
      gain.gain.setTargetAtTime(0, now + seconds - 0.4, 0.3);
      source.loop = true;
    }
    source.connect(gain).connect(panner).connect(bus);
    source.start(now);
    // Only once started: Web Audio refuses a stop before a start.
    if (seconds !== undefined) source.stop?.(now + seconds + 1.5);
  }

  return {
    get state() {
      if (context === undefined) return "locked";
      return context.state === "running" ? "running" : "suspended";
    },
    get ready() {
      return ready;
    },
    get levels() {
      return levels;
    },
    get graph() {
      if (context === undefined || bus === undefined) return undefined;
      return { context, bus, layers: new Map([...layers].map(([part, layer]) => [part, layer.gain])) };
    },
    unlock() {
      if (context === undefined) {
        context = make();
        build(context);
        apply();
      }
      if (isHidden) void context.suspend();
      else if (context.state !== "running") void context.resume();
    },
    hidden(hidden) {
      isHidden = hidden;
      if (context === undefined) return;
      if (hidden) void context.suspend();
      else void context.resume();
    },
    hear({ bees, munching, stream, rain }) {
      levels.bees = bees;
      levels.munching = munching;
      levels.stream = stream;
      levels.rain = rain;
      apply();
    },
    thump(pan) {
      once("thump", pan);
    },
    rustle(pan) {
      once("rustle", pan, RUSTLE_RATES[rustles % RUSTLE_RATES.length]);
      rustles += 1;
    },
    water(pan) {
      once("rain", pan, 0.8, 1, WATER_SECONDS);
    },
  };
}

/** Unlocks the sound on the release of a tap (pointerup, or touchend), never on its press: on touch, a press is no user
 * activation. It listens on every release, so a browser that refused one resume gets another chance. */
export function listenForUnlock(page: Pick<EventTarget, "addEventListener">, sound: Pick<Soundscape, "unlock">): void {
  for (const type of ["pointerup", "touchend", "keydown"]) page.addEventListener(type, () => sound.unlock(), { capture: true, passive: true });
}

/** The game's sound files, as Vite serves them: each part's file fetched by its built URL. */
export function fetchGameSound(file: string): Promise<ArrayBuffer> {
  const urls = import.meta.glob<string>("../sounds/*.mp3", { eager: true, query: "?url", import: "default" });
  const url = urls[`../sounds/${file}`];
  if (url === undefined) return Promise.reject(new Error(`no sound ${file}`));
  return fetch(url).then((response) => response.arrayBuffer());
}

function clamp(value: number): number {
  return Math.max(0, Math.min(1, value));
}

