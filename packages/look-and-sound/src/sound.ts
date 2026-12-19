/// <reference types="vite/client" />
// How the little forest sounds: a looped meadow bed (wind in the grass, birds, the hum of the meadow's insects) whose
// layers thicken as the forest thrives and thin as it wobbles; bees buzzing over the flowers and rabbits munching,
// each heard from its side of the screen while it is in view; a rabbit's thump as it comes in through the gap and when
// it goes hungry; soft rain, a warm bell for the sun, and a gentle chime for planting. Every file is CC0, listed with
// its source in sounds/manifest.json.
//
// One AudioContext, made and resumed only on the release of her first tap (a touch's press is no user activation, its
// release is), suspended while the page is hidden. The whole mix is kept low and runs through a soft limiter, for a
// child's ears.

/** Each part of the soundscape, and the file it plays (in packages/look-and-sound/sounds/). */
export const SOUNDS = {
  wind: "wind-in-grass.mp3",
  birds: "meadow-birds.mp3",
  insects: "meadow-insects.mp3",
  bees: "bees.mp3",
  munch: "rabbit-munch.mp3",
  thump: "rabbit-thump.mp3",
  rain: "gentle-rain.mp3",
  sun: "sun-bell.mp3",
  chime: "planting-chime.mp3",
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
const MIX: Record<SoundPart, number> = { wind: 0.55, birds: 0.5, insects: 0.4, bees: 0.45, munch: 0.7, thump: 0.6, rain: 0.55, sun: 0.4, chime: 0.35 };
// How quickly the bed follows the forest's health, and an animal's voice follows the animals, in seconds.
const BED_SECONDS = 0.8;
const VOICE_SECONDS = 0.15;
// Rain sounds as long as the cloud shows (weather.ts's WEATHER_SECONDS), fading in and out.
const RAIN_SECONDS = 2.5;
const WATER_SECONDS = 1.5;

/** The meadow bed's layers for the forest's health (0 to 1) and how far dusk has fallen over a collapsed one (0 to 1).
 * The wind in the grass is always there while it lives; birds join as it steadies and the insects' hum as it thrives.
 * As it wobbles they leave in the reverse order, and at dusk all but a faint wind fall quiet. */
export function ambience(health: number, dusk: number): { wind: number; birds: number; insects: number } {
  const day = 1 - clamp(dusk);
  return {
    wind: 0.6 * (1 - 0.7 * clamp(dusk)),
    birds: smooth(0.35, 0.8, health) * day,
    insects: smooth(0.6, 0.92, health) * day,
  };
}

/** An animal voice: how loud (0 to 1) and where across the screen (-1 left to 1 right). */
export interface Voice {
  gain: number;
  pan: number;
}

/** What the soundscape hears each frame: the forest's health and dusk, and the bees' and munching rabbits' voices. */
export interface Heard {
  health: number;
  dusk: number;
  bees: Voice;
  munching: Voice;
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

// What the soundscape uses of a Web Audio context (a real AudioContext has all of it; a test's fake has just this).
export type AudioLike = Pick<
  AudioContext,
  "currentTime" | "state" | "destination" | "resume" | "suspend" | "createGain" | "createStereoPanner" | "createDynamicsCompressor" | "createBufferSource" | "decodeAudioData"
>;

export interface Soundscape {
  /** "locked" until her first tap's release; then running, or suspended while the page is hidden. */
  readonly state: "locked" | "running" | "suspended";
  /** Resolves once the sounds are decoded and the bed is playing (at once while locked). */
  readonly ready: Promise<void>;
  /** For a check of what is heard: the context, once made, the mix's bus, and each looped part's own gain. */
  readonly graph: { context: AudioLike; bus: GainNode; layers: ReadonlyMap<SoundPart, GainNode> } | undefined;
  /** The levels last set: the master, the bed's layers, and the animals' voices. */
  readonly levels: { master: number; ambience: ReturnType<typeof ambience>; bees: Voice; munching: Voice };
  /** On the release of a tap (a user activation): makes the one AudioContext, or resumes it. */
  unlock(): void;
  /** The page hid or showed: suspend the sound with the simulation, or resume it. */
  hidden(hidden: boolean): void;
  /** Each frame: the forest's health and the animals in view. */
  hear(heard: Heard): void;
  /** One-shots, each at its place across the screen (-1 to 1). */
  plant(pan?: number): void;
  wiggle(pan?: number): void;
  thump(pan?: number): void;
  rain(pan?: number): void;
  sun(pan?: number): void;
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
  const layers = new Map<SoundPart, { gain: GainNode; pan?: StereoPannerNode }>();
  const levels = { master: MASTER, ambience: ambience(1, 0), bees: { gain: 0, pan: 0 }, munching: { gain: 0, pan: 0 } };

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
    for (const part of ["wind", "birds", "insects", "bees", "munch"] as const) {
      const gain = audio.createGain();
      gain.gain.value = 0;
      if (part === "bees" || part === "munch") {
        const pan = audio.createStereoPanner();
        gain.connect(pan).connect(bus);
        layers.set(part, { gain, pan });
      } else {
        gain.connect(bus);
        layers.set(part, { gain });
      }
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
      layer.pan?.pan.setTargetAtTime(pan, now, seconds);
    };
    set("wind", levels.ambience.wind, BED_SECONDS);
    set("birds", levels.ambience.birds, BED_SECONDS);
    set("insects", levels.ambience.insects, BED_SECONDS);
    set("bees", levels.bees.gain, VOICE_SECONDS, levels.bees.pan);
    set("munch", levels.munching.gain, VOICE_SECONDS, levels.munching.pan);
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
    hear({ health, dusk, bees, munching }) {
      levels.ambience = ambience(health, dusk);
      levels.bees = bees;
      levels.munching = munching;
      apply();
    },
    plant(pan) {
      once("chime", pan);
    },
    wiggle(pan) {
      once("chime", pan, 1.5, 0.5);
    },
    thump(pan) {
      once("thump", pan);
    },
    rain(pan) {
      once("rain", pan, 1, 1, RAIN_SECONDS);
    },
    sun(pan) {
      once("sun", pan);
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

// 0 below edge0, 1 above edge1, smoothly between.
function smooth(edge0: number, edge1: number, value: number): number {
  const t = clamp((value - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}
