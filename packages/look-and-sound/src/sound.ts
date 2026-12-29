/// <reference types="vite/client" />
// How the little forest sounds: like a real forest, where there is often nothing to hear, and every sound comes from
// something in it (ADR-0051 D4). There is no bed of wind, birds or insects, and no music. Bees hum so faintly they are
// almost hard to hear, a rabbit running through grass makes a very soft rustle, and a frog in view croaks faintly as its
// throat puffs, each from its side of the screen while it is in view. They take turns, one at a time, with a long quiet
// after each, however much lives there; so most rustles and puffs are silent. Rain is heard, softly, for as long as it
// rains. Nothing knocks: a rabbit's munching (a run of sharp crunches, round and round) and its thump sounded like
// chopping, and are gone; its warning of a fox is seen, in how it stands up and stares. Planting and the sun make no
// sound of their own. Every file is CC0, listed with its
// source in sounds/manifest.json.
//
// One AudioContext, made and resumed only on the release of her first tap (a touch's press is no user activation, its
// release is), suspended while the page is hidden. The whole mix is kept low and runs through a soft limiter, for a
// child's ears.


/** Each part of the soundscape, and the file it plays (in packages/look-and-sound/sounds/). */
export const SOUNDS = {
  bees: "bees.mp3",
  rustle: "grass-rustle.mp3",
  croak: "frog-croak.mp3",
  rain: "gentle-rain.mp3",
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
// Every voice is soft: the bees barely there, a rabbit's rustle a breath, a frog's croak fainter still at its loudest.
const MIX: Record<SoundPart, number> = { bees: 0.05, rustle: 0.1, croak: 0.05, rain: 0.15 };
// The parts that play for as long as what makes them is there (each silent until it is), and the rest one-shots.
const LAYERS = ["bees", "rain"] as const;
// How gently a voice follows the animals, and the rain the weather, in seconds: slow, so nothing starts sharply.
const VOICE_SECONDS = 1.2;
const RAIN_SECONDS = 2.5;
// A rabbit running through grass rustles at most this often (seconds), and only through grass this long or longer.
export const RUSTLE_GAP = 1.8;
export const RUSTLE_GRASS = 0.3;
// Each rustle a little lower than the recording, and never quite the same, so it is slow and soft and no patter.
const RUSTLE_RATES = [0.92, 0.86, 0.97, 0.89, 0.95];
// However many frogs there are, a croak is heard at most this often (seconds).
export const CROAK_GAP = 45;
// It comes from a frog well inside the screen (1 is its edge), so its throat is seen to puff.
const CROAK_SEEN = 0.9;
// And each a little different, as from another frog.
const CROAK_RATES = [0.96, 0.88, 1, 0.92];

// The animals' sounds take turns: after each, nothing of theirs is heard for this long (seconds), a little different each
// time, so it never keeps a beat.
const QUIET_SECONDS = [35, 50, 40, 60, 45];
// The bees' turn: a hum that comes and goes.
const HUM_SECONDS = 6;
// The kind heard last waits this much longer for its next turn, so the others get theirs.
const AGAIN_SECONDS = 15;

/** An animal voice: how loud (0 to 1) and where across the screen (-1 left to 1 right). */
export interface Voice {
  gain: number;
  pan: number;
}

/** What the soundscape hears each frame: the bees' voice, and the rain's. */
export interface Heard {
  bees: Voice;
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

/** How the rain sounds: all round her, for it falls over the whole map (ADR-0043 D3), or not at all. */
export function heardRain(raining: boolean): Voice {
  return { gain: raining ? 1 : 0, pan: 0 };
}

/** Whose turn it is to be heard: the bees' hum, a rustle or a croak. */
export type Turn = "hum" | "rustle" | "croak";
export interface Turns {
  /** Whether the quiet since the last sound has been long enough for this kind to break it, now (in seconds). */
  free(kind: Turn, now: number): boolean;
  /** This kind is heard now: the quiet begins again. */
  took(kind: Turn, now: number): void;
  /** The bees' voice as it is heard now: theirs, while it is their turn, else silent. */
  hum(bees: Voice, now: number): Voice;
}

/** The animals' sounds, taking turns with long quiets between, however many animals there are. */
export function createTurns(): Turns {
  let quiets = 0;
  let last: Turn | undefined;
  let lastAt = -Infinity;
  let freeAt = -Infinity;
  let humsUntil = -Infinity;
  const free = (kind: Turn, now: number): boolean => {
    // Started over, the clock is back at nothing.
    if (now < lastAt) {
      last = undefined;
      lastAt = freeAt = humsUntil = -Infinity;
    }
    return now >= freeAt + (kind === last ? AGAIN_SECONDS : 0);
  };
  const took = (kind: Turn, now: number): void => {
    const ends = kind === "hum" ? now + HUM_SECONDS : now;
    if (kind === "hum") humsUntil = ends;
    last = kind;
    lastAt = now;
    freeAt = ends + QUIET_SECONDS[quiets % QUIET_SECONDS.length]!;
    quiets += 1;
  };
  return {
    free,
    took,
    hum(bees, now) {
      if (bees.gain > 0 && free("hum", now)) took("hum", now);
      return now >= lastAt && now < humsUntil ? bees : { gain: 0, pan: 0 };
    },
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

/** Whether a croak is heard now (in seconds), and where across the screen: from a frog well in view, as its throat begins to
 * puff, and from all of them together at most once every gap seconds, and only when it may (it is a croak's turn), so most puffs are silent. */
export function createCroaks(gap = CROAK_GAP): (frogs: readonly { id: number; x: number; y: number; croak: number }[], view: (x: number, y: number) => { x: number; y: number }, now: number, may?: boolean) => number | undefined {
  let puffing = new Set<number>();
  let last = -Infinity;
  return (frogs, view, now, may = true) => {
    // Started over, the clock is back at nothing.
    if (now < last) last = -Infinity;
    const were = puffing;
    puffing = new Set();
    let heard: number | undefined;
    for (const { id, x, y, croak } of frogs) {
      if (croak <= 0) continue;
      puffing.add(id);
      if (!may || were.has(id) || now - last < gap) continue;
      const at = view(x, y);
      if (Math.abs(at.x) < CROAK_SEEN && Math.abs(at.y) < CROAK_SEEN) [heard, last] = [at.x, now];
    }
    return heard;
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
  /** The levels last set: the master, the bees' and the rain's voices. */
  readonly levels: { master: number; bees: Voice; rain: Voice };
  /** On the release of a tap (a user activation): makes the one AudioContext, or resumes it. */
  unlock(): void;
  /** The page hid or showed: suspend the sound with the simulation, or resume it. */
  hidden(hidden: boolean): void;
  /** Each frame: the animals in view, and the weather. */
  hear(heard: Heard): void;
  /** One-shots, each at its place across the screen (-1 to 1). */
  rustle(pan?: number): void;
  croak(pan?: number): void;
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
  const levels = { master: MASTER, bees: { gain: 0, pan: 0 }, rain: { gain: 0, pan: 0 } };
  let rustles = 0;
  let croaks = 0;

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
  }

  // A one-shot at a place across the screen, at a rate (pitch), lasting its whole length or the seconds given. It is
  // called from inside the game's frame, so a sound the audio refuses is left out, never thrown: a sound fault must
  // never freeze her forest.
  function once(part: SoundPart, pan = 0, rate = 1): void {
    try {
      play(part, pan, rate);
    } catch {
      // Left out; the game goes on.
    }
  }
  function play(part: SoundPart, pan: number, rate: number): void {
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
    gain.gain.value = MIX[part];
    source.connect(gain).connect(panner).connect(bus);
    source.start(now);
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
    hear({ bees, rain }) {
      levels.bees = bees;
      levels.rain = rain;
      apply();
    },
    rustle(pan) {
      once("rustle", pan, RUSTLE_RATES[rustles % RUSTLE_RATES.length]);
      rustles += 1;
    },
    croak(pan) {
      once("croak", pan, CROAK_RATES[croaks % CROAK_RATES.length]);
      croaks += 1;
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

